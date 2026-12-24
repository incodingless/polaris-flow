/**
 * 任务 state.yaml RMW 入口（对齐 assets/shared/scripts/task-state-entry.mjs）。
 * 通用点路径 get/set + enter-phase / complete-phase / set-identity / get-identity。
 * 写 ops 持 task-state-<id>.lock；读 ops 不加锁。
 *
 * 职责收敛（Phase 4.2 拆分后）：本文件只做「参数编排 + 锁 + phase 写入/出口校验调度」。
 * 值语法解析在 `parse-set-value.ts`；阶段块纯函数在 `phase-block.ts`；出口完整性校验在
 * `../phase-validation.ts`；set-checkbox 的双文件原子写在 `./checkbox-entry.ts`。
 */
import path from 'path';

import type { WorkflowTaskKind } from '../../domain/types.js';
import {
  getTaskStateLockPath,
  getTaskStatePath,
  resolveTaskStatePath,
} from '../../config/polaris-paths.js';
import { getByPath, setByPath } from '../../../utils/dotted-path.js';
import {
  readYamlObjectOrEmptySync,
  readYamlObjectOrThrow,
  writeYamlObjectPreservingComments,
} from '../../../utils/yaml-io.js';
import { fileExists } from '../../../utils/file-system.js';
import { nextPhaseForMode } from './task-kind-layout.js';
import { parseWorkflowTaskKind } from '../../config/workflow-yaml-config.js';
import { resolveRepoRoot } from '../../hooks/workflow-entry.js';
import { acquireExclusiveLock, WorkflowLockError } from '../workflow-lock.js';
import type { HookCommandResult } from '../../hooks/result.js';
import { checkPhaseWrite, checkPhaseExitFields } from '../phase-validation.js';
import { runSetCheckbox } from './checkbox-entry.js';
import { parseSetAssignment, TaskStateEntryParamError } from './parse-set-value.js';
import {
  applyCompletePhase,
  applyEnterPhase,
  applyIdentity,
  extractIdentity,
  resolveBlockStyle,
  type BlockStyle,
} from './phase-block.js';

export type TaskStateEntryOp =
  | 'get'
  | 'get-json'
  | 'set'
  | 'enter-phase'
  | 'complete-phase'
  | 'set-identity'
  | 'get-identity'
  | 'set-checkbox';

export type TaskStateEntryArgs = {
  op: TaskStateEntryOp;
  repoRoot?: string;
  taskId?: string;
  /** 覆盖解析路径；优先级最高 */
  statePath?: string;
  kind?: string;
  /** get：一个或多个点路径 */
  paths?: string[];
  /** get-json：逗号分隔路径子集；空则整文件 */
  pathsCsv?: string;
  /** set：path=value 列表 */
  sets?: string[];
  phase?: string;
  nextPhase?: string;
  blockStyle?: BlockStyle;
  /** set-identity 顶层字段 */
  reqName?: string;
  reqNameCn?: string;
  reqPrefix?: string;
  name?: string;
  pagePrefix?: string;
  workDir?: string;
  deliveredName?: string;
  /** 锁写者标识；缺省用 op 名 */
  skill?: string;
  /** set-checkbox：项目根相对路径（posix） */
  file?: string;
  /** set-checkbox：复选框序号（0-based，按出现顺序） */
  index?: number;
  /** set-checkbox：目标勾选态 */
  checked?: boolean;
  /**
   * 跳过 phase 写入校验（一次性修正存量脏数据用）。
   * 绕过**不静默**：会往 `.polaris/overrides.log` 追加一行留痕。
   */
  forcePhase?: boolean;
  lockOptions?: {
    staleMs?: number;
    spinMs?: number;
    pollMs?: number;
    now?: () => number;
  };
};

export type TaskStateEntryResult = HookCommandResult & {
  /** get / get-json / get-identity 的结构化结果（命令层经 emitHookResult 输出） */
  value?: unknown;
};

