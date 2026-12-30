/**
 * Worktree 相关 hook 核心：为任务创建隔离 worktree、清理已收尾的 worktree。
 * 由 `polaris worktree-create` / `worktree-remove` 调用。
 * git 域归属：与分支模型（git-branch-model）/ hotfix / workspace 同置 `integrations/git/`。
 */
import { mkdir, rename } from 'fs/promises';
import { cpSync } from 'fs';
import path from 'path';

import {
  getTaskDir,
  getTaskSnapshotDir,
  getTaskStatePath,
  getTasksDir,
  getWorktreePath,
} from '../../config/polaris-paths.js';
import { ensureWorktreeContainer } from '../../runtime/worktree-container.js';
import { indexWorktreeCodegraph } from '../codegraph.js';
import { fileExists } from '../../../utils/file-system.js';
import { runGit } from '../../../utils/git-run.js';
import { GitFlow, TASK_ID_PATTERN } from './git-flow.js';
import { isWorkingTreeDirtyAt } from './git-branch-model.js';
import { runTaskStateEntry } from '../../runtime/tasks/task-state-entry.js';

export type CreateResult = {
  exitCode: number;
  payload?: {
    target_path: string;
    target_branch: string;
    snapshot_path: string;
    /** worktree 内 CodeGraph 索引步骤结果（created / skipped / failed） */
    codegraph_index: 'created' | 'skipped' | 'failed';
  };
  message?: string;
  /** stderr 附加行：CodeGraph 索引步骤未建成时的人工处理提示 */
  lines?: string[];
};

export type RemoveWorktreeResult = {
  exitCode: number;
  payload?: {
    worktree_path: string;
    /** worktree 检出时所在的分支（分支保留，不随 worktree 删除） */
    branch: string;
    /** true = 已移除；false = 路径本就不存在（幂等，不动 git） */
    removed: boolean;
  };
  message?: string;
};

const git = runGit;

/**
 * 为任务创建隔离 worktree，检出**指定**的本地分支（分支须已存在）。
 *
 * 不预设分支名——由调用方决定检出哪个分支（git-flow 约定的 `<feature 前缀><task_id>`
 * 只是 CLI 层的缺省值，见 `register-runtime-commands`）。分支存在与否、是否是
 * git-flow 分支均不限定；git-flow 配置只用于错误提示里「切回 develop」的措辞。
 * 主仓任务目录（若已存在）拷进 worktree，主仓副本改名为 `<task_id>.snapshot` 作只读快照；
 * state.yaml 的 `git.worktree:` 块与隔离决策（`git.isolation=worktree` / `work_dir` /
 * `runtime.plan.worktree_decision=created`）在同一次调用内写入。
 */
