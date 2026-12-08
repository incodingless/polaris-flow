/**
 * Git 分支操作：git-flow 的检测与功能分支创建、基于主干创建 hotfix 分支、
 * 将指定分支合并回主干、初始化仓库与主干分支名。
 * 由 `polaris feature-branch-create` / `hotfix-branch-create` / `git-branch-merge`
 * 及对应 scripts 薄包装调用；git-flow 检测由 `task-entry` 在新建任务时调用；
 * 仓库初始化由 `init` 命令直接调用。
 */
import { execFileSync, type StdioOptions } from 'child_process';
import path from 'path';

import { fileExists } from '../../utils/file-system.js';

export type HotfixBranchCreateResult = {
  exitCode: number;
  payload?: { main_branch: string; hotfix_branch: string };
  message?: string;
};

export type MergeBranchToMainResult = {
  exitCode: number;
  payload?: { main_branch: string; source_branch: string };
  message?: string;
};

/** init 时可选的主干分支名 */
export const MAIN_BRANCH_CHOICES = ['main', 'master'] as const;

export type MainBranch = (typeof MAIN_BRANCH_CHOICES)[number];

export type RepoInitResult = {
  exitCode: number;
  payload?: { main_branch: string };
  message?: string;
};

/** `git flow init` 写进仓库配置的分支模型；Polaris 只读这些值，不调用 git-flow 命令 */
export type GitFlowConfig = {
  /** 生产分支（`gitflow.branch.master`） */
  master: string;
  /** 集成分支（`gitflow.branch.develop`），功能分支的起点 */
  develop: string;
  /** 功能分支前缀（`gitflow.prefix.feature`） */
  featurePrefix: string;
};

export type FeatureBranchCreateResult = {
  exitCode: number;
  payload?: {
    feature_branch: string;
    /** 实际用作起点的引用：本地 `<develop>`，本地没有时为 `origin/<develop>` */
    base_branch: string;
    develop: string;
    /** true = 主目录已切到该分支（工作目录模式）；false = 只建分支（worktree 模式） */
    checked_out: boolean;
  };
  message?: string;
};

/** 任务 id 的合法形态：小写字母开头，其后仅小写字母 / 数字 / 连字符（会拼进分支名与路径） */
const TASK_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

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
 * 清洗 issue_id：去首尾空白，空格→`-`，去掉路径不安全字符。
 */
export function sanitizeIssueId(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
}

/**
 * 读仓库里的单个 git 配置值；未设置或目录不是仓库时返回 null。
 */
function gitConfig(cwd: string, key: string): string | null {
  try {
    return git(cwd, ['config', '--get', key]).trim() || null;
  } catch {
    return null;
  }
}

/**
 * 引用是否存在（本地分支 `refs/heads/x` 或远端 `refs/remotes/origin/x`）。
 */
