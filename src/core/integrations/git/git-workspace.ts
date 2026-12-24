/**
 * workspace 域：主目录的工作区操作——切换到已存在的本地分支（脏工作区阻断）、
 * 暂存工作区（含未跟踪文件）与在当前分支提交全部变更。供技能流程的
 * 「切换前检查」（switch / stash 二选一）与场景收尾提交使用。
 */
import { runGit } from '../../../utils/git-run.js';
import {
  currentBranchOf,
  dirtyBlockResult,
  isWorkingTreeDirtyAt,
  localBranchExistsAt,
} from './git-branch-model.js';

const git = runGit;

export type CheckoutBranchResult = {
  exitCode: number;
  payload?: { branch: string; from_branch: string };
  message?: string;
};

export type StashPushResult = {
  exitCode: number;
  payload?: { stashed: boolean };
  message?: string;
};

export type CommitAllResult = {
  exitCode: number;
  payload?: {
    /** true = 已创建提交；false = 工作区本来就干净（幂等，不动 git） */
    committed: boolean;
    /** 新提交的 SHA（committed=true 时存在） */
    sha?: string;
    /** 提交所在分支 */
    branch?: string;
  };
  message?: string;
};

/**
 * 切换到**已存在**的本地分支（不建分支）；脏工作区则阻断——
 * 调用方（技能的「切换前检查」）应先让用户在提交 / stash 之间选择。
 */
export async function switchToBranch(
  root: string,
  targetBranchRaw: string,
): Promise<CheckoutBranchResult> {
  if (!targetBranchRaw?.trim()) {
    return { exitCode: 1, message: '用法: git-branch-checkout <branch> <repo_root>' };
  }
  const targetBranch = targetBranchRaw.trim();

  const dirty = dirtyBlockResult(root, '切换分支');
  if (dirty) return dirty;

  if (!localBranchExistsAt(root, targetBranch)) {
    return { exitCode: 1, message: `分支 ${targetBranch} 不存在` };
  }

  const fromBranch = currentBranchOf(root);
  if (fromBranch === targetBranch) {
    // 已在目标分支：视为成功（幂等），不重复 switch
    return { exitCode: 0, payload: { branch: targetBranch, from_branch: fromBranch } };
  }

  try {
    git(root, ['switch', targetBranch], { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `切换到 ${targetBranch} 失败: ${detail}` };
  }

  return { exitCode: 0, payload: { branch: targetBranch, from_branch: fromBranch } };
}

/**
 * 暂存当前工作区（含未跟踪文件），供「切换前检查」的 stash 选项使用。
 * 工作区本来就干净时不动 git，返回 stashed=false（幂等）。
 * 暂存条目可经 `git stash list` 查看、`git stash pop` 找回。
 */
export async function stashWorkingTree(root: string, message?: string): Promise<StashPushResult> {
  if (!isWorkingTreeDirtyAt(root)) {
    return { exitCode: 0, payload: { stashed: false } };
  }
  try {
    const args = ['stash', 'push', '-u'];
    if (message?.trim()) args.push('-m', message.trim());
    git(root, args, { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `git stash 失败: ${detail}` };
  }
  return { exitCode: 0, payload: { stashed: true } };
}

/**
 * 在当前分支提交全部变更（含未跟踪文件）：`git add -A` + `git commit`。
 * 工作区本来就干净时不动 git，返回 committed=false（幂等）。
 * 提交信息 = subject（首行）+ 可选 body（正文）；只做本地提交，不 push。
 */
export async function commitAllChanges(
  root: string,
  subject: string,
  body?: string,
): Promise<CommitAllResult> {
  const trimmed = subject?.trim();
  if (!trimmed) {
    return { exitCode: 1, message: '提交信息（subject）不能为空' };
  }
  if (!isWorkingTreeDirtyAt(root)) {
    return { exitCode: 0, payload: { committed: false } };
  }
  try {
    git(root, ['add', '-A'], { stdio: 'pipe' });
    const commitArgs = ['commit', '-m', trimmed];
    if (body?.trim()) commitArgs.push('-m', body.trim());
    git(root, commitArgs, { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `git commit 失败: ${detail}` };
  }
  let sha = '';
  let branch = '';
  try {
    sha = git(root, ['rev-parse', 'HEAD'], { stdio: 'pipe' }).toString().trim();
    branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD'], { stdio: 'pipe' }).toString().trim();
  } catch {
    // 元信息取不到不阻断：提交本身已成功
  }
  return { exitCode: 0, payload: { committed: true, sha, branch } };
}
