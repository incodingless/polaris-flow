/**
 * 分支模型与仓库状态查询：读 git-flow 初始化写入的配置（gitflow.* 配置键）、解析主干与
 * 基线分支、为任务建功能分支（git-flow 模式起点 develop；未初始化走简单分支模式，基于主干）、
 * 把指定分支合并回主干，以及本地分支列举、当前分支与工作区状态查询。
 * git-flow 门面在 git-flow.ts；hotfix / workspace 分域在 git-hotfix.ts / git-workspace.ts。
 * Polaris 只读 git-flow 写进仓库配置的键（gitflow.*），不调用 git-flow 命令本身。
 */
import path from 'path';

import { runGit } from '../../../utils/git-run.js';
import { fileExists } from '../../../utils/file-system.js';

const git = runGit;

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
    /** 实际用作起点的引用：git-flow 模式为本地 `<develop>`（本地没有时 `origin/<develop>`）；简单模式为主干 */
    base_branch: string;
    /** 功能分支的起点分支名：git-flow 模式 = `gitflow.branch.develop`；简单模式 = 主干（如 main） */
    develop: string;
    /** 分支模式：`gitflow` = 已初始化 git-flow；`simple` = 未初始化，走简单分支模式 */
    flow_mode: 'gitflow' | 'simple';
    /** true = 主目录已切到该分支（工作目录模式）；false = 只建分支（worktree 模式） */
    checked_out: boolean;
  };
  message?: string;
};

export type MergeBranchToMainResult = {
  exitCode: number;
  payload?: { main_branch: string; source_branch: string };
  message?: string;
};

export type WorkspaceStatus = {
  /** 项目是否已执行 `git flow init` */
  gitflow_initialized: boolean;
  /** 功能分支前缀（`gitflow.prefix.feature`；未初始化为 null） */
  feature_prefix: string | null;
  /** 集成分支名（`gitflow.branch.develop`；未初始化为 null） */
  develop: string | null;
  /** 基线分支名（功能分支的起点）：git-flow 模式 = develop 配置值；简单模式 = 主干；探测不到为 null */
  base_branch: string | null;
  /** 当前检出的分支名；detached HEAD 时空串 */
  current_branch: string;
  /** 工作区是否有未提交变更（含未跟踪）；git 异常（如非仓库）时为 false */
  dirty: boolean;
};

/** 任务 id 的合法形态：小写字母开头，其后仅小写字母 / 数字 / 连字符（会拼进分支名与路径） */
export const TASK_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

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
export function gitConfigValue(cwd: string, key: string): string | null {
  try {
    return git(cwd, ['config', '--get', key]).trim() || null;
  } catch {
    return null;
  }
}

/**
 * 引用是否存在（本地分支 `refs/heads/x` 或远端 `refs/remotes/origin/x`）。
 */