/**
 * 解析 state.yaml 绝对路径（RMW 写入链路专用）。
 * 优先级：--state-path > 主仓/kind 路径（polaris-paths 单点口径）读出 worktree 指针 > primary。
 *
 * 与 `polaris-paths.resolveTaskStatePath`（读取链路，worktree 位置来自游标条目字段）的分工：
 * 写入前游标可能尚未登记，位置只能从已落盘 state.yaml 的 `git.worktree.path` 指针二次解析。
 */
export async function resolveStateFilePath(
  repoRoot: string,
  taskId: string,
  options?: { statePath?: string; kind?: WorkflowTaskKind | null },
): Promise<string> {
  if (options?.statePath) {
    return path.resolve(options.statePath);
  }

  const kind = options?.kind ?? 'coding';
  const primary = resolveTaskStatePath(repoRoot, kind, taskId);

  // 先读主仓（或 kind 路径）看 worktree 指针（git.worktree.path，worktree 内任务的 state 落点）
  if (await fileExists(primary)) {
    const raw = readYamlObjectOrEmptySync<Record<string, unknown>>(primary, {});
    const git = raw.git as Record<string, unknown> | undefined;
    const wt = git?.worktree as Record<string, unknown> | undefined;
    const wtPath = typeof wt?.path === 'string' ? wt.path.trim() : '';
    if (wtPath) {
      const wtState = getTaskStatePath(wtPath, taskId);
      if (await fileExists(wtState)) {
        return wtState;
      }
    }
  }

  return primary;
}

/**
 * 执行 task-state-entry；返回 exitCode（不 process.exit）。
 */
