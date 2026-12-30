/**
 * specify 5.2 分支准备的前置检查（branch-precheck）：把 Step 5 幂等表 + a 表的机械判定脚本化，
 * 技能提示词只保留「采用清单分支 / 新建」「worktree / 工作目录」的用户决策（decision-point）
 * 与按 payload 路由。
 *
 * 判定流水（顺序固定，短路优先）：
 * 1. 幂等分类：state 的工作分支 `git.branch`（recorded）末段 == `task_id` 即视为
 *    「本任务分支已确定过」——按末段比对而非当前前缀全等，前缀中途变更（feature/ → feat/）
 *    不会把已确定的分支误判成其它分支；recorded 为空 = 首次，其余 = 其它分支。
 * 2. recorded 且分支已建 → `recorded-exists` 短路（直接进 5.3 工作位置幂等门，不做 git-flow
 *    环境校验——不再建分支，环境校验没有意义）。
 * 3. 分支模型推导：`git.branch_mode` 快照冻结（缺省回落 live 探测并标注未冻结）；
 *    flow 且 git-flow 失效 → H12 阻断；BASE 按模式推导（bare 用 state 主干快照 → live 回落）。
 * 4. 主目录占用扫描：遍历游标 coding 在途任务（排除本任务），占用判据两级——游标条目
 *    `branch` 字段（首选，specify 5.4 落盘，无需读任务 state）→ 缺失回落该任务 state 的
 *    `git.branch`；与当前分支相等的行断言占用（owner），两处都读不到的行标入 `ambiguous`。
 * 5. 可采用分支清单（`adoptable_branches`）：全部本地分支 − 基线/生产分支 − 被占用分支
 *    − 已被链接 worktree 检出的分支。技能按「清单非空 → 单选；清单空 → 静默默认新建」路由。
 *
 * exitCode：0 = 正常（含被占用——占用是分支决策的输入，不是错误）；
 * 2 = H12 阻断（git-flow 失效 / 基线分支缺失）；3 = 参数 / 环境错误。
 */
import path from 'path';

import {
  listLinkedWorktreeBranches,
  listLocalBranches,
  readGitFlowConfig,
  refExists,
  snapshot,
} from '../integrations/git/git-branch-model.js';
import {
  getTaskList,
  loadWorkflowState,
  parseWorkflowTaskKind,
} from '../config/workflow-yaml-config.js';
import { resolveTaskStatePath } from '../config/polaris-paths.js';
import { loadTaskStateFromFile } from '../runtime/tasks/task-state.js';
import type { HookCommandResult } from './result.js';
import { resolveRepoRoot } from './workflow-entry.js';

/** 幂等分类：提示词按此字段路由（recorded-exists 短路 / recorded-missing 补建 / 其余走用户决策） */
export type BranchPrecheckPhase =
  'recorded-exists' | 'recorded-missing' | 'recorded-other' | 'first-run';

export type BranchPrecheckPayload = {
  phase: BranchPrecheckPhase;
  /** draft state 记录的分支名（空串 = 未记录） */
  recorded_branch: string;
  /** recorded 分支是否已存在于本地（first-run 恒 false） */
  branch_exists: boolean;
  /** 主目录当前分支 */
  cur: string;
  /** 分支模型：flow = git-flow；bare = 简单分支模式 */
  mode: 'flow' | 'bare';
  /** true = 用了 state 冻结快照；false = 存量任务缺省，回落 live 探测 */
  mode_frozen: boolean;
  /** 功能分支起点（基线分支） */
  base: string;
  /** feature 前缀（bare 固定 feature/） */
  prefix: string;
  /** 主目录占用者 task_id（空串 = 未被占用）。占用判据：游标 `branch` 字段或该任务 state
   *  的 `git.branch` 与 cur 相等 */
  owner: string;
  /** 无法断言占用的在途任务行（游标 branch 为空且 state 读不到 / 分支未记录），标给用户知情 */
  ambiguous: Array<{ task_id: string; state_path: string }>;
  /**
   * **可采用分支清单**：全部本地分支 − 基线/生产分支 − 被占用分支 − 已被链接 worktree
   * 检出的分支（字母序，来自 `git branch`）。主仓当前分支合格时在清单内；
   * 技能按「清单非空 → decision-point 单选；清单空 → 静默默认新建」路由。
   */
  adoptable_branches: string[];
  /** 仅 recorded-missing 有值：true = 补建时带 --checkout；false = 只建不切。
   *  5.3 已定工作位置（git.isolation）时以它为准 —— worktree 模式绝不切主目录；
   *  未定（isolation 空）回落占用判定（未占用才 checkout）。 */
  recommended_checkout: boolean | null;
};

