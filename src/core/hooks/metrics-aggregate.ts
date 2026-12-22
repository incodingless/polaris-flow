/**
 * metrics-aggregate：聚合 5 个 scorer 并落盘 verify 的 metrics 文件。
 *
 * 唯一出处（原 verify SKILL.md Step 8.2/8.3 的手拼 JSON + 手算加权已退役）：
 * - 依次运行 `$PLUGIN_ROOT/scorers/` 下 5 个 scorer（cwd = 仓库根，与既有口径一致），
 *   每个 stdout 一行 `{"scorer":..,"score":0-100,"reason":..}`
 * - 权重取 `.polaris/config.yaml` 的 `scorer.weights`（键 = scorer 规范名；
 *   缺失按 1.0；负权重按 1.0 并告警；0 不参与 overall 但仍写入 scorers[]；Σw=0 → overall=0）
 * - overall_score = round( Σ(score_i × w_i) / Σ(w_i) )
 * - score_level：mode 取 config `kind`（solo | team，缺省 solo）；
 *   solo 阈值 `thresholds.solo.warn_below`（缺省 60）、team 阈值 `thresholds.team.block_below`（缺省 70）
 * - 落盘 `.polaris/metrics/<UTC 时间戳>-metrics.json`（每次新文件，不覆盖历史）
 *
 * state 的写入不在本脚本内 —— 仍由技能走 task-state-entry（状态写入单点约定）。
 */
import { spawnSync } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';

import { loadPolarisConfig } from '../../core/config/polaris-project-config.js';
import { ensureDir } from '../../utils/file-system.js';

/** scorer 脚本 → metrics 规范名（与 config 模板 scorer.weights 键一致） */
export const SCORER_SPECS: Array<{ script: string; key: string }> = [
  { script: 'audit-violation-rate.mjs', key: 'audit-violation-rate' },
  { script: 'constitution-violation-count.mjs', key: 'constitution-violation-count' },
  { script: 'test-coverage-scorer.mjs', key: 'test-coverage' },
  { script: 'complexity-scorer.mjs', key: 'complexity' },
  { script: 'doc-sync-scorer.mjs', key: 'doc-sync' },
];

export type MetricsAggregatePayload = {
  metrics_path: string;
  timestamp: string;
  task_id: string;
  mode: 'solo' | 'team';
  overall_score: number;
  score_level: 'high' | 'low';
  /** team 模式且 low 时为 true（对应 verify Step 8.4 的 blocked 流程） */
  blocked: boolean;
  scorers: Array<{ scorer: string; score: number; reason: string }>;
  /** allow-missing 时被跳过的 scorer */
  missing_scorers: string[];
  warnings: string[];
  audit: { violations: number; total_checks: number };
};

export type MetricsAggregateResult = {
  exitCode: number;
  payload?: MetricsAggregatePayload;
  message?: string;
};

export type MetricsAggregateOptions = {
  repoRoot: string;
  taskId: string;
  /** verify Step 6.1 审计得出的违规数 */
  auditViolations: number;
  /** verify Step 6.1 审计的核对项总数（无明确分母时技能侧填 1） */
  auditTotalChecks: number;
  /** 缺省 `<repoRoot>/.polaris/skills/polaris` */
  pluginRoot?: string;
  /** 用户批准跳过缺失 scorer 时放行（缺失项不参与 overall，结果里留痕） */
  allowMissing?: boolean;
};

/** 运行单个 scorer，解析 stdout 里最后一行合法 JSON */
function runScorer(
  scorerPath: string,
  cwd: string,
):
  | { ok: true; line: { scorer: string; score: number; reason: string } }
  | { ok: false; message: string } {
  const res = spawnSync('node', [scorerPath], { cwd, encoding: 'utf8', timeout: 120_000 });
  if (res.error) {
    return { ok: false, message: `无法执行 ${path.basename(scorerPath)}: ${res.error.message}` };
  }
  if (res.status !== 0) {
    return {
      ok: false,
      message: `${path.basename(scorerPath)} 退出码 ${res.status}: ${(res.stderr || '').trim()}`,
    };
  }
  const lines = (res.stdout || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      const obj = JSON.parse(lines[i]) as { scorer?: unknown; score?: unknown; reason?: unknown };
      if (typeof obj.score === 'number' && Number.isFinite(obj.score)) {
        return {
          ok: true,
          line: {
            scorer: typeof obj.scorer === 'string' ? obj.scorer : path.basename(scorerPath, '.mjs'),
            score: Math.max(0, Math.min(100, Math.round(obj.score))),
            reason: typeof obj.reason === 'string' ? obj.reason : '',
          },
        };
      }
    } catch {
      // 非 JSON 行，继续向前找
    }
  }
  return { ok: false, message: `${path.basename(scorerPath)} stdout 无合法评分 JSON` };
}