function refExists(cwd: string, ref: string): boolean {
  try {
    git(cwd, ['show-ref', '--verify', '--quiet', ref], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * 读 git-flow 初始化写入的分支模型。缺 master / develop 任一即视为未初始化，返回 null。
 * 这些键是各 git-flow 实现通用的，Polaris 只依赖它们，不依赖 git-flow 命令是否安装。
 */
export function readGitFlowConfig(cwd: string): GitFlowConfig | null {
  const master = gitConfig(cwd, 'gitflow.branch.master');
  const develop = gitConfig(cwd, 'gitflow.branch.develop');
  if (!master || !develop) return null;
  return {
    master,
    develop,
    featurePrefix: gitConfig(cwd, 'gitflow.prefix.feature') ?? 'feature/',
  };
}

/**
 * 项目是否已执行 `git flow init`。
 */
export function isGitFlowInitialized(cwd: string): boolean {
  return readGitFlowConfig(cwd) !== null;
}

/**
 * 为任务建 git-flow 功能分支 `<feature 前缀><task_id>`，起点 develop。
 *
 * 分支已存在、未 git-flow 初始化、找不到 develop 时都失败并带原因，不替用户改用其它起点。
 * @param taskId 任务 id（`specify` finalize 敲定的正式目录名）
 * @param repoRoot 仓库根
 * @param checkout true = 在主目录切到该分支（工作目录模式）；false = 只建分支不切换（worktree 模式）
 */
export function createFeatureBranch(
  taskId: string,
  repoRoot: string,
  checkout: boolean,
): FeatureBranchCreateResult {
  if (!taskId || !repoRoot) {
    return {
      exitCode: 1,
      message: '用法: feature-branch-create <task_id> <repo_root> [--checkout]',
    };
  }
  if (!TASK_ID_PATTERN.test(taskId)) {
    return {
      exitCode: 1,
      message: `task_id 格式不合规：${taskId} (期望 ^[a-z][a-z0-9-]*$)`,
    };
  }

  const root = path.resolve(repoRoot);
  const flow = readGitFlowConfig(root);
  if (!flow) {
    return {
      exitCode: 1,
      message:
        '项目未做 git flow 初始化（缺 gitflow.branch.master / gitflow.branch.develop），请先执行 git flow init',
    };
  }

  const featureBranch = `${flow.featurePrefix}${taskId}`;
  if (refExists(root, `refs/heads/${featureBranch}`)) {
    return { exitCode: 1, message: `分支 ${featureBranch} 已存在` };
  }

  // 起点只认 develop：本地有就用本地，否则用远端跟踪分支
  const baseBranch = refExists(root, `refs/heads/${flow.develop}`)
    ? flow.develop
    : refExists(root, `refs/remotes/origin/${flow.develop}`)
      ? `origin/${flow.develop}`
      : null;
  if (!baseBranch) {
    return {
      exitCode: 1,
      message: `找不到 ${flow.develop} 分支（本地与 origin 均无），无法确定功能分支的起点`,
    };
  }

  try {
    git(
      root,
      checkout
        ? ['switch', '-c', featureBranch, baseBranch]
        : ['branch', featureBranch, baseBranch],
      { stdio: 'pipe' },
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `创建功能分支 ${featureBranch} 失败: ${detail}` };
  }

  return {
    exitCode: 0,
    payload: {
      feature_branch: featureBranch,
      base_branch: baseBranch,
      develop: flow.develop,
      checked_out: checkout,
    },
  };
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

/**
 * 探测主干分支名：优先 origin/HEAD，否则本地 main / master。
 */
export function resolveMainBranch(cwd: string): string | null {
  try {
    const ref = git(cwd, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim();
    const name = ref.replace(/^refs\/remotes\/origin\//, '');
    if (name) return name;
  } catch {
    // 无 origin/HEAD
  }
  for (const candidate of ['main', 'master'] as const) {
    try {
      git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${candidate}`], {
        stdio: 'ignore',
      });
      return candidate;
    } catch {
      // 本地无该分支
    }
  }
  return null;
}

/**
 * 当前工作区是否有未提交变更（含未跟踪）。
 */
export function isWorkingTreeDirty(cwd: string): boolean {
  const dirty = git(cwd, ['status', '--porcelain']).trim();
  return dirty.length > 0;
}

/**
 * 本地是否已存在指定分支。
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
 * 解析仓库根并探测主干；失败时返回带 exitCode 的结果。
 */
async function resolveRepoAndMain(
  repoRoot: string,
): Promise<
  | { ok: true; root: string; mainBranch: string }
  | { ok: false; result: { exitCode: number; message: string } }
> {
  const root = path.resolve(repoRoot);
  if (!(await fileExists(root))) {
    return { ok: false, result: { exitCode: 1, message: `仓库路径不存在: ${root}` } };
  }

  let mainBranch: string | null;
  try {
    mainBranch = resolveMainBranch(root);
  } catch {
    return { ok: false, result: { exitCode: 1, message: '无法探测主干分支（git 异常）' } };
  }
  if (!mainBranch) {
    return {
      ok: false,
      result: {
        exitCode: 1,
        message: '无法探测主干分支（需 origin/HEAD 或本地 main/master）',
      },
    };
  }
  return { ok: true, root, mainBranch };
}

/**
 * 脏工作区则返回失败结果；干净返回 null。
 */
function dirtyBlockResult(
  root: string,
  actionHint: string,
): { exitCode: number; message: string } | null {
  try {
    if (!isWorkingTreeDirty(root)) return null;
    let current = '';
    try {
      current = git(root, ['branch', '--show-current']).trim();
    } catch {
      // ignore
    }
    return {
      exitCode: 1,
      message: current
        ? `当前分支（${current}）存在未提交的变动，请先提交或放弃后再${actionHint}`
        : `工作区存在未提交的变动，请先提交或放弃后再${actionHint}`,
    };
  } catch {
    return { exitCode: 1, message: 'git status 异常' };
  }
}

/**
 * 基于主干创建 `hotfix/<issue_id>` 并 checkout；脏工作区或分支已存在则失败。
 */
export async function createHotfixBranch(
  issueIdRaw: string,
  repoRoot: string,
): Promise<HotfixBranchCreateResult> {
  if (!issueIdRaw || !repoRoot) {
    return {
      exitCode: 1,
      message: '用法: hotfix-branch-create <issue_id> <repo_root>',
    };
  }

  const issueId = sanitizeIssueId(issueIdRaw);
  if (!issueId) {
    return { exitCode: 1, message: `issue_id 无效：${issueIdRaw}` };
  }

  const resolved = await resolveRepoAndMain(repoRoot);
  if (!resolved.ok) return resolved.result;
  const { root, mainBranch } = resolved;

  const dirty = dirtyBlockResult(root, '创建修复分支');
  if (dirty) return dirty;

  const hotfixBranch = `hotfix/${issueId}`;
  if (localBranchExists(root, hotfixBranch)) {
    return { exitCode: 1, message: `分支 ${hotfixBranch} 已存在` };
  }

  try {
    git(root, ['checkout', '-b', hotfixBranch, mainBranch], { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      message: `基于 ${mainBranch} 创建并切换到 ${hotfixBranch} 失败: ${detail}`,
    };
  }

  return {
    exitCode: 0,
    payload: {
      main_branch: mainBranch,
      hotfix_branch: hotfixBranch,
    },
  };
}

/**
 * 将指定本地分支以 `merge --no-ff` 合并进主干并停留在主干。
 * 不删除源分支；冲突时 abort 并失败。
 */
export async function mergeBranchToMain(
  sourceBranchRaw: string,
  repoRoot: string,
): Promise<MergeBranchToMainResult> {
  if (!sourceBranchRaw || !repoRoot) {
    return {
      exitCode: 1,
      message: '用法: git-branch-merge <source_branch> <repo_root>',
    };
  }

  const sourceBranch = sourceBranchRaw.trim();
  if (!sourceBranch) {
    return { exitCode: 1, message: `source_branch 无效：${sourceBranchRaw}` };
  }

  const resolved = await resolveRepoAndMain(repoRoot);
  if (!resolved.ok) return resolved.result;
  const { root, mainBranch } = resolved;

  if (sourceBranch === mainBranch) {
    return { exitCode: 1, message: `源分支不能与主干相同（${mainBranch}）` };
  }

  if (!localBranchExists(root, sourceBranch)) {
    return { exitCode: 1, message: `分支 ${sourceBranch} 不存在` };
  }

  const dirty = dirtyBlockResult(root, '合并到主干');
  if (dirty) return dirty;

  try {
    git(root, ['checkout', mainBranch], { stdio: 'pipe' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `切换到主干 ${mainBranch} 失败: ${detail}` };
  }

  try {
    git(root, ['merge', '--no-ff', '--no-edit', sourceBranch], { stdio: 'pipe' });
  } catch (err) {
    try {
      git(root, ['merge', '--abort'], { stdio: 'ignore' });
    } catch {
      // 无进行中的 merge 时忽略
    }
    const detail = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      message: `将 ${sourceBranch} 合并到 ${mainBranch} 失败（已尝试 abort）: ${detail}`,
    };
  }

  return {
    exitCode: 0,
    payload: {
      main_branch: mainBranch,
      source_branch: sourceBranch,
    },
  };
}
