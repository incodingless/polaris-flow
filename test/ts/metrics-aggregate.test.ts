/**
 * metrics-aggregate 测试：scorer 聚合、加权、阈值与 metrics 落盘。
 */
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runMetricsAggregate } from '../../src/core/hooks/metrics-aggregate.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function tmpRoot(prefix: string): Promise<string> {
  const root = await import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
  roots.push(root);
  return root;
}

/** 写一个假 scorer（文件名必须与真实 spec 一致） */
async function writeScorer(scorersDir: string, name: string, score: number): Promise<void> {
  await writeFile(
    path.join(scorersDir, name),
    `console.log(JSON.stringify({scorer:"${name.replace(/\.mjs$/, '')}",score:${score},reason:"fake ${name}"}));\n`,
    'utf-8',
  );
}

describe('runMetricsAggregate', () => {
  it('聚合 + 加权 + 阈值判定 + metrics 落盘', async () => {
    const root = await tmpRoot('polaris-metrics-');
    const scorersDir = path.join(root, '.polaris', 'skills', 'polaris', 'scorers');
    await mkdir(scorersDir, { recursive: true });
    // audit=80 (w1) / coverage=60 (w0，不参与) / complexity=100 (w2) / 其余各 90 (w1)
    // → (80 + 100×2 + 90 + 90) / 5 = 92
    await writeScorer(scorersDir, 'audit-violation-rate.mjs', 80);
    await writeScorer(scorersDir, 'constitution-violation-count.mjs', 90);
    await writeScorer(scorersDir, 'test-coverage-scorer.mjs', 60);
    await writeScorer(scorersDir, 'complexity-scorer.mjs', 100);
    await writeScorer(scorersDir, 'doc-sync-scorer.mjs', 90);
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      'kind: solo\nscorer:\n  weights:\n    audit-violation-rate: 1.0\n    test-coverage: 0\n    complexity: 2.0\nthresholds:\n  solo:\n    warn_below: 60\n',
      'utf-8',
    );

    const r = await runMetricsAggregate({
      repoRoot: root,
      taskId: 'demo-task',
      auditViolations: 2,
      auditTotalChecks: 10,
    });
    expect(r.exitCode).toBe(0);
    const p = r.payload!;
    expect(p.overall_score).toBe(92);
    expect(p.score_level).toBe('high');
    expect(p.mode).toBe('solo');
    expect(p.blocked).toBe(false);
    expect(p.missing_scorers).toEqual([]);
    expect(p.warnings.some((w) => w.includes('test-coverage'))).toBe(true);
    expect(p.scorers).toHaveLength(5);

    // metrics 文件内容
    const metrics = JSON.parse(await readFile(p.metrics_path, 'utf-8')) as Record<string, unknown>;
    expect(metrics.task_id).toBe('demo-task');
    expect((metrics.audit as Record<string, number>).violations).toBe(2);
    expect((metrics.audit as Record<string, number>).total_checks).toBe(10);
    expect(metrics.overall_score).toBe(92);
    expect((metrics.scorers as unknown[]).length).toBe(5);
    expect(p.metrics_path).toMatch(/-metrics\.json$/);
  });

  it('scorer 缺失默认阻断；--allow-missing 放行且缺失项不参与 overall', async () => {
    const root = await tmpRoot('polaris-metrics-miss-');
    const scorersDir = path.join(root, '.polaris', 'skills', 'polaris', 'scorers');
    await mkdir(scorersDir, { recursive: true });
    await writeScorer(scorersDir, 'complexity-scorer.mjs', 50);

    const blocked = await runMetricsAggregate({
      repoRoot: root,
      taskId: 't',
      auditViolations: 0,
      auditTotalChecks: 1,
    });
    expect(blocked.exitCode).toBe(1);
    expect(blocked.message).toContain('scorer 缺失');

    const allowed = await runMetricsAggregate({
      repoRoot: root,
      taskId: 't',
      auditViolations: 0,
      auditTotalChecks: 1,
      allowMissing: true,
    });
    expect(allowed.exitCode).toBe(0);
    expect(allowed.payload!.overall_score).toBe(50);
    expect(allowed.payload!.missing_scorers).toHaveLength(4);
  });

  it('team 模式低分 → blocked=true；无权重配置全部按 1.0', async () => {
    const root = await tmpRoot('polaris-metrics-team-');
    const scorersDir = path.join(root, '.polaris', 'skills', 'polaris', 'scorers');
    await mkdir(scorersDir, { recursive: true });
    await writeScorer(scorersDir, 'doc-sync-scorer.mjs', 40);
    await writeFile(path.join(root, '.polaris', 'config.yaml'), 'kind: team\n', 'utf-8');

    const r = await runMetricsAggregate({
      repoRoot: root,
      taskId: 't',
      auditViolations: 0,
      auditTotalChecks: 1,
      allowMissing: true,
    });
    expect(r.exitCode).toBe(0);
    const p = r.payload!;
    expect(p.mode).toBe('team');
    expect(p.overall_score).toBe(40);
    expect(p.score_level).toBe('low');
    expect(p.blocked).toBe(true);
  });

  it('参数缺失 → exit 2', async () => {
    const root = await tmpRoot('polaris-metrics-arg-');
    const r = await runMetricsAggregate({
      repoRoot: root,
      taskId: '',
      auditViolations: 0,
      auditTotalChecks: 1,
    });
    expect(r.exitCode).toBe(2);
  });
});
