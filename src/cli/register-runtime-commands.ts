/**
 * 运行时 `polaris-flow` 子命令：hooks / scripts 薄包装调用，不出现在 `polaris --help`。
 */
import type { Command } from 'commander';

import { configGetCommand } from '../commands/config.js';
import { hostHookCommand, sessionStartCommand } from '../commands/hooks/host-hook.js';
import { stateNextCommand } from '../commands/hooks/state.js';
import { workflowEntryCommand } from '../commands/hooks/workflow-entry.js';
import { taskEntryCommand } from '../commands/hooks/task-entry.js';
import { taskStateEntryCommand } from '../commands/hooks/task-state-entry.js';
import { splitChildrenCommand } from '../commands/hooks/split-children.js';
import { finishChildCommand } from '../commands/hooks/finish-child.js';
import {
  constitutionValidityCommand,
  draftCreateCommand,
  featureBranchCreateCommand,
  harnessSyncCommand,
  hotfixBranchCreateCommand,
  hotfixFinishCommand,
  hotfixVersionSuggestCommand,
  gitBranchMergeCommand,
  gitBranchListCommand,
  gitBranchCheckoutCommand,
  gitWorkspaceStatusCommand,
  gitStashPushCommand,
  gitCommitCommand,
  shipCleanupCommand,
  taskFinalizeCommand,
  taskInitCommand,
  tasksLintCommand,
  intentionValidateCommand,
  worktreeCreateCommand,
  worktreeRemoveCommand,
  workspaceFingerprintCommand,
  metricsAggregateCommand,
  verifySignalsCommand,
  intentionMigrateCommand,
  phaseEntryCheckCommand,
  featureBranchCheckCommand,
} from '../commands/hooks/hooks-rest.js';

/** hooks/scripts 薄包装经 `_polaris-cli.mjs` 追加的平台选项 */
const PLATFORM_OPTION = ['--platform <id>', 'platform id (claude|cursor|trae)'] as const;

/**
 * 注册 polaris-flow 运行时命令（workflow / task-state / worktree / lint 等）。
 */
