/**
 * 仓库初始化：目录是否已纳入 git 版本管理、`git init -b <主干>` 一步建仓。
 * 由 `init` 命令直接调用。git-flow 的检测与分支操作单点在 `git-flow.ts` 的
 * `GitFlow` 类，勿在本文件增补分支操作。
 */
import { execFileSync, type StdioOptions } from 'child_process';
import path from 'path';

/** init 时可选的主干分支名 */
export const MAIN_BRANCH_CHOICES = ['main', 'master'] as const;

export type MainBranch = (typeof MAIN_BRANCH_CHOICES)[number];

export type RepoInitResult = {
  exitCode: number;
  payload?: { main_branch: string };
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
 * 目录是否已纳入 git 版本管理：自身或任一祖先目录是仓库根即算。
 * 项目嵌在父仓库里时也算「已托管」——不替用户在子目录再建一个嵌套仓库。
 */
export function isGitRepository(cwd: string): boolean {
  try {
    git(cwd, ['rev-parse', '--show-toplevel'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * 在目录内执行 `git init -b <mainBranch>`：建仓库与定主干分支名一步完成。
 * 只对尚未托管的目录调用；不做首个提交。
 * @param cwd 项目目录
 * @param mainBranch 主干分支名（main / master）
 */
export function initRepo(cwd: string, mainBranch: MainBranch): RepoInitResult {
  try {
    git(cwd, ['init', '-b', mainBranch, path.resolve(cwd)], { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `git init 失败: ${detail}` };
  }
  return { exitCode: 0, payload: { main_branch: mainBranch } };
}
