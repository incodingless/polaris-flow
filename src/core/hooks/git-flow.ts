/**
 * GitFlow：git-flow 的检测与分支操作单点实现——读初始化配置、探测主干、
 * 建 git-flow 功能分支（起点 develop）、基于主干建 hotfix 分支、把指定分支
 * 合并回主干，以及本地分支列举、当前分支与工作区状态查询。
 * 由 `polaris feature-branch-create` / `hotfix-branch-create` / `git-branch-merge`
 * 的命令包装、`worktree-create`（worktree.ts）与 `task-entry`（git-flow 准入）调用。
 * Polaris 只读 git-flow 写进仓库配置的键（gitflow.*），不调用 git-flow 命令本身。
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

export type WorkspaceStatus = {
  /** 项目是否已执行 `git flow init` */
  gitflow_initialized: boolean;
  /** 功能分支前缀（`gitflow.prefix.feature`；未初始化为 null） */
  feature_prefix: string | null;
  /** 集成分支名（`gitflow.branch.develop`；未初始化为 null） */
  develop: string | null;
  /** 当前检出的分支名；detached HEAD 时空串 */
  current_branch: string;
  /** 工作区是否有未提交变更（含未跟踪）；git 异常（如非仓库）时为 false */
  dirty: boolean;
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
    mainBranch = GitFlow.for(root).resolveMainBranch();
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
    if (!GitFlow.for(root).isWorkingTreeDirty()) return null;
    const current = GitFlow.for(root).currentBranch();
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

export class GitFlow {
  private constructor(readonly root: string) {}

  /**
   * 以仓库根构造 GitFlow 实例；路径相对时按当前工作目录解析。
   */
  static for(repoRoot: string): GitFlow {
    return new GitFlow(path.resolve(repoRoot));
  }

  /**
   * 读 git-flow 初始化写入的分支模型。缺 master / develop 任一即视为未初始化，返回 null。
   * 这些键是各 git-flow 实现通用的，Polaris 只依赖它们，不依赖 git-flow 命令是否安装。
   */
  readConfig(): GitFlowConfig | null {
    const master = gitConfig(this.root, 'gitflow.branch.master');
    const develop = gitConfig(this.root, 'gitflow.branch.develop');
    if (!master || !develop) return null;
    return {
      master,
      develop,
      featurePrefix: gitConfig(this.root, 'gitflow.prefix.feature') ?? 'feature/',
    };
  }

  /**
   * 项目是否已执行 `git flow init`。
   */
  isInitialized(): boolean {
    return this.readConfig() !== null;
  }

  /**
   * 当前检出的分支名；detached HEAD 时为空串。
   */
  currentBranch(): string {
    try {
      return git(this.root, ['branch', '--show-current']).trim();
    } catch {
      return '';
    }
  }

  /**
   * 当前工作区是否有未提交变更（含未跟踪）。
   */
  isWorkingTreeDirty(): boolean {
    return git(this.root, ['status', '--porcelain']).trim().length > 0;
  }