/** UTC 时间戳，格式与既有 metrics 文件名一致：YYYYMMDD-HHMMSS */
function utcTimestamp(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  );
}

/**
 * 聚合 scorers、计算 overall_score / score_level 并落盘 metrics 文件。
 */
export async function runMetricsAggregate(
  options: MetricsAggregateOptions,
): Promise<MetricsAggregateResult> {
  const { repoRoot, taskId } = options;
  if (!repoRoot || !taskId) {
    return { exitCode: 2, message: '缺少 repoRoot 或 --task-id' };
  }
  if (!Number.isFinite(options.auditViolations) || !Number.isFinite(options.auditTotalChecks)) {
    return { exitCode: 2, message: '--audit-violations / --audit-total 必须为数字' };
  }

  const pluginRoot =
    options.pluginRoot?.trim() || path.join(repoRoot, '.polaris', 'skills', 'polaris');
  const scorersDir = path.join(pluginRoot, 'scorers');

  const scorers: MetricsAggregatePayload['scorers'] = [];
  const missing: string[] = [];
  const failures: string[] = [];
  for (const spec of SCORER_SPECS) {
    const scorerPath = path.join(scorersDir, spec.script);
    try {
      await fs.access(scorerPath);
    } catch {
      missing.push(spec.key);
      continue;
    }
    const r = runScorer(scorerPath, repoRoot);
    if (r.ok) {
      scorers.push({ scorer: spec.key, score: r.line.score, reason: r.line.reason });
    } else {
      failures.push(`${spec.key}: ${r.message}`);
    }
  }
  if (failures.length > 0) {
    return { exitCode: 1, message: `scorer 执行失败:\n${failures.join('\n')}` };
  }
  if (missing.length > 0 && !options.allowMissing) {
    return {
      exitCode: 1,
      message: `scorer 缺失: ${missing.join(', ')}（不得伪造分数；经用户批准跳过后可加 --allow-missing 重跑）`,
    };
  }

  const config = await loadPolarisConfig(repoRoot);
  const weights = config?.scorer?.weights ?? {};
  const warnings: string[] = [];

  // loadPolarisConfig 会把 kebab 键归一为 snake_case，权重查找两种键形都试
  const weightFor = (key: string): number | undefined =>
    weights[key] ?? weights[key.replace(/-/g, '_')];

  let weightedSum = 0;
  let weightSum = 0;
  for (const s of scorers) {
    let w = weightFor(s.scorer);
    if (typeof w !== 'number' || !Number.isFinite(w)) w = 1.0;
    if (w < 0) {
      warnings.push(`scorer.weights.${s.scorer}=${w} 为负权重，按 1.0 处理`);
      w = 1.0;
    }
    if (w === 0) {
      warnings.push(`scorer.weights.${s.scorer}=0，不参与 overall（仍写入 scorers[]）`);
      continue;
    }
    weightedSum += s.score * w;
    weightSum += w;
  }
  let overall: number;
  if (weightSum === 0) {
    overall = 0;
    warnings.push('所有 scorer 权重为 0，overall_score 记 0');
  } else {
    overall = Math.round(weightedSum / weightSum);
  }

  const mode: 'solo' | 'team' = config?.kind === 'team' ? 'team' : 'solo';
  const threshold =
    mode === 'team'
      ? (config?.thresholds?.team?.block_below ?? 70)
      : (config?.thresholds?.solo?.warn_below ?? 60);
  const scoreLevel: 'high' | 'low' = overall < threshold ? 'low' : 'high';

  const timestamp = utcTimestamp(new Date());
  const metricsDir = path.join(repoRoot, '.polaris', 'metrics');
  await ensureDir(metricsDir);
  const metricsPath = path.join(metricsDir, `${timestamp}-metrics.json`);
  const metricsJson = {
    timestamp,
    task_id: taskId,
    mode,
    audit: {
      violations: options.auditViolations,
      total_checks: options.auditTotalChecks,
    },
    overall_score: overall,
    scorers,
  };
  await fs.writeFile(metricsPath, `${JSON.stringify(metricsJson, null, 2)}\n`, 'utf8');

  return {
    exitCode: 0,
    payload: {
      metrics_path: metricsPath,
      timestamp,
      task_id: taskId,
      mode,
      overall_score: overall,
      score_level: scoreLevel,
      blocked: mode === 'team' && scoreLevel === 'low',
      scorers,
      missing_scorers: missing,
      warnings,
      audit: { violations: options.auditViolations, total_checks: options.auditTotalChecks },
    },
  };
}