export async function create(
  taskId: string,
  mainRepoRoot: string,
  branch: string,
): Promise<CreateResult> {
  if (!taskId || !mainRepoRoot || !branch?.trim()) {
    return {
      exitCode: 1,
      message: '用法: worktree-create <task_id> <main_repo_root> --branch <branch>',
    };
  }

  // task_id 会拼进容器下的目录名，非法字符会拼出越界路径
  if (!TASK_ID_PATTERN.test(taskId)) {
    return {
      exitCode: 1,
      message: `task_id 格式不合规：${taskId} (期望 ^[a-z][a-z0-9-]*$)`,
    };
  }

  const root = path.resolve(mainRepoRoot);
  const flow = GitFlow.for(root).readConfig();
  const targetPath = getWorktreePath(root, taskId);
  const targetBranch = branch.trim();
  const changesSrc = getTaskDir(root, taskId);
  const snapshotPath = getTaskSnapshotDir(root, taskId);

  if (!GitFlow.for(root).localBranchExists(targetBranch)) {
    return {
      exitCode: 1,
      message: `分支 ${targetBranch} 不存在，请先创建该分支`,
    };
  }
  // 同一分支不能同时在两处检出：主目录还停在目标分支上时先切走
  if (GitFlow.for(root).currentBranch() === targetBranch) {
    return {
      exitCode: 1,
      message: flow
        ? `主目录当前检出着 ${targetBranch}，请先切回 ${flow.develop} 再创建 worktree`
        : `主目录当前检出着 ${targetBranch}，请先切到其它分支再创建 worktree`,
    };
  }
  if (await fileExists(targetPath)) {
    return {
      exitCode: 1,
      message: `worktree 路径 ${targetPath} 已存在，请先 git worktree remove`,
    };
  }
  if (await fileExists(snapshotPath)) {
    return {
      exitCode: 1,
      message: `任务快照目录 ${snapshotPath} 已存在，请人工确认后删除`,
    };
  }

  const container = await ensureWorktreeContainer(root);
  if (container.status === 'failed') {
    return {
      exitCode: 1,
      message: `worktree 容器 ${container.path} 不可用：${container.error ?? '未知原因'}`,
    };
  }
  try {
    git(root, ['worktree', 'add', targetPath, targetBranch], { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `git worktree add 失败: ${detail}` };
  }

  if (await fileExists(changesSrc)) {
    await mkdir(getTasksDir(targetPath), { recursive: true });
    try {
      cpSync(changesSrc, getTaskDir(targetPath, taskId), {
        recursive: true,
      });
    } catch {
      try {
        git(root, ['worktree', 'remove', '--force', targetPath], { stdio: 'ignore' });
      } catch {
        // ignore
      }
      return { exitCode: 1, message: `拷贝 tasks/${taskId} 到 worktree 失败` };
    }
    await rename(changesSrc, snapshotPath);
  }

  const stateFile = getTaskStatePath(targetPath, taskId);
  if (await fileExists(stateFile)) {
    // 走 `task-state-entry` 的 RMW 入口：持 `task-state-<id>.lock`、写后校验、重复键不会产生。
    // 此前这里是 `appendFile` 追加 `worktree:` 块 —— 全仓唯一绕过该入口的 state 写入，
    // 重复调用会留下重复键让 `yaml` 解析直接抛错。
    const written = await runTaskStateEntry({
      op: 'set',
      repoRoot: targetPath,
      taskId,
      statePath: stateFile,
      skill: 'worktree-create',
      sets: [
        'git.worktree.created_by_polaris_flow=true',
        `git.worktree.path=${JSON.stringify(targetPath)}`,
        `git.branch=${JSON.stringify(targetBranch)}`,
        `git.worktree.origin_repo=${JSON.stringify(root)}`,
        'git.worktree.created_at=@now',
        'git.worktree.status=active',
        // 隔离决策随建树一次落全（此前 git.isolation / worktree_decision 靠 specify 5.5
        // 的工作目录分支手工补写，写错 --repo-root 或漏跑时 worktree 内 state.yaml 拿不到隔离结论）。
        // debug 通道在建树时任务 state 尚不存在，本块整体跳过，行为不变。
        'git.isolation=worktree',
        // 工作目录（供技能使用）：worktree 模式下即 worktree 根
        `work_dir=${JSON.stringify(targetPath)}`,
        'runtime.plan.worktree_decision=created',
      ],
    });
    if (written.exitCode !== 0) {
      // worktree 已建成、任务目录已搬走，此时 state 写不进去不能静默：交人工处理
      return {
        exitCode: 1,
        message: `worktree 已创建（${targetPath}），但写入 state.yaml 的 worktree 块失败：${written.message ?? `exit ${written.exitCode}`}。请人工检查后补写，勿重跑本命令（会撞「路径已存在」）`,
      };
    }
  }

  // worktree 是独立工作树，主仓 .codegraph 索引盖不住这里的路径：建树后在本树内重建索引。
  // --local-only 使整个 .codegraph/（含存根自身）被本 worktree 的 git 忽略，提交与合并
  // 不会把索引带回主仓。失败 / 跳过不阻断建树结果，状态随 payload 透出。
  const codegraphIndex = indexWorktreeCodegraph(targetPath, root);
  const lines: string[] = [];
  if (codegraphIndex.status !== 'created' && codegraphIndex.detail) {
    lines.push(`CodeGraph worktree 索引未建成（不影响 worktree 使用）：${codegraphIndex.detail}`);
    lines.push(`手动补建：cd ${targetPath} && codegraph init --local-only -y`);
  }

  return {
    exitCode: 0,
    payload: {
      target_path: targetPath,
      target_branch: targetBranch,
      snapshot_path: snapshotPath,
      codegraph_index: codegraphIndex.status,
    },
    // lines 语义是「有事要说」：空时省略，不让 stderr 混进无信息的空行
    ...(lines.length > 0 ? { lines } : {}),
  };
}

/**
 * 清理已收尾的 worktree：从主仓 `git worktree remove`。
 * 提交已前移到 `patch` 修复收尾，本函数**不提交**——脏区（含未跟踪文件）阻断防丢代码，
 * 须回 patch 补确认与提交后再清理；分支保留不删；路径不存在则幂等跳过（removed=false）。
 */
export async function removeWorktree(worktreePath: string): Promise<RemoveWorktreeResult> {
  if (!worktreePath?.trim()) {
    return {
      exitCode: 1,
      message: '用法: worktree-remove <worktree_path>',
    };
  }

  const wt = path.resolve(worktreePath);
  if (!(await fileExists(wt))) {
    return { exitCode: 0, payload: { worktree_path: wt, branch: '', removed: false } };
  }

  let mainRepo: string;
  let branch: string;
  try {
    const commonDirRaw = git(wt, ['rev-parse', '--git-common-dir']).trim();
    const commonDir = path.isAbsolute(commonDirRaw) ? commonDirRaw : path.resolve(wt, commonDirRaw);
    mainRepo = path.dirname(commonDir);
    branch = git(wt, ['branch', '--show-current']).trim();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `无法解析主仓或当前分支: ${detail}` };
  }

  let dirty: boolean;
  try {
    dirty = isWorkingTreeDirtyAt(wt);
  } catch {
    return { exitCode: 1, message: 'git status 异常' };
  }
  if (dirty) {
    return {
      exitCode: 1,
      message:
        'worktree 存在未提交的变动——提交已前移到 patch 修复收尾，请回 patch 1.6 补确认与提交后再清理（防丢代码）',
    };
  }

  try {
    git(mainRepo, ['worktree', 'remove', wt], { stdio: 'pipe' });
  } catch {
    try {
      git(mainRepo, ['worktree', 'remove', '--force', wt], { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        exitCode: 1,
        message: `git worktree remove 失败: ${detail}`,
        payload: {
          worktree_path: wt,
          branch,
          removed: false,
        },
      };
    }
  }

  return {
    exitCode: 0,
    payload: {
      worktree_path: wt,
      branch,
      removed: true,
    },
  };
}