export function registerRuntimeCommands(program: Command): void {
  const configProgram = program.command('config').description('Read .polaris/config.yaml values');

  configProgram
    .command('get <key>')
    .description('Get a config value by dot path (language / platform / test.commands.unit …)')
    .argument('[path]', 'project root', process.cwd())
    .option('--json', 'output JSON (language includes language_name)')
    .action(async (key: string, path: string, options: { json?: boolean }) => {
      await configGetCommand(key, path, { json: options.json });
    });

  program
    .command('host-hook')
    .description('Host lifecycle hook dispatcher: parse stdin and route by event')
    .argument('[path]', 'project root directory')
    .option(...PLATFORM_OPTION)
    .option(
      '--fallback-event <name>',
      'when stdin lacks hook_event_name, treat as this event (e.g. SessionStart)',
    )
    .action(
      async (
        projectPath: string | undefined,
        options: { platform?: string; fallbackEvent?: string },
      ) => {
        await hostHookCommand(projectPath, {
          platform: options.platform,
          fallbackEvent: options.fallbackEvent,
        });
      },
    );

  program
    .command('session-start')
    .description('Alias of host-hook with --fallback-event SessionStart')
    .argument('[path]', 'project root directory')
    .option(...PLATFORM_OPTION)
    .action(async (projectPath: string | undefined, options: { platform?: string }) => {
      await sessionStartCommand(projectPath, { platform: options.platform });
    });

  program
    .command('workflow-entry')
    .description('RMW .polaris/workflow.yaml under workflow.lock (H12)')
    .argument('<op>', 'append-active|update-active|rename-active|delete-active|get-active-changes')
    .option(
      '--skill <name>',
      'lock writer id（写 op 必填，由核心层校验；get-active-changes 只读不需）',
    )
    .requiredOption('--kind <kind>', 'task kind: coding|requirement|testcase|prototype|debug')
    .option('--repo-root <path>', 'main repo root')
    .option('--task-id <id>')
    .option('--phase <phase>', 'get-active-changes: 按各任务 state.yaml 的阶段过滤')
    .option('--channel <name>', 'debug 族通道：bugfix|hotfix')
    .option(
      '--format <format>',
      'get-active-changes: ids (default，不读 state.yaml) | full（含 phase / mode / skill）',
      'ids',
    )
    .option('--worktree-path <path>')
    .option('--started-at <iso>')
    .option('--where-task-id <id>')
    .option('--from <id>')
    .option('--to <id>')
    .option(...PLATFORM_OPTION)
    .option(
      '--set <kv...>',
      'update-active: worktree-path=...',
      (val, prev: string[]) => {
        prev.push(val);
        return prev;
      },
      [] as string[],
    )
    .action(async (op: string, options) => {
      await workflowEntryCommand(op, {
        skill: options.skill,
        kind: options.kind,
        repoRoot: options.repoRoot,
        taskId: options.taskId,
        worktreePath: options.worktreePath,
        startedAt: options.startedAt,
        whereTaskId: options.whereTaskId,
        from: options.from,
        to: options.to,
        set: options.set,
        channel: options.channel,
        format: options.format,
        phase: options.phase,
      });
    });

  program
    .command('task-state-entry')
    .description(
      'RMW .polaris/tasks/<id>/state.yaml (get/set/enter-phase/complete-phase/identity) 与 tasks.md 复选框 (set-checkbox)',
    )
    .argument(
      '<op>',
      'get|get-json|set|enter-phase|complete-phase|set-identity|get-identity|set-checkbox',
    )
    .option('--repo-root <path>', 'main repo root')
    .option('--task-id <id>', 'task id under .polaris/tasks (or testcases)')
    .option('--state-path <path>', 'override absolute state.yaml path')
    .option('--kind <kind>', 'coding|requirement|testcase|prototype|debug (block-style hint)')
    .option(
      '--path <dotted>',
      'get: dotted path (repeatable)',
      (val, prev: string[]) => {
        prev.push(val);
        return prev;
      },
      [] as string[],
    )
    .option('--paths <csv>', 'get-json: comma-separated paths subset')
    .option(
      '--set <kv>',
      'set: path=value (repeatable)',
      (val, prev: string[]) => {
        prev.push(val);
        return prev;
      },
      [] as string[],
    )
    .option('--phase <phase>', 'enter-phase / complete-phase')
    .option('--next-phase <phase>', 'complete-phase: advance top-level phase')
    .option('--block-style <style>', 'runtime|top-level|auto')
    .option('--skill <name>', 'lock writer id')
    .option('--req-name <v>')
    .option('--req-name-cn <v>')
    .option('--req-prefix <v>')
    .option('--name <v>')
    .option('--page-prefix <v>')
    .option('--work-dir <v>')
    .option('--delivered-name <v>')
    .option('--file <relpath>', 'set-checkbox: tasks.md 的项目根相对路径')
    .option('--index <n>', 'set-checkbox: 复选框序号（0-based，按出现顺序）')
    .option('--checked <bool>', 'set-checkbox: true|false')
    .option('--force-phase', 'skip phase whitelist check (logged to .polaris/overrides.log)')
    .option(...PLATFORM_OPTION)
    .action(async (op: string, options) => {
      await taskStateEntryCommand(op, {
        repoRoot: options.repoRoot,
        taskId: options.taskId,
        statePath: options.statePath,
        kind: options.kind,
        path: options.path,
        paths: options.paths,
        set: options.set,
        phase: options.phase,
        nextPhase: options.nextPhase,
        blockStyle: options.blockStyle,
        skill: options.skill,
        reqName: options.reqName,
        reqNameCn: options.reqNameCn,
        reqPrefix: options.reqPrefix,
        name: options.name,
        pagePrefix: options.pagePrefix,
        workDir: options.workDir,
        deliveredName: options.deliveredName,
        file: options.file,
        index: options.index,
        checked: options.checked,
        forcePhase: options.forcePhase,
      });
    });

  const stateProgram = program.command('state').description('Workflow phase transition helper');

  stateProgram
    .command('next')
    .description(
      'Resolve next skill from workflow phase + auto_transition (NEXT: auto|manual|done)',
    )
    .argument('<change-name>', 'coding / requirement / testcase / prototype id')
    .option('--repo-root <path>', 'main repo root')
    .option(...PLATFORM_OPTION)
    .action(async (changeName: string, options: { repoRoot?: string }) => {
      await stateNextCommand(changeName, { repoRoot: options.repoRoot });
    });

  program
    .command('draft-create')
    .description('Create .polaris/<tasks|testcases>/draft-* directory by kind')
    .argument('<repo_root>', 'project root')
    .requiredOption('--kind <kind>', 'task kind: coding|requirement|testcase|prototype')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { kind: string }) => {
      await draftCreateCommand(repoRoot, options.kind);
    });

  program
    .command('task-init')
    .description(
      'Init task dir + state.yaml by kind (requirement/prototype/debug need --task-id, no draft)',
    )
    .argument('<repo_root>', 'project root')
    .requiredOption('--kind <kind>', 'task kind: coding|requirement|testcase|prototype|debug')
    .option('--task-id <id>', 'formal task id (required when kind does not use draft)')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { kind: string; taskId?: string }) => {
      await taskInitCommand(repoRoot, { kind: options.kind, taskId: options.taskId });
    });

  program
    .command('task-entry')
    .description(
      'intake 专用的「进入任务」原语：一次调用返回 create|resolve-drafts|draft-in-flight|select|handover|resume|block',
    )
    .requiredOption('--kind <kind>', 'task kind: coding|requirement|testcase|prototype|debug')
    .requiredOption('--as <skill>', 'caller name (family-relative; always intake)')
    .option('--mode <mode>', 'workflow mode; written only when creating (tweak|normal|strict)')
    .option('--task-id <id>', 're-run for a candidate chosen by the user')
    .option(
      '--create',
      'force create a new task even when other tasks are active (blocked if a draft-* task is still in flight)',
    )
    .option('--started-at <iso>', 'started_at written on create')
    .option('--repo-root <path>', 'main repo root')
    .option(...PLATFORM_OPTION)
    .action(
      async (options: {
        kind: string;
        as: string;
        mode?: string;
        taskId?: string;
        create?: boolean;
        startedAt?: string;
        repoRoot?: string;
      }) => {
        await taskEntryCommand({
          kind: options.kind,
          as: options.as,
          mode: options.mode,
          taskId: options.taskId,
          create: options.create,
          startedAt: options.startedAt,
          repoRoot: options.repoRoot,
        });
      },
    );

  program
    .command('task-finalize')
    .description('Specify: rename draft to change_id + workflow rename-active')
    .argument('<repo_root>', 'project root')
    .argument('<draft_name>', 'draft-* name')
    .argument('<change_id>', 'final change id')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, draftName: string, changeId: string) => {
      await taskFinalizeCommand(repoRoot, draftName, changeId);
    });

  program
    .command('split-children')
    .description('Specify: build formal child tasks from parent pending_children')
    .argument('<repo_root>', 'project root')
    .argument('<parent_task_id>', 'parent task id')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, parentTaskId: string) => {
      await splitChildrenCommand(repoRoot, parentTaskId);
    });

  program
    .command('finish-child')
    .description('Ship: remove self from parent pending_children, archive parent when last')
    .argument('<repo_root>', 'project root')
    .argument('<child_task_id>', 'child task id')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, childTaskId: string) => {
      await finishChildCommand(repoRoot, childTaskId);
    });

  program
    .command('tasks-lint')
    .description('Lint tasks.md for plan/tasks gate')
    .argument('<file>', 'path to tasks.md')
    .option(
      '--report',
      '结构查询模式：输出批次 / 未完成顶层任务数 / 复选框状态 JSON（build Step 2 / 4 / 6 消费）',
    )
    .option(...PLATFORM_OPTION)
    .action(async (file: string, options: { report?: boolean }) => {
      await tasksLintCommand(file, { report: options.report === true });
    });

  program
    .command('workspace-fingerprint')
    .description(
      '登记工作区状态：HEAD SHA + 脏文件数（排除 .polaris）+ 未提交改动指纹 → evidence SHA（verify Step 2）',
    )
    .argument('<repo_root>', 'repository root（worktree 模式即 worktree 根）')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string) => {
      await workspaceFingerprintCommand(repoRoot);
    });

  program
    .command('metrics-aggregate')
    .description(
      '聚合 5 个 scorer、按 scorer.weights 加权算 overall_score 与 score_level，落盘 .polaris/metrics/<ts>-metrics.json（verify Step 8）',
    )
    .argument('<repo_root>', 'repository root（worktree 模式即 worktree 根）')
    .requiredOption('--task-id <id>')
    .requiredOption('--audit-violations <n>', 'Step 6.1 Constitution 审计违规数')
    .requiredOption('--audit-total <n>', 'Step 6.1 Constitution 审计核对项总数（无分母填 1）')
    .option('--plugin-root <path>', '缺省 <repo_root>/.polaris/skills/polaris')
    .option('--allow-missing', '用户批准跳过缺失 scorer 时放行（缺失项不参与 overall，结果留痕）')
    .option(...PLATFORM_OPTION)
    .action(
      async (
        repoRoot: string,
        options: {
          taskId: string;
          auditViolations: string;
          auditTotal: string;
          pluginRoot?: string;
          allowMissing?: boolean;
        },
      ) => {
        await metricsAggregateCommand(repoRoot, {
          taskId: options.taskId,
          auditViolations: Number(options.auditViolations),
          auditTotalChecks: Number(options.auditTotal),
          pluginRoot: options.pluginRoot,
          allowMissing: options.allowMissing === true,
        });
      },
    );

  program
    .command('verify-signals')
    .description(
      'verify Step 9 规模启发式三项计数：tasks 顶层任务数 / specs capability 目录数 / 变更文件数（JSON）',
    )
    .argument('<repo_root>', 'repository root（worktree 模式即 worktree 根）')
    .requiredOption('--tasks <path>', 'tasks.md 路径（相对 repo_root 或绝对）')
    .option('--specs-dir <path>', 'specs 目录；缺省 = tasks.md 同级 specs/')
    .option('--base <ref>', '基线 ref（有则走提交区间口径；缺省按工作区口径）')
    .option(...PLATFORM_OPTION)
    .action(
      async (repoRoot: string, options: { tasks: string; specsDir?: string; base?: string }) => {
        await verifySignalsCommand(repoRoot, options);
      },
    );

  program
    .command('intention-migrate')
    .description(
      '迁入 .polaris/tasks/<id>/intention.md 到 openspec/changes/<id>/ 并同步 state 的 intention_path（原子；plan 4.5 与 tasks 2.0 共用）',
    )
    .argument('<repo_root>', '工作根（worktree 模式 = worktree 根）')
    .requiredOption('--task-id <id>')
    .option('--kind <kind>', 'default: coding')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { taskId: string; kind?: string }) => {
      await intentionMigrateCommand(repoRoot, { taskId: options.taskId, kind: options.kind });
    });

  program
    .command('phase-entry-check')
    .description(
      '执行层 Step 1 入口校验：前一阶段完成 + 本档位产物（四件套 / detailed-design）；评审 Verdict 与覆写询问不在此判定（JSON）',
    )
    .argument('<repo_root>', '主仓根（worktree 模式另传 --worktree-path）')
    .requiredOption('--task-id <id>', '任务 id')
    .requiredOption('--phase <phase>', '要进入的阶段（tasks | design | build | verify | ship）')
    .option('--kind <kind>', 'default: coding')
    .option('--worktree-path <path>', '交接里的 worktree_path；非空则以它为仓库根')
    .option(...PLATFORM_OPTION)
    .action(
      async (
        repoRoot: string,
        options: { taskId: string; phase: string; kind?: string; worktreePath?: string },
      ) => {
        await phaseEntryCheckCommand(repoRoot, options);
      },
    );

  program
    .command('feature-branch-check')
    .description(
      'ship Step 3 只读核对：核对目录的当前分支是否等于 state.yaml 的 worktree.branch；顺带给分支模式（JSON）',
    )
    .argument('<repo_root>', '主仓根（worktree 模式另传 --worktree-path）')
    .requiredOption('--task-id <id>', '任务 id')
    .option('--worktree-path <path>', '交接里的 worktree_path；非空则核对它而非主仓')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { taskId: string; worktreePath?: string }) => {
      await featureBranchCheckCommand(repoRoot, options);
    });

  program
    .command('constitution-validity')
    .description('Check constitution.md validity')
    .argument('[path]', 'project root', process.cwd())
    .option(...PLATFORM_OPTION)
    .action(async (projectPath: string) => {
      await constitutionValidityCommand(projectPath);
    });

  program
    .command('worktree-create')
    .description('Create an isolated git worktree checking out the given branch')
    .argument('<task_id>', 'task id')
    .argument('<main_repo_root>', 'main repo root')
    .option(
      '--branch <branch>',
      'local branch to check out in the worktree (default: git-flow feature branch <prefix><task_id>)',
    )
    .option(...PLATFORM_OPTION)
    .action(async (taskId: string, mainRepoRoot: string, options: { branch?: string }) => {
      await worktreeCreateCommand(taskId, mainRepoRoot, options);
    });

  program
    .command('worktree-remove')
    .description(
      'Remove a committed worktree (blocks on dirty tree to prevent code loss; idempotent)',
    )
    .argument('<worktree_path>', 'worktree absolute or relative path')
    .option(...PLATFORM_OPTION)
    .action(async (worktreePath: string) => {
      await worktreeRemoveCommand(worktreePath);
    });

  program
    .command('feature-branch-create')
    .description('Create the git-flow feature branch <prefix><task_id> from develop')
    .argument('<task_id>', 'task id (final directory name)')
    .argument('<repo_root>', 'repository root')
    .option(
      '--checkout',
      'also switch the main checkout to the new branch (working-directory mode)',
    )
    .option(...PLATFORM_OPTION)
    .action(async (taskId: string, repoRoot: string, options: { checkout?: boolean }) => {
      await featureBranchCreateCommand(taskId, repoRoot, options);
    });

  program
    .command('hotfix-branch-create')
    .description(
      'Create hotfix/<version> from main/master and check it out (classic git-flow: branch named by version)',
    )
    .argument('<version>', 'hotfix version (e.g. 1.3.1)')
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (version: string, repoRoot: string) => {
      await hotfixBranchCreateCommand(version, repoRoot);
    });

  program
    .command('hotfix-finish')
    .description(
      'Classic git-flow hotfix finish: merge into main, tag on main, back-merge develop and release/* (when present), delete the hotfix branch; local only, no push',
    )
    .argument('<version>', 'hotfix version (e.g. 1.3.1)')
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (version: string, repoRoot: string) => {
      await hotfixFinishCommand(version, repoRoot);
    });

  program
    .command('hotfix-version-suggest')
    .description(
      'Read-only: suggest the next hotfix version (latest version tag on main, last segment +1)',
    )
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string) => {
      await hotfixVersionSuggestCommand(repoRoot);
    });

  program
    .command('git-branch-merge')
    .description('Merge a local branch into main/master with --no-ff')
    .argument('<source_branch>', 'branch to merge into main')
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (sourceBranch: string, repoRoot: string) => {
      await gitBranchMergeCommand(sourceBranch, repoRoot);
    });

  program
    .command('git-branch-list')
    .description('List local branches (optionally filtered by prefix) as JSON')
    .argument('<repo_root>', 'repository root')
    .option('--prefix <prefix>', 'only list branches starting with this prefix')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { prefix?: string }) => {
      await gitBranchListCommand(repoRoot, options);
    });

  program
    .command('git-branch-checkout')
    .description('Switch to an existing local branch (blocks on dirty worktree)')
    .argument('<branch>', 'existing local branch to switch to')
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (branch: string, repoRoot: string) => {
      await gitBranchCheckoutCommand(branch, repoRoot);
    });

  program
    .command('git-workspace-status')
    .description('Snapshot repo workspace status (git-flow init, current branch, dirty) as JSON')
    .argument('<repo_root>', 'repository root')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string) => {
      await gitWorkspaceStatusCommand(repoRoot);
    });

  program
    .command('git-stash-push')
    .description('Stash working tree changes including untracked files (no-op when clean)')
    .argument('<repo_root>', 'repository root')
    .option('-m, --message <msg>', 'stash message for later identification')
    .option(...PLATFORM_OPTION)
    .action(async (repoRoot: string, options: { message?: string }) => {
      await gitStashPushCommand(repoRoot, options);
    });

  program
    .command('git-commit')
    .description('Commit all changes on the current branch (no-op when clean; local only, no push)')
    .argument('<subject>', 'commit subject (first line)')
    .argument('<repo_root>', 'repository root')
    .option('--body <body>', 'commit body (second -m paragraph)')
    .option(...PLATFORM_OPTION)
    .action(async (subject: string, repoRoot: string, options: { body?: string }) => {
      await gitCommitCommand(subject, repoRoot, options);
    });

  program
    .command('harness-sync')
    .description('Sync worktree .polaris artifacts back to origin')
    .argument('<worktree_path>')
    .argument('<origin_repo>')
    .argument('<change_id>')
    .argument('[conflict_mode]', '--overwrite|--suffix|--skip')
    .option(...PLATFORM_OPTION)
    .action(async (wt: string, origin: string, changeId: string, mode?: string) => {
      await harnessSyncCommand(wt, origin, changeId, mode);
    });

  program
    .command('ship-cleanup')
    .description('Delete workflow active entry and .polaris/<segment>/<id> leftovers')
    .argument('<change_id>')
    .argument('<origin_repo>')
    .option('--kind <kind>', 'coding|requirement|testcase|prototype|debug (default: coding)')
    .option('--dry-run', 'only print what would be deleted; change nothing')
    .option(...PLATFORM_OPTION)
    .action(async (changeId: string, originRepo: string, options) => {
      await shipCleanupCommand(changeId, originRepo, {
        kind: options.kind,
        dryRun: options.dryRun,
      });
    });

  program
    .command('intention-validate')
    .description('Validate intention.md required sections (plan gate)')
    .argument('<file>', 'path to intention.md')
    .option(...PLATFORM_OPTION)
    .action(async (file: string) => {
      await intentionValidateCommand(file);
    });
}
