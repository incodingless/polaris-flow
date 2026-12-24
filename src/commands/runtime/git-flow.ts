/**
 * git-flow 系列运行时命令的 Commander 包装：功能分支创建 / hotfix（建、收尾、版本建议）/
 * 分支合并·列举·切换 / 工作区快照·暂存·提交。core 实现在 core/integrations/git/
 * （git-branch-model / git-hotfix / git-workspace），本层只调用 GitFlow 门面并经
 * emitHookResult 统一落终端。
 */
import { GitFlow } from '../../core/integrations/git/git-flow.js';
import { emitHookResult } from './cli-emit-result.js';

/** feature-branch-create：为任务建 git-flow 功能分支（--checkout 时主目录切过去） */
export async function featureBranchCreateCommand(
  taskId: string,
  repoRoot: string,
  options: { checkout?: boolean } = {},
): Promise<void> {
  const result = GitFlow.for(repoRoot).createFeatureBranch(taskId, options.checkout === true);
  emitHookResult('feature-branch-create', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** hotfix-branch-create：基于主干建 hotfix/<version> 并切换（经典 git-flow：分支以版本号命名） */
export async function hotfixBranchCreateCommand(version: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).createHotfixBranch(version);
  emitHookResult('hotfix-branch-create', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/**
 * hotfix-finish：经典 git-flow 的 hotfix 收尾——合主干、主干打 annotated tag、
 * 回合 develop / release（存在时）、删除 hotfix 分支；全部本地操作不 push。
 */
export async function hotfixFinishCommand(version: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).hotfixFinish(version);
  emitHookResult('hotfix-finish', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/**
 * hotfix-version-suggest：只读建议下一个 hotfix 版本号（主干最新版本 tag 的末段+1）。
 * 不动 git 状态，供 diagnose 询问版本号时生成建议值，替代 AI 手算。
 */
export async function hotfixVersionSuggestCommand(repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).suggestHotfixVersion();
  emitHookResult('hotfix-version-suggest', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** git-branch-merge：将指定分支 merge --no-ff 进主干 */
export async function gitBranchMergeCommand(sourceBranch: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).mergeBranchToMain(sourceBranch);
  emitHookResult('git-branch-merge', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** git-branch-list：列本地分支（可按前缀过滤），供交互式选择目标分支 */
export async function gitBranchListCommand(
  repoRoot: string,
  options: { prefix?: string } = {},
): Promise<void> {
  const branches = GitFlow.for(repoRoot).listLocalBranches(options.prefix ?? '');
  emitHookResult('git-branch-list', { exitCode: 0, payload: { branches } });
}

/** git-branch-checkout：切换到已存在的本地分支（脏工作区阻断） */
export async function gitBranchCheckoutCommand(branch: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).switchTo(branch);
  emitHookResult('git-branch-checkout', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** git-workspace-status：仓库状态快照（git-flow 初始化 / 当前分支 / 脏区），恒 exit 0 */
export async function gitWorkspaceStatusCommand(repoRoot: string): Promise<void> {
  const status = GitFlow.for(repoRoot).snapshot();
  emitHookResult('git-workspace-status', { exitCode: 0, payload: status });
}

/** git-stash-push：暂存当前工作区（含未跟踪文件），干净时不动 git */
export async function gitStashPushCommand(
  repoRoot: string,
  options: { message?: string } = {},
): Promise<void> {
  const result = await GitFlow.for(repoRoot).stashPush(options.message);
  emitHookResult('git-stash-push', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** git-commit：在当前分支提交全部变更（含未跟踪文件），干净时不动 git；只做本地提交，不 push */
export async function gitCommitCommand(
  subject: string,
  repoRoot: string,
  options: { body?: string } = {},
): Promise<void> {
  const result = await GitFlow.for(repoRoot).commitAll(subject, options.body);
  emitHookResult('git-commit', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}
