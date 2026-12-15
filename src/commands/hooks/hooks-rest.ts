/**
 * Phase 2/3 hooks 的 Commander 命令包装（stdout JSON / exitCode）。
 */
import { runConstitutionValidity } from '../../core/hooks/constitution-validity.js';
import { runHarnessSync, type HarnessSyncConflictMode } from '../../core/hooks/harness-sync.js';
import { runDeliveryCleanup } from '../../core/hooks/delivery-cleanup.js';
import {
  parseWorkflowTaskKind,
  workflowTaskKindErrorMessage,
  type WorkflowTaskKind,
} from '../../core/config/workflow-state.js';
import { runTasksLint } from '../../core/hooks/tasks-lint.js';
import { GitFlow } from '../../core/hooks/git-flow.js';
import { create, commitAndRemove } from '../../core/hooks/worktree.js';
import { draftCreateCommand } from './draft-create.js';
import { intentionValidateCommand } from './intention-validate.js';
import { taskFinalizeCommand } from './task-finalize.js';
import { taskInitCommand } from './task-init.js';

export { draftCreateCommand, intentionValidateCommand, taskInitCommand, taskFinalizeCommand };

/** tasks-lint */
export async function tasksLintCommand(filePath: string): Promise<void> {
  const result = await runTasksLint(filePath);
  console.log(JSON.stringify({ pass: result.pass, violations: result.violations }));
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** constitution-validity */
export async function constitutionValidityCommand(projectPath?: string): Promise<void> {
  const result = await runConstitutionValidity(projectPath || process.cwd());
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** worktree-create：检出指定分支（缺省按 git-flow 约定取 `<feature 前缀><task_id>`） */
export async function worktreeCreateCommand(
  changeId: string,
  mainRepoRoot: string,
  options: { branch?: string } = {},
): Promise<void> {
  const branch = options.branch?.trim() || GitFlow.for(mainRepoRoot).featureBranchName(changeId);
  const result = await create(changeId, mainRepoRoot, branch);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[polaris-flow] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** worktree-commit-remove：worktree 内提交后 remove */
export async function worktreeCommitRemoveCommand(
  worktreePath: string,
  message: string,
): Promise<void> {
  const result = await commitAndRemove(worktreePath, message);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[worktree-commit-remove] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** feature-branch-create：为任务建 git-flow 功能分支（--checkout 时主目录切过去） */
export async function featureBranchCreateCommand(
  taskId: string,
  repoRoot: string,
  options: { checkout?: boolean } = {},
): Promise<void> {
  const result = GitFlow.for(repoRoot).createFeatureBranch(taskId, options.checkout === true);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[feature-branch-create] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** hotfix-branch-create：基于主干建 hotfix/<issue_id> 并切换 */
export async function hotfixBranchCreateCommand(issueId: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).createHotfixBranch(issueId);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[hotfix-branch-create] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** git-branch-merge：将指定分支 merge --no-ff 进主干 */
export async function gitBranchMergeCommand(sourceBranch: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).mergeBranchToMain(sourceBranch);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[git-branch-merge] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** git-branch-list：列本地分支（可按前缀过滤），供交互式选择目标分支 */
export async function gitBranchListCommand(
  repoRoot: string,
  options: { prefix?: string } = {},
): Promise<void> {
  const branches = GitFlow.for(repoRoot).listLocalBranches(options.prefix ?? '');
  console.log(JSON.stringify({ branches }));
}

/** git-branch-checkout：切换到已存在的本地分支（脏工作区阻断） */
export async function gitBranchCheckoutCommand(branch: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).switchTo(branch);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[git-branch-checkout] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** git-workspace-status：仓库状态快照（git-flow 初始化 / 当前分支 / 脏区），恒 exit 0 */
export async function gitWorkspaceStatusCommand(repoRoot: string): Promise<void> {
  const status = GitFlow.for(repoRoot).snapshot();
  console.log(JSON.stringify(status));
}

/** git-stash-push：暂存当前工作区（含未跟踪文件），干净时不动 git */
export async function gitStashPushCommand(
  repoRoot: string,
  options: { message?: string } = {},
): Promise<void> {
  const result = await GitFlow.for(repoRoot).stashPush(options.message);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[git-stash-push] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** harness-sync */
export async function harnessSyncCommand(
  worktreePath: string,
  originRepo: string,
  changeId: string,
  conflictMode?: string,
): Promise<void> {
  const mode = (conflictMode || '') as HarnessSyncConflictMode;
  const result = await runHarnessSync(worktreePath, originRepo, changeId, mode);
  console.log(
    JSON.stringify({
      metrics_files: result.metrics_files,
      overrides_lines: result.overrides_lines,
      state_yaml: result.state_yaml,
      pre_design: result.pre_design,
    }),
  );
  if (result.message) {
    console.error(`[harness-sync] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/**
 * ship-cleanup。
 *
 * `--kind` 缺省 `coding` 仅为兼容旧调用；**对非 coding 任务必须显式传** ——
 * 写死 coding 会让「删条目」静默失败而档案照样被删（见 `delivery-cleanup.ts` 文件头）。
 */
export async function shipCleanupCommand(
  changeId: string,
  originRepo: string,
  options?: { kind?: string; dryRun?: boolean },
): Promise<void> {
  let kind: WorkflowTaskKind | undefined;
  if (options?.kind !== undefined) {
    const parsed = parseWorkflowTaskKind(options.kind);
    if (!parsed) {
      console.error(`[ship-cleanup] ${workflowTaskKindErrorMessage()}`);
      process.exitCode = 1;
      return;
    }
    kind = parsed;
  }

  const result = await runDeliveryCleanup(changeId, originRepo, kind, {
    dryRun: options?.dryRun,
  });
  if (result.plan?.ok) {
    console.log(
      JSON.stringify({
        task_id: changeId,
        kind: result.plan.kind,
        entry: result.plan.entry,
        will_delete: result.plan.willDelete,
        dry_run: options?.dryRun === true,
      }),
    );
  }
  if (result.message) {
    console.error(`[ship-cleanup] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}