export async function runTaskStateEntry(args: TaskStateEntryArgs): Promise<TaskStateEntryResult> {
  if (!args.op) {
    return {
      exitCode: 3,
      message:
        '缺少 op(get|get-json|set|enter-phase|complete-phase|set-identity|get-identity|set-checkbox)',
    };
  }

  const taskId = (args.taskId ?? '').trim();
  if (!args.statePath && !taskId) {
    return { exitCode: 3, message: '缺少 --task-id（或提供 --state-path）' };
  }

  const repoRoot = resolveRepoRoot(args.repoRoot);
  if (!repoRoot && !args.statePath) {
    return { exitCode: 3, message: '无法解析主仓根' };
  }

  const kind = parseWorkflowTaskKind(args.kind);
  let statePath: string;
  try {
    statePath = args.statePath
      ? path.resolve(args.statePath)
      : await resolveStateFilePath(repoRoot!, taskId, { kind, statePath: args.statePath });
  } catch (err) {
    return { exitCode: 3, message: (err as Error).message };
  }

  const isWrite =
    args.op === 'set' ||
    args.op === 'enter-phase' ||
    args.op === 'complete-phase' ||
    args.op === 'set-identity' ||
    args.op === 'set-checkbox';

  if (!isWrite) {
    return runReadOp(args, statePath);
  }

  if (!(await fileExists(statePath)) && args.op !== 'set' && args.op !== 'set-identity') {
    // enter/complete 需要已有文件；set/set-identity 允许新建
    if (args.op === 'enter-phase' || args.op === 'complete-phase') {
      return { exitCode: 2, message: `state 文件不存在: ${statePath}` };
    }
  }

  const lockId = taskId || path.basename(path.dirname(statePath));
  const lockRepo = repoRoot ?? findRepoRootFromState(statePath);
  if (!lockRepo) {
    return { exitCode: 3, message: '无法解析锁目录所属仓库根' };
  }

  // phase 写入校验（A 案 G3）单点收集：enter/complete-phase 的 `--phase` / `--next-phase`，
  // 以及 `set workflow.phase=...`（镜像推进）都写 phase，全部复用同一处 checkPhaseWrite。
  // kind 未知时不校验（无法确定合法集合，不猜）；overrides.log 需要仓库根，故在 lockRepo 之后。
  const phaseChecks: Array<{ op: string; phase: string }> = [];
  if (args.op === 'enter-phase' || args.op === 'complete-phase') {
    if (args.phase !== undefined) {
      phaseChecks.push({ op: `${args.op} --phase`, phase: args.phase });
    }
    if (args.nextPhase !== undefined) {
      phaseChecks.push({ op: `${args.op} --next-phase`, phase: args.nextPhase });
    }
  }
  if (args.op === 'set' && args.sets?.length) {
    for (const raw of args.sets) {
      let phase0: unknown;
      try {
        const { path: p, value } = parseSetAssignment(raw);
        if (p.trim() !== 'workflow.phase') continue;
        phase0 = value;
      } catch {
        continue; // 非法 path=value 交给 runWriteOp 统一报错
      }
      phaseChecks.push({
        op: 'set phase',
        phase: typeof phase0 === 'string' ? phase0 : String(phase0 ?? ''),
      });
    }
  }
  const phaseWarnings: string[] = [];
  for (const { op, phase } of phaseChecks) {
    const check = await checkPhaseWrite({
      repoRoot: lockRepo,
      kind,
      phase,
      skill: args.skill || args.op,
      taskId: lockId,
      op,
      force: args.forcePhase,
    });
    if (!check.ok) {
      return { exitCode: 3, message: check.message };
    }
    phaseWarnings.push(...(check.lines ?? []));
  }

  // complete-phase 出口完整性校验（G3 同族）：目标阶段要求已落盘的字段缺失时阻断，
  // 把「判定已做、落盘被跳过」从静默放行变成显式报错。complete-phase 已保证 state 文件存在。
  if (args.op === 'complete-phase') {
    const exitCheck = await checkPhaseExitFields(statePath, kind, args.phase ?? '');
    if (!exitCheck.ok) {
      return { exitCode: 3, message: exitCheck.message };
    }
  }

  let lock;
  try {
    lock = await acquireExclusiveLock(
      getTaskStateLockPath(lockRepo, lockId),
      args.skill || args.op,
      { ...args.lockOptions, label: `task-state-${lockId}.lock` },
    );
  } catch (err) {
    if (err instanceof WorkflowLockError) {
      return {
        exitCode: 1,
        message: err.message,
        lines: [`  锁内容: ${err.holder}`, `  请手动检查 ${err.lockPath} 持有者后清理`],
      };
    }
    throw err;
  }

  try {
    const result = await runWriteOp(args, statePath, kind, lockRepo);
    return phaseWarnings.length > 0
      ? { ...result, lines: [...(result.lines ?? []), ...phaseWarnings] }
      : result;
  } finally {
    lock.release();
  }
}

