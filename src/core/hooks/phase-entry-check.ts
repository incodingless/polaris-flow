/**
 * phase-entry-check：执行层技能 Step 1 入口校验中**可确定性判定**的部分（唯一出处）。
 *
 * 原 SKILL.md 让 AI 对照表格逐项核 `state.yaml` 与 `openspec/changes/<id>/` 下的文件，
 * 四份检查表（tasks / design / build / verify / ship）各自手写，已经出现漂移：
 * verify 的「四件套存在」没带档位条件，而 tweak 档同样经过 verify 且没有四件套。
 * 本模块只收**判定规则确定**的三类：
 *
 *   1. 前一阶段已了结：按 `workflow.mode` 从阶段表（`modePhases`）取本阶段的前一段，
 *      要求其 `runtime.<prev>.status=completed`；前一阶段是 `design` 时 `skipped` 也算
 *      （plan 决定不深化是唯一合法产生 skipped 的地方）。tweak 的 tasks 前一段是 specify。
 *   2. 本档位对应的产物：四件套（proposal / design / tasks 非空 + specs 至少一非空文件）
 *      只在 `normal` / `strict` 档要求；`detailed-design.md`（非空 + frontmatter
 *      `role: technical-design`）只在 `strict` 档进入 design **之后**的阶段时要求
 *      （`runtime.design.status=completed`，或 `skipped` 时缺失合法）。
 *   3. 进入 verify 时 tasks.md 已全部勾选（复用 tasks-lint 的复选框解析）。
 *   4. 定位：state 文件路径、仓库根（worktree 非空时 = worktree 根）。`worktree_path`
 *      不是检查项，是「以哪里为根」的约定，四处技能逐字重复，一并在这里给出。
 *
 * **刻意不收**的两类（留在技能里）：
 *   - 评审报告 Verdict=BLOCK / 未消化 Critical —— 报告格式按 agent 各不相同，且「是否已消化」
 *     依赖修订轮次记录，静态解析判不准；判错的后果是放行一个该阻断的评审。
 *   - 已有产物时「修订覆写 / 退出」的询问 —— 这是决策点，不是校验。
 *
 * 输出逐条结果（`checks[]`），任一 `ok=false` 即 exit 1；`needs_review[]` 列出需要技能
 * 自行处理的检查名，避免技能以为脚本已覆盖全部入口校验。
 */
import { promises as fs } from 'fs';
import path from 'path';

import { resolveStateFilePath, loadStateObject } from './task-state-entry.js';
import { runTasksReport } from './tasks-lint.js';
import { TASK_KIND_LAYOUTS, phasesForMode } from '../config/task-kind-layout.js';
import { fileExists } from '../../utils/file-system.js';

export type PhaseEntryCheckName =
  'prev_phase_completed' | 'four_artifacts' | 'detailed_design' | 'tasks_all_checked';

export type PhaseEntryCheckItem = {
  name: PhaseEntryCheckName;
  ok: boolean;
  /** 不适用时的原因（如 tweak 档不要求四件套）；适用且通过时为空 */
  skipped?: string;
  /** 适用且未通过时的说明 */
  message?: string;
};

export type PhaseEntryCheckPayload = {
  /** 实际生效的仓库根（worktree 非空 = worktree 根，否则 = repoRoot） */
  repo_root: string;
  state_path: string;
  task_id: string;
  /** `workflow.mode`（tweak | normal | strict）；缺失或未登记时直接报错，不猜档位 */
  mode: string;
  phase: string;
  /** 本档位序列里本阶段的前一段；无（入口阶段）为 null */
  prev_phase: string | null;
  checks: PhaseEntryCheckItem[];
  /** 本脚本不判定、须技能自行处理的入口检查 */
  needs_review: string[];
};

export type PhaseEntryCheckResult = {
  exitCode: number;
  payload?: PhaseEntryCheckPayload;
  message?: string;
};

export type PhaseEntryCheckOptions = {
  repoRoot: string;
  taskId: string;
  phase: string;
  kind?: string;
  /** 交接里的 `worktree_path`；非空则以它为仓库根读产物与 state */
  worktreePath?: string;
};

/** 技能须自行处理的入口检查（按阶段不同，见各 SKILL.md 的入口校验表） */
const NEEDS_REVIEW_BY_PHASE: Record<string, string[]> = {
  tasks: ['design_review_verdict', 'existing_plan_overwrite'],
  design: ['plan_review_verdict', 'existing_design_overwrite'],
  build: ['tasks_executable'],
  verify: [],
  ship: ['verify_not_blocked', 'worktree_mode'],
};

/** 顶层 `workflow.mode`；缺失或非字符串返回空串 */
function readMode(state: Record<string, unknown>): string {
  const wf = state.workflow;
  if (wf && typeof wf === 'object' && !Array.isArray(wf)) {
    const m = (wf as Record<string, unknown>).mode;
    if (typeof m === 'string') return m.trim();
  }
  return '';
}