export function refExists(cwd: string, ref: string): boolean {
  try {
    git(cwd, ['show-ref', '--verify', '--quiet', ref], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** `a` 是否为 `b` 的祖先（含相等）；git 异常按「否」处理。 */
export function isAncestorCommit(cwd: string, a: string, b: string): boolean {
  try {
    git(cwd, ['merge-base', '--is-ancestor', a, b], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** tag 指向的提交 SHA；tag 不存在返回 null。 */
export function tagCommitOf(cwd: string, tag: string): string | null {
  try {
    return git(cwd, ['rev-parse', `${tag}^{commit}`]).trim();
  } catch {
    return null;
  }
}

/** 指定分支头提交的 SHA。 */
export function commitOfRef(cwd: string, branch: string): string {
  return git(cwd, ['rev-parse', '--verify', branch]).trim();
}

/**
 * 解析仓库根并探测主干；失败时返回带 exitCode 的结果。
 */
export async function resolveRepoAndMain(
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
export function dirtyBlockResult(
  root: string,
  actionHint: string,
): { exitCode: number; message: string } | null {
  try {
    if (!isWorkingTreeDirtyAt(root)) return null;
    const current = currentBranchOf(root);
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
 * 读 git-flow 初始化写入的分支模型。缺 master / develop 任一即视为未初始化，返回 null。
 * 这些键是各 git-flow 实现通用的，Polaris 只依赖它们，不依赖 git-flow 命令是否安装。
 */
export function readGitFlowConfig(root: string): GitFlowConfig | null {
  const master = gitConfigValue(root, 'gitflow.branch.master');
  const develop = gitConfigValue(root, 'gitflow.branch.develop');
  if (!master || !develop) return null;
  return {
    master,
    develop,
    featurePrefix: gitConfigValue(root, 'gitflow.prefix.feature') ?? 'feature/',
  };
}

/**
 * 项目是否已执行 `git flow init`。
 */
export function isFlowInitialized(root: string): boolean {
  return readGitFlowConfig(root) !== null;
}

/**
 * 当前检出的分支名；detached HEAD 时为空串。
 */
export function currentBranchOf(root: string): string {
  try {
    return git(root, ['branch', '--show-current']).trim();
  } catch {
    return '';
  }
}

/**
 * 当前工作区是否有未提交变更（含未跟踪）。
 */
export function isWorkingTreeDirtyAt(root: string): boolean {
  return git(root, ['status', '--porcelain']).trim().length > 0;
}

/**
 * 本地是否已存在指定分支。
 */
export function localBranchExistsAt(root: string, branch: string): boolean {
  try {
    git(root, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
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
export function listLocalBranches(root: string, prefix = ''): string[] {
  return git(root, ['branch', '--format=%(refname:short)'])
    .split('\n')
    .map((line) => line.trim())
    .filter((name) => name.length > 0 && name.startsWith(prefix));
}

/**
 * 列出已被**链接 worktree** 检出的本地分支名（`branch refs/heads/x` → `x`）。
 * 主仓自身是 `git worktree list` 的首个条目（git 固定顺序），其检出分支不计入
 * —— 主仓当前分支必须仍可作为「在当前分支开发」的候选。git 异常返回空数组。
 */
export function listLinkedWorktreeBranches(root: string): string[] {
  let text: string;
  try {
    text = git(root, ['worktree', 'list', '--porcelain']);
  } catch {
    return [];
  }
  const branches: string[] = [];
  let blockIndex = 0;
  for (const line of text.split('\n')) {
    if (line.startsWith('worktree ')) {
      blockIndex += 1;
      continue;
    }
    if (blockIndex > 1 && line.startsWith('branch refs/heads/')) {
      const name = line.slice('branch refs/heads/'.length).trim();
      if (name.length > 0) branches.push(name);
    }
  }
  return branches;
}

/**
 * 探测主干分支名：优先 origin/HEAD，否则本地 main / master。
 */
export function resolveMainBranch(root: string): string | null {
  try {
    const ref = git(root, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim();
    const name = ref.replace(/^refs\/remotes\/origin\//, '');
    if (name) return name;
  } catch {
    // 无 origin/HEAD
  }
  for (const candidate of ['main', 'master'] as const) {
    if (localBranchExistsAt(root, candidate)) return candidate;
  }
  return null;
}

/**
 * 解析基线分支（功能分支的起点）—— 两种分支模式的单点解析：
 * - git-flow 模式（master + develop 配置键齐全）→ `gitflow.branch.develop` 配置值；
 * - 简单分支模式（未初始化 git-flow）→ 主干（`resolveMainBranch`：origin/HEAD → 本地 main → master）。
 * 模式判定只认 `gitflow.*` 配置键：未初始化时仓库里即使存在名为 develop 的分支也不作基线。
 * 主干也探测不到（非仓库 / 空仓库）→ null，由调用方阻断。
 */
export function resolveBaseBranch(root: string): string | null {
  return readGitFlowConfig(root)?.develop ?? resolveMainBranch(root);
}

/**
 * git-flow 约定的功能分支名：`<feature 前缀><task_id>`。
 * 未初始化时前缀回落 `feature/`（仅作命名约定，不代表已初始化）。
 */
export function featureBranchName(root: string, taskId: string): string {
  return `${readGitFlowConfig(root)?.featurePrefix ?? 'feature/'}${taskId}`;
}

/**
 * checkout 目标分支 → `merge --no-ff --no-edit` 合并源分支；冲突时 abort 并返回失败消息
 * （null = 成功）。源分支已是目标分支的祖先（合并结果已存在，中断续跑场景）⇒ 跳过 merge；
 * checkout 仍无条件执行——后续步骤（如在主干上打 tag）依赖停在目标分支上。
 * failMessage 按 phase 生成对应文案：checkout 失败与 merge 失败（已 abort）措辞不同。
 */
export async function mergeNoFFWithAbort(
  root: string,
  checkoutTo: string,
  mergeSource: string,
  failMessage: (phase: 'checkout' | 'merge', detail: string) => string,
): Promise<string | null> {
  try {
    git(root, ['checkout', checkoutTo], { stdio: 'pipe' });
  } catch (err) {
    return failMessage('checkout', err instanceof Error ? err.message : String(err));
  }
  if (!isAncestorCommit(root, mergeSource, checkoutTo)) {
    try {
      git(root, ['merge', '--no-ff', '--no-edit', mergeSource], { stdio: 'pipe' });
    } catch (err) {
      try {
        git(root, ['merge', '--abort'], { stdio: 'ignore' });
      } catch {
        // 无进行中的 merge 时忽略
      }
      return failMessage('merge', err instanceof Error ? err.message : String(err));
    }
  }
  return null;
}

/**
 * 为任务建功能分支 `<feature 前缀><task_id>`：git-flow 模式起点 develop，
 * 简单分支模式（未初始化）起点为主干。前缀读 `gitflow.prefix.feature`，未初始化固定 `feature/`。
 *
 * 分支已存在、解析不到起点（git-flow 模式找不到 develop / 简单模式探测不到主干）时失败并带原因，
 * 不替用户改用其它起点。
 * @param taskId 任务 id（`specify` finalize 敲定的正式目录名）
 * @param checkout true = 在主目录切到该分支（工作目录模式）；false = 只建分支不切换（worktree 模式）
 */
export function createFeatureBranch(
  root: string,
  taskId: string,
  checkout: boolean,
): FeatureBranchCreateResult {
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

  const flow = readGitFlowConfig(root);
  const featureBranch = featureBranchName(root, taskId);
  if (refExists(root, `refs/heads/${featureBranch}`)) {
    return { exitCode: 1, message: `分支 ${featureBranch} 已存在` };
  }

  // 起点单点解析：git-flow 模式只认 develop（本地 → 远端跟踪分支），简单模式一律主干
  const baseBranch = flow
    ? refExists(root, `refs/heads/${flow.develop}`)
      ? flow.develop
      : refExists(root, `refs/remotes/origin/${flow.develop}`)
        ? `origin/${flow.develop}`
        : null
    : resolveMainBranch(root);
  if (!baseBranch) {
    return {
      exitCode: 1,
      message: flow
        ? `找不到 ${flow.develop} 分支（本地与 origin 均无），无法确定功能分支的起点`
        : '无法探测主干分支（需 origin/HEAD 或本地 main/master），无法确定功能分支的起点；请先 git init 并创建主干分支',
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
      develop: flow ? flow.develop : baseBranch,
      flow_mode: flow ? 'gitflow' : 'simple',
      checked_out: checkout,
    },
  };
}

/**
 * 将指定本地分支以 `merge --no-ff` 合并进主干并停留在主干。
 * 不删除源分支；冲突时 abort 并失败。
 */
export async function mergeBranchToMain(
  root: string,
  sourceBranchRaw: string,
): Promise<MergeBranchToMainResult> {
  if (!sourceBranchRaw?.trim()) {
    return {
      exitCode: 1,
      message: '用法: git-branch-merge <source_branch> <repo_root>',
    };
  }

  const sourceBranch = sourceBranchRaw.trim();

  const resolved = await resolveRepoAndMain(root);
  if (!resolved.ok) return resolved.result;
  const { mainBranch } = resolved;

  if (sourceBranch === mainBranch) {
    return { exitCode: 1, message: `源分支不能与主干相同（${mainBranch}）` };
  }

  if (!localBranchExistsAt(root, sourceBranch)) {
    return { exitCode: 1, message: `分支 ${sourceBranch} 不存在` };
  }

  const dirty = dirtyBlockResult(root, '合并到主干');
  if (dirty) return dirty;

  const fail = await mergeNoFFWithAbort(root, mainBranch, sourceBranch, (phase, detail) =>
    phase === 'checkout'
      ? `切换到主干 ${mainBranch} 失败: ${detail}`
      : `将 ${sourceBranch} 合并到 ${mainBranch} 失败（已尝试 abort）: ${detail}`,
  );
  if (fail) return { exitCode: 1, message: fail };

  return {
    exitCode: 0,
    payload: {
      main_branch: mainBranch,
      source_branch: sourceBranch,
    },
  };
}

/**
 * 仓库状态快照：一次取齐「git-flow 是否初始化 / 功能分支前缀 / 集成分支 / 基线分支 /
 * 当前分支 / 是否有未提交变更」。供技能流程的分支判断按 JSON 字段决策，
 * 替代在技能里解读裸 git 命令的退出码；git 异常（如非仓库）不抛错，脏区按 false 报。
 */
export function snapshot(root: string): WorkspaceStatus {
  const flow = readGitFlowConfig(root);
  let dirty = false;
  try {
    dirty = isWorkingTreeDirtyAt(root);
  } catch {
    // 非仓库或 git 异常：脏区无法判定，按 false 报（调用方的脚本脏检查仍会兜底）
  }
  return {
    gitflow_initialized: flow !== null,
    feature_prefix: flow?.featurePrefix ?? null,
    develop: flow?.develop ?? null,
    base_branch: resolveBaseBranch(root),
    current_branch: currentBranchOf(root),
    dirty,
  };
}
