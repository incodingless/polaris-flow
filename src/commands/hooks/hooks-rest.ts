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
import { runTasksLint, runTasksReport } from '../../core/hooks/tasks-lint.js';
import { runWorkspaceFingerprint } from '../../core/hooks/workspace-fingerprint.js';
import { runMetricsAggregate } from '../../core/hooks/metrics-aggregate.js';
import { runVerifySignals } from '../../core/hooks/verify-signals.js';
import { runIntentionMigrate } from '../../core/hooks/intention-migrate.js';
import { runPhaseEntryCheck } from '../../core/hooks/phase-entry-check.js';
import { runFeatureBranchCheck } from '../../core/hooks/feature-branch-check.js';
import { GitFlow } from '../../core/hooks/git-flow.js';
import { create, removeWorktree } from '../../core/hooks/worktree.js';
import { draftCreateCommand } from './draft-create.js';
import { intentionValidateCommand } from './intention-validate.js';
import { taskFinalizeCommand } from './task-finalize.js';
import { taskInitCommand } from './task-init.js';

export { draftCreateCommand, intentionValidateCommand, taskInitCommand, taskFinalizeCommand };

/** tasks-lint（--report 时输出结构查询 JSON，供 build Step 2 / 4 / 6 消费） */
export async function tasksLintCommand(
  filePath: string,
  options: { report?: boolean } = {},
): Promise<void> {
  if (options.report === true) {
    const result = await runTasksReport(filePath);
    if (result.report) {
      console.log(JSON.stringify(result.report));
    }
    if (result.message) {
      console.error(`[tasks-lint] ${result.message}`);
    }
    if (result.exitCode !== 0) process.exitCode = result.exitCode;
    return;
  }
  const result = await runTasksLint(filePath);
  console.log(JSON.stringify({ pass: result.pass, violations: result.violations }));
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** workspace-fingerprint：登记工作区状态，产出 verify 证据链的 evidence SHA */
export async function workspaceFingerprintCommand(repoRoot: string): Promise<void> {
  const result = await runWorkspaceFingerprint(repoRoot);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[workspace-fingerprint] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** metrics-aggregate：聚合 5 个 scorer、算 overall / score_level 并落盘 metrics 文件 */
export async function metricsAggregateCommand(
  repoRoot: string,
  options: {
    taskId: string;
    auditViolations: number;
    auditTotalChecks: number;
    pluginRoot?: string;
    allowMissing?: boolean;
  },
): Promise<void> {
  const result = await runMetricsAggregate({
    repoRoot,
    taskId: options.taskId,
    auditViolations: options.auditViolations,
    auditTotalChecks: options.auditTotalChecks,
    pluginRoot: options.pluginRoot,
    allowMissing: options.allowMissing === true,
  });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[metrics-aggregate] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** verify-signals：verify Step 9 规模启发式的三项计数 */
export async function verifySignalsCommand(
  repoRoot: string,
  options: { tasks: string; specsDir?: string; base?: string },
): Promise<void> {
  const result = await runVerifySignals({
    repoRoot,
    tasksPath: options.tasks,
    specsDir: options.specsDir,
    baseRef: options.base,
  });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[verify-signals] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** intention-migrate：迁入 intention.md 到 openspec 并同步 state 路径字段（原子） */
export async function intentionMigrateCommand(
  repoRoot: string,
  options: { taskId: string; kind?: string },
): Promise<void> {
  const result = await runIntentionMigrate({
    repoRoot,
    taskId: options.taskId,
    kind: options.kind,
  });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[intention-migrate] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** phase-entry-check：执行层 Step 1 入口校验（前一阶段完成 / 本档产物），只读 */
export async function phaseEntryCheckCommand(
  repoRoot: string,
  options: { taskId: string; phase: string; kind?: string; worktreePath?: string },
): Promise<void> {
  const result = await runPhaseEntryCheck({
    repoRoot,
    taskId: options.taskId,
    phase: options.phase,
    kind: options.kind,
    worktreePath: options.worktreePath,
  });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[phase-entry-check] ${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/** feature-branch-check：ship Step 3 只读核对代码是否已在功能分支上 */
export async function featureBranchCheckCommand(
  repoRoot: string,
  options: { taskId: string; worktreePath?: string },
): Promise<void> {
  const result = await runFeatureBranchCheck({
    repoRoot,
    taskId: options.taskId,
    worktreePath: options.worktreePath,
  });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[feature-branch-check] ${result.message}`);
  }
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

/** worktree-remove：清理已提交完成的 worktree（脏区阻断防丢代码；幂等） */
export async function worktreeRemoveCommand(worktreePath: string): Promise<void> {
  const result = await removeWorktree(worktreePath);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[worktree-remove] 阻断：${result.message}`);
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

/** hotfix-branch-create：基于主干建 hotfix/<version> 并切换（经典 git-flow：分支以版本号命名） */
export async function hotfixBranchCreateCommand(version: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).createHotfixBranch(version);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[hotfix-branch-create] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/**
 * hotfix-finish：经典 git-flow 的 hotfix 收尾——合主干、主干打 annotated tag、
 * 回合 develop / release（存在时）、删除 hotfix 分支；全部本地操作不 push。
 */
export async function hotfixFinishCommand(version: string, repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).hotfixFinish(version);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[hotfix-finish] 阻断：${result.message}`);
  }
  if (result.exitCode !== 0) process.exitCode = result.exitCode;
}

/**
 * hotfix-version-suggest：只读建议下一个 hotfix 版本号（主干最新版本 tag 的末段+1）。
 * 不动 git 状态，供 diagnose 询问版本号时生成建议值，替代 AI 手算。
 */
export async function hotfixVersionSuggestCommand(repoRoot: string): Promise<void> {
  const result = await GitFlow.for(repoRoot).suggestHotfixVersion();
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[hotfix-version-suggest] 阻断：${result.message}`);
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

/** git-commit：在当前分支提交全部变更（含未跟踪文件），干净时不动 git；只做本地提交，不 push */
export async function gitCommitCommand(
  subject: string,
  repoRoot: string,
  options: { body?: string } = {},
): Promise<void> {
  const result = await GitFlow.for(repoRoot).commitAll(subject, options.body);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[git-commit] 阻断：${result.message}`);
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
