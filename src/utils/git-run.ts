/**
 * git 子进程执行与仓库拓扑解析（utils 层，无业务语义）。
 * 全仓 git 命令调用单点收编：`runGit`（失败抛错）与 `tryGit`（失败返回 null）；
 * 仓库根 / 主仓解析供 workflow 游标、worktree 门禁等消费。
 */
import { execFileSync, type StdioOptions } from 'child_process';

export type GitRunOptions = {
  encoding?: BufferEncoding;
  stdio?: StdioOptions;
};

/**
 * 在指定目录执行 git；失败抛错由调用方处理。
 */
export function runGit(cwd: string, args: string[], opts: GitRunOptions = {}): string {
  const result = execFileSync('git', args, {
    cwd,
    encoding: opts.encoding ?? 'utf-8',
    stdio: opts.stdio ?? 'pipe',
  });
  return typeof result === 'string' ? result : '';
}

/**
 * 执行 git 并返回 trim 后的 stdout；失败（非零退出 / 不在仓库内）返回 null。
 */
export function tryGit(args: string[], cwd: string, opts: GitRunOptions = {}): string | null {
  try {
    return runGit(cwd, args, opts).trim() || null;
  } catch {
    return null;
  }
}

/** 解析当前目录所属 git 仓库根路径；不在仓库内返回 null */
export function resolveGitRoot(cwd: string): string | null {
  return tryGit(['rev-parse', '--show-toplevel'], cwd);
}

/**
 * 解析主仓路径（worktree 场景下取第一个 worktree 或当前根）。
 */
export function resolveMainRepo(cwd: string): string | null {
  const gitRoot = resolveGitRoot(cwd);
  if (!gitRoot) {
    return null;
  }

  const worktreeList = tryGit(['worktree', 'list', '--porcelain'], gitRoot);
  if (!worktreeList) {
    return gitRoot;
  }

  const lines = worktreeList.split('\n');
  for (const line of lines) {
    if (line.startsWith('worktree ')) {
      return line.slice('worktree '.length).trim();
    }
  }

  return gitRoot;
}

/**
 * 当前目录位于链接 worktree 时返回主仓根路径；主仓本身或非 git 目录返回 null。
 *
 * `git worktree list` 的首行恒为主仓（git 的固定输出顺序），故 `resolveMainRepo`
 * 已能给出主仓路径；本函数只补一个判定：主仓 ≠ 当前 git 根 ⇒ 当前在链接 worktree 里。
 * 供 update 这类「资产只维护主仓一份」的命令做执行位置门禁。
 */
export function resolveLinkedWorktreeMainRepo(cwd: string): string | null {
  const gitRoot = resolveGitRoot(cwd);
  if (!gitRoot) {
    return null;
  }
  const mainRepo = resolveMainRepo(cwd);
  return mainRepo && mainRepo !== gitRoot ? mainRepo : null;
}