/** 从 state 路径向上找含 .polaris 的仓库根 */
function findRepoRootFromState(statePath: string): string | null {
  let dir = path.dirname(statePath);
  for (let i = 0; i < 8; i++) {
    if (path.basename(dir) === '.polaris') {
      return path.dirname(dir);
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** 只读 ops */
async function runReadOp(
  args: TaskStateEntryArgs,
  statePath: string,
): Promise<TaskStateEntryResult> {
  if (!(await fileExists(statePath))) {
    if (args.op === 'get-identity') {
      const empty = extractIdentity({});
      return { exitCode: 0, value: empty, payload: empty };
    }
    return { exitCode: 2, message: `state 文件不存在: ${statePath}` };
  }

  let state: Record<string, unknown>;
  try {
    state = await readYamlObjectOrThrow(statePath);
  } catch (err) {
    return { exitCode: 2, message: (err as Error).message };
  }

  switch (args.op) {
    case 'get': {
      const paths = args.paths ?? [];
      if (paths.length === 0) {
        return { exitCode: 3, message: 'get 需要至少一个 --path' };
      }
      if (paths.length === 1) {
        const v = getByPath(state, paths[0]);
        return { exitCode: 0, value: v, payload: v === undefined ? '' : v };
      }
      const obj: Record<string, unknown> = {};
      for (const p of paths) {
        obj[p] = getByPath(state, p) ?? null;
      }
      return { exitCode: 0, value: obj, payload: obj };
    }
    case 'get-json': {
      if (args.pathsCsv) {
        const paths = args.pathsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const obj: Record<string, unknown> = {};
        for (const p of paths) {
          obj[p] = getByPath(state, p) ?? null;
        }
        return { exitCode: 0, value: obj, payload: obj };
      }
      return { exitCode: 0, value: state, payload: state };
    }
    case 'get-identity': {
      const id = extractIdentity(state);
      return { exitCode: 0, value: id, payload: id };
    }
    default:
      return { exitCode: 3, message: `未知读 op '${args.op}'` };
  }
}

/** 写 ops（调用方已持锁） */
async function runWriteOp(
  args: TaskStateEntryArgs,
  statePath: string,
  kind: ReturnType<typeof parseWorkflowTaskKind>,
  repoRoot: string,
): Promise<TaskStateEntryResult> {
  // set-checkbox 不是 state.yaml 的修改，而是「改 tasks.md + 同锁同步 state 计数」。
  // 单独分支：通用路径末尾会无条件写回 state.yaml，而 state.yaml 可能不存在
  // （debug 族），无脑回写会凭空造出一个空 state.yaml。
  if (args.op === 'set-checkbox') {
    return runSetCheckbox(args, statePath, repoRoot);
  }

  let state: Record<string, unknown>;
  try {
    state = await readYamlObjectOrThrow(statePath);
  } catch (err) {
    return { exitCode: 2, message: (err as Error).message };
  }

  let next: Record<string, unknown>;
  try {
    switch (args.op) {
      case 'set': {
        if (!args.sets || args.sets.length === 0) {
          throw new TaskStateEntryParamError('set 需要至少一个 --set path=value');
        }
        next = structuredClone(state);
        for (const raw of args.sets) {
          const { path: p, value } = parseSetAssignment(raw);
          setByPath(next, p, value);
        }
        break;
      }
      case 'enter-phase': {
        const phase = (args.phase ?? '').trim();
        if (!phase) throw new TaskStateEntryParamError('enter-phase 需要 --phase');
        const style = resolveBlockStyle(state, kind, args.blockStyle);
        next = applyEnterPhase(state, phase, style);
        break;
      }
      case 'complete-phase': {
        const phase = (args.phase ?? '').trim();
        if (!phase) throw new TaskStateEntryParamError('complete-phase 需要 --phase');
        const style = resolveBlockStyle(state, kind, args.blockStyle);
        // `--next-phase` 缺省 → 按本任务的工作流（`workflow.mode`）从阶段表派生下一段
        // （`phasesForMode` 的唯一真相）。显式传入仍优先：`plan` 的 design / tasks 二分支、
        // 以及升降档后的 phase 前移都依赖它。`kind` 缺失时无法派生 ⇒ 保持「不推 phase」。
        const modeRaw = getByPath(state, 'workflow.mode');
        const nextPhase =
          args.nextPhase?.trim() ||
          (kind
            ? nextPhaseForMode(kind, typeof modeRaw === 'string' ? modeRaw : '', phase)
            : null) ||
          undefined;
        next = applyCompletePhase(state, phase, style, nextPhase);
        break;
      }
      case 'set-identity': {
        next = applyIdentity(state, {
          reqName: args.reqName,
          reqNameCn: args.reqNameCn,
          reqPrefix: args.reqPrefix,
          name: args.name,
          pagePrefix: args.pagePrefix,
          workDir: args.workDir,
          deliveredName: args.deliveredName,
        });
        break;
      }
      default:
        throw new TaskStateEntryParamError(`未知写 op '${args.op}'`);
    }
  } catch (err) {
    if (err instanceof TaskStateEntryParamError) {
      return { exitCode: 3, message: err.message };
    }
    throw err;
  }

  await writeYamlObjectPreservingComments(statePath, next);

  // 写后轻校验：文件可读
  try {
    await readYamlObjectOrThrow(statePath);
  } catch (err) {
    return { exitCode: 2, message: `写后校验失败: ${(err as Error).message}` };
  }

  return { exitCode: 0 };
}