export type BranchPrecheckResult = HookCommandResult & {
  payload?: BranchPrecheckPayload;
};

export type BranchPrecheckArgs = {
  repoRoot?: string;
  /** draft（或已 finalize）任务的 state.yaml 绝对路径 */
  statePath?: string;
  /** specify 4.1 确认的 task_id */
  taskId?: string;
};

/** 分支名的「本任务」判定段：feature/xxx 中与 task_id 等值的最后一段 */
function lastSegment(branch: string): string {
  const idx = branch.lastIndexOf('/');
  return idx >= 0 ? branch.slice(idx + 1) : branch;
}

/** 从 state 读工作分支 `git.branch`（空串 = 未记录） */
function recordedBranchOf(state: Awaited<ReturnType<typeof loadTaskStateFromFile>>): string {
  return (state?.git?.branch ?? '').trim();
}

/** 本地分支名列举；git 异常按空清单处理（调用方已有 snapshot 兜底，不在此抛错） */
function listLocalBranchesSafe(repoRoot: string): string[] {
  try {
    return listLocalBranches(repoRoot);
  } catch {
    return [];
  }
}

/**
 * 执行 5.2 前置检查；返回结构化结果（不 process.exit）。
 */
export async function runSpecifyBranchPrecheck(
  args: BranchPrecheckArgs,
): Promise<BranchPrecheckResult> {
  const taskId = (args.taskId ?? '').trim();
  const statePathRaw = (args.statePath ?? '').trim();
  if (!taskId) {
    return { exitCode: 3, message: '缺少 --task-id（specify 4.1 确认的 task_id）' };
  }
  if (!statePathRaw) {
    return { exitCode: 3, message: '缺少 --state-path（draft state.yaml 绝对路径）' };
  }
  const repoRoot = resolveRepoRoot(args.repoRoot);
  if (!repoRoot) {
    return { exitCode: 3, message: '无法解析主仓根' };
  }
  const statePath = path.resolve(statePathRaw);

  const state = await loadTaskStateFromFile(statePath);
  if (!state) {
    return { exitCode: 3, message: `state.yaml 不存在或无法解析: ${statePath}` };
  }
  const recorded = recordedBranchOf(state);
  const ownRecorded = recorded.length > 0 && lastSegment(recorded) === taskId;

  // 幂等短路：本任务分支已确定且已建成 → 直接进 5.3，不推导分支模型、不校验 git-flow 环境
  if (ownRecorded && refExists(repoRoot, `refs/heads/${recorded}`)) {
    return {
      exitCode: 0,
      payload: {
        phase: 'recorded-exists',
        recorded_branch: recorded,
        branch_exists: true,
        cur: snapshot(repoRoot).current_branch,
        mode: 'bare',
        mode_frozen: false,
        base: '',
        prefix: '',
        owner: '',
        ambiguous: [],
        adoptable_branches: [],
        recommended_checkout: null,
      },
    };
  }

  const phase: BranchPrecheckPhase = ownRecorded
    ? 'recorded-missing'
    : recorded.length > 0
      ? 'recorded-other'
      : 'first-run';

  // a-0 取值与推导：分支模型快照冻结 → git-flow 失效阻断 → BASE / 前缀 → 占用扫描 → 可采用清单
  const ws = snapshot(repoRoot);
  const cur = ws.current_branch;
  const recordedMode = (state.git?.branch_mode ?? '').trim();
  let mode: 'flow' | 'bare';
  let modeFrozen: boolean;
  if (recordedMode === 'flow' || recordedMode === 'bare') {
    mode = recordedMode;
    modeFrozen = true;
  } else if (recordedMode === '') {
    mode = ws.gitflow_initialized ? 'flow' : 'bare';
    modeFrozen = false;
  } else {
    return { exitCode: 3, message: `git.branch_mode 非法值: ${recordedMode}（期望 flow | bare）` };
  }

  if (mode === 'flow' && !ws.gitflow_initialized) {
    return {
      exitCode: 2,
      message:
        'H12：本任务启动时为 git-flow 模式，当前 git-flow 环境已失效（gitflow.* 配置缺失）；请恢复配置（或经用户明确裁决改走简单模式）后重试，不得静默回落主干起点',
    };
  }

  const base =
    mode === 'flow'
      ? (ws.base_branch ?? '')
      : (state.git?.main_branch ?? '').trim() || ws.base_branch || '';
  if (!base) {
    return {
      exitCode: 2,
      message: 'H12：无法确定基线分支（主干缺失）；请先 git init 并创建主干分支后重试',
    };
  }

  const prefix = mode === 'flow' ? (ws.feature_prefix ?? 'feature/') : 'feature/';
  const flowConfig = mode === 'flow' ? readGitFlowConfig(repoRoot) : null;
  const production = mode === 'flow' ? (flowConfig?.master ?? '') : base;

  // 占用扫描：游标 coding 全量在途任务（排除本任务）。占用判据两级：游标条目 `branch`
  // 字段首选（specify 5.4 落盘，无需读任务 state）→ 缺失回落该任务 state 的 `git.branch`。
  // 同时收集「被占用分支」集合，供可采用清单过滤。
  const kind = parseWorkflowTaskKind('coding');
  if (!kind) {
    return { exitCode: 3, message: '内部错误：kind=coding 未登记（WORKFLOW_TASK_KINDS 缺失）' };
  }
  const wfState = await loadWorkflowState(repoRoot);
  let owner = '';
  const ambiguous: Array<{ task_id: string; state_path: string }> = [];
  const occupied = new Set<string>();
  for (const entry of getTaskList(wfState, kind)) {
    if (entry.task_id.length === 0) continue;
    const rowStatePath = resolveTaskStatePath(repoRoot, kind, entry.task_id, entry.worktree_path);
    if (rowStatePath === statePath || entry.task_id === taskId) continue;
    const entryBranch = (entry.branch ?? '').trim();
    if (entryBranch.length > 0) {
      occupied.add(entryBranch);
      if (entryBranch === cur) {
        owner = entry.task_id;
      }
      continue;
    }
    const rowState = await loadTaskStateFromFile(rowStatePath);
    const rowBranch = recordedBranchOf(rowState);
    if (!rowState || rowBranch.length === 0) {
      // 不断言占用（无法确认就不抢），标给用户知情
      ambiguous.push({ task_id: entry.task_id, state_path: rowStatePath });
      continue;
    }
    occupied.add(rowBranch);
    if (rowBranch === cur) {
      owner = entry.task_id;
    }
  }

  // 可采用分支清单：本地分支 − 基线/生产 − 被占用 − 已被链接 worktree 检出
  const excludedBase = new Set([base, production].filter((b) => b.length > 0));
  const worktreeBranches = new Set(listLinkedWorktreeBranches(repoRoot));
  const adoptableBranches = listLocalBranchesSafe(repoRoot).filter(
    (b) => !excludedBase.has(b) && !occupied.has(b) && !worktreeBranches.has(b),
  );

  return {
    exitCode: 0,
    payload: {
      phase,
      recorded_branch: recorded,
      branch_exists: recorded.length > 0 ? refExists(repoRoot, `refs/heads/${recorded}`) : false,
      cur,
      mode,
      mode_frozen: modeFrozen,
      base,
      prefix,
      owner,
      ambiguous,
      adoptable_branches: adoptableBranches,
      recommended_checkout:
        phase === 'recorded-missing'
          ? (state.git?.isolation ?? '').trim() === 'worktree'
            ? false
            : owner.length === 0
          : null,
    },
  };
}
