/**
 * phase 写入的**唯一校验点**（A 案 G3）。
 *
 * ## 为什么需要它
 *
 * 写错 phase 名（`buiild`、`triage`、把 debug 的 `channel` 当 phase 写）在 A 案之前
 * **什么都不报**：原语是「你给什么就写什么」。后果不是当场失败，而是几个月后
 * Dashboard 显示「未知阶段」，或者自动衔接静默不匹配 —— 排查时早已忘了当初是谁写的。
 *
 * 这里把「合法值」的判定收成一处，供唯一的 phase 写原语 `task-state-entry` 使用
 * （游标条目已不含 phase，`workflow-entry` 不再写 phase、也不再校验）。
 * 合法集合本身在 `task-kind-layout.ts` 的阶段表上（`isWritablePhase`），
 * 本模块还承载 complete-phase 的出口完整性校验（`checkPhaseExitFields`）。
 *
 * ## `--force-phase` 的定位
 *
 * 一次性修正存量脏数据时需要绕过校验。绕过**不是静默的**：走 `--force-phase` 会往
 * `.polaris/overrides.log` 追加一行（谁、什么 op、哪个任务、写了什么、原始命令行），
 * 这样"为什么不合法还写进去了"有据可查。日志文件走 `polaris-paths.getOverridesLogPath`
 * —— 它早就存在但没有使用者，这里成为它的第一个使用方。
 */
import type { WorkflowTaskKind } from '../domain/types.js';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

import { getByPath } from '../../utils/dotted-path.js';
import { readYamlObjectOrEmptySync } from '../../utils/yaml-io.js';
import { getOverridesLogPath } from '../config/polaris-paths.js';
import { isWritablePhase, writablePhaseList } from './tasks/task-kind-layout.js';
import { fileExists } from '../../utils/file-system.js';
import { localIso } from '../../utils/time.js';

export type PhaseWriteCheck =
  | {
      ok: true;
      forced: boolean;
      /** 非阻断警告（如 overrides.log 写入失败），由输出层落 stderr */ lines?: string[];
    }
  | { ok: false; message: string };

export type PhaseWriteCheckArgs = {
  repoRoot: string;
  /** 未知 kind 时跳过校验（无法确定合法集合，不猜） */
  kind: WorkflowTaskKind | null;
  phase: string;
  /** 写者标识（与锁的 `--skill` 同源） */
  skill: string;
  taskId: string;
  /** 触发写的原因，如 `update-active` / `complete-phase` */
  op: string;
  /** `--force-phase`：跳过校验，但写入 overrides.log */
  force?: boolean;
};

/** 把 phase 的合法值拼成可照抄的一行（失败信息与日志共用） */
function legalList(kind: WorkflowTaskKind): string {
  return writablePhaseList(kind);
}

/**
 * 校验一次 phase 写入。
 *
 * 返回 `{ ok: false, message }` 时调用方**必须中止写入** —— 不要"修正成合法值再写"：
 * 那会把"用户想写 X"悄悄变成"写了 Y"，比直接报错更难查。
 */
export async function checkPhaseWrite(args: PhaseWriteCheckArgs): Promise<PhaseWriteCheck> {
  const phase = (args.phase ?? '').trim();
  // 空值不校验：空 phase 表示"未设置"，是合法状态（存量数据里存在）
  if (!phase) {
    return { ok: true, forced: false };
  }
  if (!args.kind) {
    return { ok: true, forced: false };
  }
  if (isWritablePhase(args.kind, phase)) {
    return { ok: true, forced: false };
  }

  if (!args.force) {
    return {
      ok: false,
      message:
        `未知阶段「${phase}」（kind=${args.kind}）。合法值：${legalList(args.kind)}` +
        `\n  若确需写入（如一次性修正存量数据），加 --force-phase —— 会记录到 .polaris/overrides.log`,
    };
  }

  const overrideLines = await appendOverrideLog(args);
  return { ok: true, forced: true, ...(overrideLines.length > 0 ? { lines: overrideLines } : {}) };
}