/** `runtime.<phase>.status`；缺失返回空串 */
function phaseStatus(state: Record<string, unknown>, phase: string): string {
  const rt = state.runtime;
  if (!rt || typeof rt !== 'object' || Array.isArray(rt)) return '';
  const block = (rt as Record<string, unknown>)[phase];
  if (!block || typeof block !== 'object' || Array.isArray(block)) return '';
  const s = (block as Record<string, unknown>).status;
  return typeof s === 'string' ? s.trim() : '';
}

/** 文件存在且去除空白后有内容 */
async function isNonEmptyFile(file: string): Promise<boolean> {
  if (!(await fileExists(file))) return false;
  try {
    const text = await fs.readFile(file, 'utf-8');
    return text.trim().length > 0;
  } catch {
    return false;
  }
}

/** 目录下含至少一个非空文件（递归） */
async function hasNonEmptyFile(dir: string): Promise<boolean> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile()) {
      if (await isNonEmptyFile(full)) return true;
    } else if (entry.isDirectory() && (await hasNonEmptyFile(full))) {
      return true;
    }
  }
  return false;
}

/** detailed-design.md：非空且 frontmatter 含 `role: technical-design`（与 detail-design-template 一致） */
async function isDetailedDesignFile(changeDir: string): Promise<boolean> {
  const file = path.join(changeDir, 'detailed-design.md');
  if (!(await isNonEmptyFile(file))) return false;
  try {
    const text = await fs.readFile(file, 'utf-8');
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (!fm) return false;
    return /^role:\s*technical-design\s*$/m.test(fm[1]);
  } catch {
    return false;
  }
}

/** 四件套：proposal / design / tasks 非空 + specs 至少一非空文件；返回缺失项清单 */
async function missingFourArtifacts(changeDir: string): Promise<string[]> {
  const missing: string[] = [];
  for (const name of ['proposal.md', 'design.md', 'tasks.md']) {
    if (!(await isNonEmptyFile(path.join(changeDir, name)))) missing.push(name);
  }
  if (!(await hasNonEmptyFile(path.join(changeDir, 'specs')))) missing.push('specs/');
  return missing;
}

/**
 * 执行入口校验。只读，不写盘、不持锁。
 */
