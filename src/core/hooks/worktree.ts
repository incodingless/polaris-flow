/**
 * Worktree 相关 hook 核心：为任务创建隔离 worktree、worktree 内提交并移除。
 * 由 `polaris worktree-create` / `worktree-commit-remove` 调用。
 */
import { execFileSync, type StdioOptions } from 'child_process';
import { mkdir, rename } from 'fs/promises';
import { cpSync } from 'fs';
import path from 'path';

import {
  getTaskDir,
  getTaskSnapshotDir,
  getTaskStatePath,
  getTasksDir,
  getWorktreePath,
} from '../assets/polaris-paths.js';
import { ensureWorktreeContainer } from '../install/layout.js';
import { fileExists } from '../../utils/file-system.js';
import { readGitFlowConfig } from './git-branch.js';
import { runTaskStateEntry } from './task-state-entry.js';

export type CreateResult = {
  exitCode: number;
  payload?: { target_path: string; target_branch: string; snapshot_path: string };
  message?: string;
};

export type CommitRemoveResult = {
  exitCode: number;
  payload?: {
    worktree_path: string;
    branch: string;
    committed: boolean;
    removed: boolean;
  };
  message?: string;
};

type GitOpts = {
  encoding?: BufferEncoding;
  stdio?: StdioOptions;
};

/**
 * 在指定目录执行 git；失败抛错由调用方处理。
 */
function git(cwd: string, args: string[], opts: GitOpts = {}): string {
  const result = execFileSync('git', args, {
    cwd,
    encoding: opts.encoding ?? 'utf-8',
    stdio: opts.stdio ?? 'pipe',
  });
  return typeof result === 'string' ? result : '';
}

/**
 * 本地分支是否存在。
 */
function localBranchExists(cwd: string, branch: string): boolean {
  try {
    git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * 当前检出的分支名；detached HEAD 时为空串。
 */
function currentBranch(cwd: string): string {
  try {
    return git(cwd, ['branch', '--show-current']).trim();
  } catch {
    return '';
  }
}

/**
 * 为任务创建隔离 worktree，检出**已存在**的 git-flow 功能分支。
 *
 * 分支由 `feature-branch-create` 事先建好（起点 develop），本函数不建分支：
 * `git worktree add <项目>/.worktree/<task_id> <feature 前缀><task_id>`。
 * 主仓任务目录拷进 worktree，主仓副本改名为 `<task_id>.snapshot` 作只读快照；
 * state.yaml 的 `worktree:` 块在同一次调用内写入。
 */
export async function create(taskId: string, mainRepoRoot: string): Promise<CreateResult> {
  if (!taskId || !mainRepoRoot) {
    return { exitCode: 1, message: '用法: worktree-create <task_id> <main_repo_root>' };
  }

  // task_id 会拼进容器下的目录名，非法字符会拼出越界路径
  if (!/^[a-z][a-z0-9-]*$/.test(taskId)) {
    return {
      exitCode: 1,
      message: `task_id 格式不合规：${taskId} (期望 ^[a-z][a-z0-9-]*$)`,
    };
  }

  const root = path.resolve(mainRepoRoot);
  const flow = readGitFlowConfig(root);
  if (!flow) {
    return {
      exitCode: 1,
      message: '项目未做 git flow 初始化，请先执行 git flow init',
    };
  }

  // 容器在项目内 `.worktree/`（部分 AI 平台禁止访问项目目录以外的路径），
  // 建容器时一并登记进 .git/info/exclude，不往 .gitignore 写、不产生提交
  const targetPath = getWorktreePath(root, taskId);
  const targetBranch = `${flow.featurePrefix}${taskId}`;
  const changesSrc = getTaskDir(root, taskId);
  const snapshotPath = getTaskSnapshotDir(root, taskId);

  if (!localBranchExists(root, targetBranch)) {
    return {
      exitCode: 1,
      message: `分支 ${targetBranch} 不存在，请先执行 feature-branch-create`,
    };
  }
  // 同一分支不能同时在两处检出：主目录还停在目标分支上时先切回 develop
  if (currentBranch(root) === targetBranch) {
    return {
      exitCode: 1,
      message: `主目录当前检出着 ${targetBranch}，请先切回 ${flow.develop} 再创建 worktree`,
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
    // 此前这里是 `appendFile` 追加顶层 `worktree:` 块 —— 全仓唯一绕过该入口的 state 写入，
    // 重复调用会留下重复键让 `yaml` 解析直接抛错。
    const written = await runTaskStateEntry({
      op: 'set',
      repoRoot: targetPath,
      taskId,
      statePath: stateFile,
      skill: 'worktree-create',
      sets: [
        'worktree.created_by_polaris_flow=true',
        `worktree.path=${JSON.stringify(targetPath)}`,
        `worktree.branch=${JSON.stringify(targetBranch)}`,
        `worktree.origin_repo=${JSON.stringify(root)}`,
        'worktree.created_at=@now',
        'worktree.status=active',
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

  return {
    exitCode: 0,
    payload: {
      target_path: targetPath,
      target_branch: targetBranch,
      snapshot_path: snapshotPath,
    },
  };
}

/**
 * 在 worktree 内 `git add -A` + `commit`（已干净则跳过提交），再从主仓 `worktree remove`。
 * 不 push、不删分支。
 */
export async function commitAndRemove(
  worktreePath: string,
  commitMessage: string,
): Promise<CommitRemoveResult> {
  if (!worktreePath || !commitMessage?.trim()) {
    return {
      exitCode: 1,
      message: '用法: worktree-commit-remove <worktree_path> --message <msg>',
    };
  }

  const wt = path.resolve(worktreePath);
  if (!(await fileExists(wt))) {
    return { exitCode: 1, message: `worktree 路径不存在: ${wt}` };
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

  let committed = false;
  let dirty: string;
  try {
    dirty = git(wt, ['status', '--porcelain']).trim();
  } catch {
    return { exitCode: 1, message: 'git status 异常' };
  }

  if (dirty) {
    try {
      git(wt, ['add', '-A'], { stdio: 'pipe' });
      git(wt, ['commit', '-m', commitMessage.trim()], { stdio: 'pipe' });
      committed = true;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `worktree 内提交失败: ${detail}` };
    }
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
        message: `git worktree remove 失败（已提交=${committed}）: ${detail}`,
        payload: {
          worktree_path: wt,
          branch,
          committed,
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
      committed,
      removed: true,
    },
  };
}