/** 追加一行留痕；日志写不进去也不阻断写入（校验已由调用方决定放行），失败原因作为警告行返回 */
async function appendOverrideLog(args: PhaseWriteCheckArgs): Promise<string[]> {
  const logPath = getOverridesLogPath(args.repoRoot);
  const line = [
    localIso(),
    `op=${args.op}`,
    `kind=${args.kind}`,
    `task=${args.taskId || '-'}`,
    `skill=${args.skill || '-'}`,
    `phase=${args.phase.trim()}`,
    `legal=${args.kind ? legalList(args.kind) : '-'}`,
  ].join('\t');

  try {
    await mkdir(path.dirname(logPath), { recursive: true });
    if (!(await fileExists(logPath))) {
      await appendFile(logPath, '# phase 写入绕过校验的记录（--force-phase）\n', 'utf-8');
    }
    await appendFile(logPath, `${line}\n`, 'utf-8');
    return [];
  } catch (err) {
    return [`警告：overrides.log 写入失败：${(err as Error).message}`];
  }
}

/** 阶段出口完整性规则：complete-phase 前该阶段必须已落盘的字段（缺失 = 阶段没真正做完） */
type PhaseExitRule = {
  /** 必须非空的点路径 */
  fields: string[];
  /** 可选：字段合法取值（非空才校验） */
  enums?: Record<string, string[]>;
};

/**
 * kind → phase → 出口字段规则。
 *
 * 背景（2026-12-23）：「判定已做、落盘被跳过」会静默进入下一阶段 —— specify 判出
 * technical / 分级三字段却没跑 set、plan 用户选了审查模式却没写
 * `workflow.artifact_review_mode`。complete-phase 是阶段推进的唯一收口，在这里拦下，
 * 把漏写变成显式阻断（与 phase 写入校验 G3 同族）。
 */
const PHASE_EXIT_RULES: Partial<Record<WorkflowTaskKind, Record<string, PhaseExitRule>>> = {
  coding: {
    specify: {
      fields: [
        'requirement.complexity_level',
        'requirement.risk_level',
        'requirement.current_tier',
      ],
    },
    plan: {
      fields: ['workflow.artifact_review_mode'],
      enums: { 'workflow.artifact_review_mode': ['per_batch', 'after_all'] },
    },
  },
};

/**
 * 出口字段是否「未落盘」：缺键、空串或模板缺省 `none` 都算 —— 模板以 `none` 标记
 * 「从未写入」，与「确实写了空值」在出口校验里同属未完成。
 */
function isUnsetFieldValue(v: unknown): boolean {
  return v === undefined || v === null || v === '' || v === 'none';
}

/** 读 state 为对象；不存在或损坏返回 null（调用方放行，交给后续写入流程报错） */
function readStateOrNull(statePath: string): Record<string, unknown> | null {
  return readYamlObjectOrEmptySync<Record<string, unknown> | null>(statePath, null);
}

/**
 * complete-phase 前置完整性校验：读 state，核对目标阶段的出口字段。
 * kind 未知 / 该阶段无规则 → 放行（不猜）；state 读不出 → 交给后续写入流程报错。
 */
export async function checkPhaseExitFields(
  statePath: string,
  kind: WorkflowTaskKind | null,
  phase: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const rule = (kind && PHASE_EXIT_RULES[kind]?.[phase.trim()]) || undefined;
  if (!rule) {
    return { ok: true };
  }
  const state = readStateOrNull(statePath);
  if (!state) {
    return { ok: true };
  }
  const missing = rule.fields.filter((p) => isUnsetFieldValue(getByPath(state, p)));
  if (missing.length > 0) {
    return {
      ok: false,
      message:
        `${phase} 出口完整性校验失败：以下字段未落盘 —— ${missing.join(', ')}。` +
        `按该阶段技能的落盘步骤补写（task-state-entry set）后重跑 complete-phase`,
    };
  }
  for (const [p, allowed] of Object.entries(rule.enums ?? {})) {
    const v = getByPath(state, p);
    if (typeof v === 'string' && !allowed.includes(v)) {
      return {
        ok: false,
        message: `${phase} 出口完整性校验失败：${p}=${v} 不合法（合法取值 ${allowed.join(' | ')}）`,
      };
    }
  }
  return { ok: true };
}