export async function runPhaseEntryCheck(
  options: PhaseEntryCheckOptions,
): Promise<PhaseEntryCheckResult> {
  const taskId = (options.taskId ?? '').trim();
  if (!taskId) {
    return { exitCode: 2, message: '缺少 --task-id（本技能须经 intake 进入）' };
  }
  const phase = (options.phase ?? '').trim();
  if (!phase) {
    return { exitCode: 2, message: '缺少 --phase' };
  }

  // worktree 非空 ⇒ 以 worktree 为仓库根（四处技能逐字重复的约定，收在这里）
  const repoRoot = path.resolve((options.worktreePath ?? '').trim() || options.repoRoot || '.');
  if (!(await fileExists(repoRoot))) {
    return { exitCode: 2, message: `仓库根不存在: ${repoRoot}` };
  }

  // 本脚本只覆盖 coding 族（序列与产物定义均按 coding 的阶段表）；其它族不猜，直接报错。
  const kind = (options.kind ?? 'coding').trim();
  if (kind !== 'coding') {
    return { exitCode: 2, message: `phase-entry-check 仅支持 kind=coding，收到：${kind}` };
  }
  let statePath: string;
  try {
    statePath = await resolveStateFilePath(repoRoot, taskId, { kind: null });
  } catch (err) {
    return { exitCode: 2, message: (err as Error).message };
  }
  if (!(await fileExists(statePath))) {
    return { exitCode: 2, message: `state 文件不存在: ${statePath}` };
  }

  let state: Record<string, unknown>;
  try {
    state = await loadStateObject(statePath);
  } catch (err) {
    return { exitCode: 2, message: (err as Error).message };
  }

  const mode = readMode(state);
  // `workflow.mode` 由 intake 落盘、specify 出口冻结，正式任务必有。缺失时不猜档位：
  // `phasesForMode` 对未登记值会落回全序列（含 design），等于按 strict 校验，会误阻断。
  if (!TASK_KIND_LAYOUTS.coding.modePhases || !(mode in TASK_KIND_LAYOUTS.coding.modePhases)) {
    return {
      exitCode: 2,
      message: `state.yaml 的 workflow.mode 缺失或未登记（${mode || '(空)'}），无法确定本档序列`,
    };
  }
  const seq = phasesForMode('coding', mode).map((p) => p.code);
  const idx = seq.indexOf(phase);
  if (idx < 0) {
    return {
      exitCode: 1,
      message: `阶段「${phase}」不在 ${mode || '(未登记)'} 档的序列内（${seq.join(' → ')}）`,
    };
  }
  const prevPhase = idx > 0 ? seq[idx - 1] : null;

  const checks: PhaseEntryCheckItem[] = [];

  // 1. 前一阶段已了结：completed；前一阶段是 design 时 skipped 也算（plan 决定不深化时
  //    唯一会产生 skipped 的地方，见 plan 6.2 的 B 支）。其它阶段的 skipped 是模板遗留值，
  //    现行流程没有技能写它 —— tasks 被 skipped 意味着没有可执行清单，不得放行进 build。
  //    in_progress / failed / 缺失都不算。
  if (prevPhase) {
    const status = phaseStatus(state, prevPhase);
    const ok = status === 'completed' || (prevPhase === 'design' && status === 'skipped');
    checks.push({
      name: 'prev_phase_completed',
      ok,
      message: ok
        ? undefined
        : `runtime.${prevPhase}.status=${status || '(缺失)'}，应为 completed${prevPhase === 'design' ? ' 或 skipped' : ''}`,
    });
  }

  // 2. 四件套（仅 normal / strict；tweak 由 ship 的 artifact-backfill 事后补齐）
  const needsFour = mode !== 'tweak';
  const changeDir = path.join(repoRoot, 'openspec', 'changes', taskId);
  if (needsFour) {
    const missing = await missingFourArtifacts(changeDir);
    checks.push({
      name: 'four_artifacts',
      ok: missing.length === 0,
      message: missing.length === 0 ? undefined : `缺失或为空：${missing.join('、')}`,
    });
  } else {
    checks.push({ name: 'four_artifacts', ok: true, skipped: 'tweak 档不要求四件套' });
  }

  // 3. 深度设计状态：strict 档进入 **design 之后**的阶段（tasks 起）时适用 —— 要求
  //    completed（文件非空且 frontmatter 带 `role: technical-design`）或 skipped 二选一；
  //    in_progress / 缺失等其它取值一律不通过。
  //    进入 design 本身时不查（它是本阶段的产出，不是入口条件）；design 不在序列的档位不适用。
  const designStatus = phaseStatus(state, 'design');
  const designIdx = seq.indexOf('design');
  const afterDesign = designIdx >= 0 && idx > designIdx;
  if (afterDesign) {
    if (designStatus === 'skipped') {
      checks.push({ name: 'detailed_design', ok: true, skipped: 'design 已确认跳过' });
    } else {
      const fileOk = await isDetailedDesignFile(changeDir);
      const ok = designStatus === 'completed' && fileOk;
      const parts: string[] = [];
      if (designStatus !== 'completed')
        parts.push(`runtime.design.status=${designStatus || '(缺失)'}`);
      if (!fileOk)
        parts.push('detailed-design.md 缺失、为空或 frontmatter 缺 role: technical-design');
      checks.push({ name: 'detailed_design', ok, message: ok ? undefined : parts.join('；') });
    }
  } else {
    checks.push({
      name: 'detailed_design',
      ok: true,
      skipped: designIdx < 0 ? 'design 不在本档序列' : '进入 design 阶段时不检查其产出',
    });
  }

  // 4. tasks 已勾完：仅进入 verify 时（build 出口 → verify 入口）。复用 tasks-lint 的复选框解析
  //    （含 N.M 顶层与 N.M.k 子步骤、跳过代码围栏），全量复选框均勾选才算完成。
  if (phase === 'verify') {
    const tasksFile = path.join(changeDir, 'tasks.md');
    if (!(await isNonEmptyFile(tasksFile))) {
      checks.push({
        name: 'tasks_all_checked',
        ok: false,
        message: 'tasks.md 缺失或为空',
      });
    } else {
      const report = await runTasksReport(tasksFile);
      if (!report.report) {
        checks.push({
          name: 'tasks_all_checked',
          ok: false,
          message: report.message ?? 'tasks.md 不可读',
        });
      } else {
        const c = report.report.checkbox;
        const ok = c.unchecked === 0;
        const sample = c.unchecked_items
          .slice(0, 5)
          .map((i) => `${i.id} ${i.label}`)
          .join('；');
        checks.push({
          name: 'tasks_all_checked',
          ok,
          message: ok
            ? undefined
            : `tasks.md 还有 ${c.unchecked} 项未勾选（顶层 ${c.unchecked_top} / 子步骤 ${c.unchecked_subtasks}）${sample ? `：${sample}` : ''}`,
        });
      }
    }
  }

  const ok = checks.every((c) => c.ok);
  return {
    exitCode: ok ? 0 : 1,
    payload: {
      repo_root: repoRoot,
      state_path: statePath,
      task_id: taskId,
      mode,
      phase,
      prev_phase: prevPhase,
      checks,
      needs_review: NEEDS_REVIEW_BY_PHASE[phase] ?? [],
    },
    message: ok ? undefined : '入口校验未通过',
  };
}
