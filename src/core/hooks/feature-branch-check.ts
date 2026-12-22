/**
 * feature-branch-check：ship Step 3「代码已在功能分支上」的只读核对（唯一出处）。
 *
 * 原 SKILL.md 让 AI 自己决定「查 worktree 还是主仓」、自己跑 `git branch --show-current`、
 * 自己跟 `state.yaml` 的 `worktree.branch` 比、自己处理 detached HEAD —— 四个手工步骤，
 * 任一步抄错都会把「切错分支」误报成「核对通过」。
 *
 * 规则（与 ship Step 3 一致）：
 *   - 核对目录：`worktree_path` 非空 ⇒ 该 worktree；否则主仓根 `repo_root`
 *   - 期望分支：state.yaml 的 `worktree.branch`（specify 出口 5.5.2 ② 落盘，任务内冻结）
 *   - 实际分支：核对目录上的 `git branch --show-current`；detached HEAD 时为空 ⇒ 不匹配
 *   - **只读**：不切分支、不写 state。不匹配时由 ship 技能阻断并交用户处理，
 *     本脚本不代为 checkout（ship 不做分支管理）。
 *
 * 顺带给出分支模式（`git.branch_mode`，存量任务缺省回落 live 探测），供 ship Step 7 摘要的
 * 「后续」文案二选一 —— 这一步原本也是 AI 在提示词里手推。
 */
import { loadStateObject, resolveStateFilePath } from './task-state-entry.js';
import { GitFlow } from './git-flow.js';
import { fileExists } from '../../utils/file-system.js';

export type FeatureBranchCheckResult = {
  exitCode: number;
  payload?: {
    /** 实际核对的目录（worktree 或主仓） */
    check_dir: string;
    /** 期望分支（state.yaml `worktree.branch`） */
    expected_branch: string;
    /** 实际分支；detached HEAD 为空串 */
    actual_branch: string;
    /** 是否 detached HEAD */
    detached: boolean;
    /** 期望与实际是否一致 */
    matched: boolean;
    /** 分支模式：flow | bare */
    branch_mode: 'flow' | 'bare';
  };
  message?: string;
};

export type FeatureBranchCheckOptions = {
  repoRoot: string;
  taskId: string;
  /** 交接里的 `worktree_path`；非空 ⇒ 核对该 worktree */
  worktreePath?: string;
};

/**
 * 核对代码是否已在功能分支上。只读，不持锁、不写盘、不动 git 状态。
 */
export async function runFeatureBranchCheck(
  options: FeatureBranchCheckOptions,
): Promise<FeatureBranchCheckResult> {
  const taskId = (options.taskId ?? '').trim();
  if (!taskId) {
    return { exitCode: 2, message: '缺少 --task-id（本技能须经 intake 进入）' };
  }

  const repoRoot = (options.repoRoot ?? '').trim();
  if (!repoRoot || !(await fileExists(repoRoot))) {
    return { exitCode: 2, message: `主仓根不存在: ${repoRoot || '<empty>'}` };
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

  const wt = (state.worktree ?? {}) as Record<string, unknown>;
  const expected = typeof wt.branch === 'string' ? wt.branch.trim() : '';
  if (!expected) {
    return {
      exitCode: 2,
      message: `state.yaml 的 worktree.branch 为空（${taskId}）—— 功能分支由 specify 出口落盘，缺失说明任务未走完 specify`,
    };
  }

  const checkDir = (options.worktreePath ?? '').trim() || repoRoot;
  if (!(await fileExists(checkDir))) {
    return { exitCode: 2, message: `核对目录不存在: ${checkDir}` };
  }

  const flow = GitFlow.for(checkDir);
  const actual = flow.currentBranch();
  const detached = actual === '';

  // 分支模式：按任务冻结的 git.branch_mode；存量任务缺省回落 live 探测
  const git = (state.git ?? {}) as Record<string, unknown>;
  const frozen = typeof git.branch_mode === 'string' ? git.branch_mode.trim() : '';
  const branchMode: 'flow' | 'bare' =
    frozen === 'flow' || frozen === 'bare'
      ? frozen
      : GitFlow.for(repoRoot).snapshot().gitflow_initialized
        ? 'flow'
        : 'bare';

  const matched = actual === expected;
  return {
    exitCode: matched ? 0 : 1,
    payload: {
      check_dir: checkDir,
      expected_branch: expected,
      actual_branch: actual,
      detached,
      matched,
      branch_mode: branchMode,
    },
    message: matched
      ? undefined
      : detached
        ? `核对目录处于 detached HEAD，期望在分支 ${expected} 上`
        : `当前分支 ${actual} ≠ 期望的功能分支 ${expected}`,
  };
}