  /**
   * 本地是否已存在指定分支。
   */
  localBranchExists(branch: string): boolean {
    try {
      git(this.root, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
        stdio: 'ignore',
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 列出本地分支名，可按前缀过滤（如 `feature/`）；供交互式选择目标分支使用。
   */
  listLocalBranches(prefix = ''): string[] {
    return git(this.root, ['branch', '--format=%(refname:short)'])
      .split('\n')
      .map((line) => line.trim())
      .filter((name) => name.length > 0 && name.startsWith(prefix));
  }

  /**
   * 探测主干分支名：优先 origin/HEAD，否则本地 main / master。
   */
  resolveMainBranch(): string | null {
    try {
      const ref = git(this.root, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim();
      const name = ref.replace(/^refs\/remotes\/origin\//, '');
      if (name) return name;
    } catch {
      // 无 origin/HEAD
    }
    for (const candidate of ['main', 'master'] as const) {
      if (this.localBranchExists(candidate)) return candidate;
    }
    return null;
  }

  /**
   * git-flow 约定的功能分支名：`<feature 前缀><task_id>`。
   * 未初始化时前缀回落 `feature/`（仅作命名约定，不代表已初始化）。
   */
  featureBranchName(taskId: string): string {
    return `${this.readConfig()?.featurePrefix ?? 'feature/'}${taskId}`;
  }

  /**
   * 为任务建 git-flow 功能分支 `<feature 前缀><task_id>`，起点 develop。
   *
   * 分支已存在、未 git-flow 初始化、找不到 develop 时都失败并带原因，不替用户改用其它起点。
   * @param taskId 任务 id（`specify` finalize 敲定的正式目录名）
   * @param checkout true = 在主目录切到该分支（工作目录模式）；false = 只建分支不切换（worktree 模式）
   */
  createFeatureBranch(taskId: string, checkout: boolean): FeatureBranchCreateResult {
    if (!taskId) {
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

    const flow = this.readConfig();
    if (!flow) {
      return {
        exitCode: 1,
        message:
          '项目未做 git flow 初始化（缺 gitflow.branch.master / gitflow.branch.develop），请先执行 git flow init',
      };
    }

    const featureBranch = `${flow.featurePrefix}${taskId}`;
    if (refExists(this.root, `refs/heads/${featureBranch}`)) {
      return { exitCode: 1, message: `分支 ${featureBranch} 已存在` };
    }

    // 起点只认 develop：本地有就用本地，否则用远端跟踪分支
    const baseBranch = refExists(this.root, `refs/heads/${flow.develop}`)
      ? flow.develop
      : refExists(this.root, `refs/remotes/origin/${flow.develop}`)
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
        this.root,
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
   * 基于主干创建 `hotfix/<issue_id>` 并 checkout；脏工作区或分支已存在则失败。
   */
  async createHotfixBranch(issueIdRaw: string): Promise<HotfixBranchCreateResult> {
    if (!issueIdRaw) {
      return {
        exitCode: 1,
        message: '用法: hotfix-branch-create <issue_id> <repo_root>',
      };
    }

    const issueId = sanitizeIssueId(issueIdRaw);
    if (!issueId) {
      return { exitCode: 1, message: `issue_id 无效：${issueIdRaw}` };
    }

    const resolved = await resolveRepoAndMain(this.root);
    if (!resolved.ok) return resolved.result;
    const { mainBranch } = resolved;

    const dirty = dirtyBlockResult(this.root, '创建修复分支');
    if (dirty) return dirty;

    const hotfixBranch = `hotfix/${issueId}`;
    if (this.localBranchExists(hotfixBranch)) {
      return { exitCode: 1, message: `分支 ${hotfixBranch} 已存在` };
    }

    try {
      git(this.root, ['checkout', '-b', hotfixBranch, mainBranch], { stdio: 'pipe' });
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
  async mergeBranchToMain(sourceBranchRaw: string): Promise<MergeBranchToMainResult> {
    if (!sourceBranchRaw?.trim()) {
      return {
        exitCode: 1,
        message: '用法: git-branch-merge <source_branch> <repo_root>',
      };
    }

    const sourceBranch = sourceBranchRaw.trim();

    const resolved = await resolveRepoAndMain(this.root);
    if (!resolved.ok) return resolved.result;
    const { mainBranch } = resolved;

    if (sourceBranch === mainBranch) {
      return { exitCode: 1, message: `源分支不能与主干相同（${mainBranch}）` };
    }

    if (!this.localBranchExists(sourceBranch)) {
      return { exitCode: 1, message: `分支 ${sourceBranch} 不存在` };
    }

    const dirty = dirtyBlockResult(this.root, '合并到主干');
    if (dirty) return dirty;

    try {
      git(this.root, ['checkout', mainBranch], { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `切换到主干 ${mainBranch} 失败: ${detail}` };
    }

    try {
      git(this.root, ['merge', '--no-ff', '--no-edit', sourceBranch], { stdio: 'pipe' });
    } catch (err) {
      try {
        git(this.root, ['merge', '--abort'], { stdio: 'ignore' });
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

  /**
   * 仓库状态快照：一次取齐「git-flow 是否初始化 / 功能分支前缀 / 集成分支 /
   * 当前分支 / 是否有未提交变更」。供技能流程的分支判断按 JSON 字段决策，
   * 替代在技能里解读裸 git 命令的退出码；git 异常（如非仓库）不抛错，脏区按 false 报。
   */
  snapshot(): WorkspaceStatus {
    const flow = this.readConfig();
    let dirty = false;
    try {
      dirty = this.isWorkingTreeDirty();
    } catch {
      // 非仓库或 git 异常：脏区无法判定，按 false 报（调用方的脚本脏检查仍会兜底）
    }
    return {
      gitflow_initialized: flow !== null,
      feature_prefix: flow?.featurePrefix ?? null,
      develop: flow?.develop ?? null,
      current_branch: this.currentBranch(),
      dirty,
    };
  }

  /**
   * 切换到**已存在**的本地分支（不建分支）；脏工作区则阻断——
   * 调用方（技能的「切换前检查」）应先让用户在提交 / stash 之间选择。
   */
  async switchTo(targetBranchRaw: string): Promise<CheckoutBranchResult> {
    if (!targetBranchRaw?.trim()) {
      return { exitCode: 1, message: '用法: git-branch-checkout <branch> <repo_root>' };
    }
    const targetBranch = targetBranchRaw.trim();

    const dirty = dirtyBlockResult(this.root, '切换分支');
    if (dirty) return dirty;

    if (!this.localBranchExists(targetBranch)) {
      return { exitCode: 1, message: `分支 ${targetBranch} 不存在` };
    }

    const fromBranch = this.currentBranch();
    if (fromBranch === targetBranch) {
      // 已在目标分支：视为成功（幂等），不重复 switch
      return { exitCode: 0, payload: { branch: targetBranch, from_branch: fromBranch } };
    }

    try {
      git(this.root, ['switch', targetBranch], { stdio: 'pipe' });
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
  async stashPush(message?: string): Promise<StashPushResult> {
    if (!this.isWorkingTreeDirty()) {
      return { exitCode: 0, payload: { stashed: false } };
    }
    try {
      const args = ['stash', 'push', '-u'];
      if (message?.trim()) args.push('-m', message.trim());
      git(this.root, args, { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `git stash 失败: ${detail}` };
    }
    return { exitCode: 0, payload: { stashed: true } };
  }
}
