/**
 * GitFlow：分支管理的检测与操作单点实现——读 git-flow 初始化配置、解析基线分支、
 * 为任务建功能分支（git-flow 模式起点 develop；未初始化走简单分支模式，基于主干）、
 * 基于主干建 hotfix 分支、把指定分支合并回主干，以及本地分支列举、
 * 当前分支与工作区状态查询。
 * 由 `polaris feature-branch-create` / `hotfix-branch-create` / `git-branch-merge`
 * 的命令包装与 `worktree-create`（worktree.ts）调用。
 * Polaris 只读 git-flow 写进仓库配置的键（gitflow.*），不调用 git-flow 命令本身。
 */
import { execFileSync, type StdioOptions } from 'child_process';
import path from 'path';

import { fileExists } from '../../../utils/file-system.js';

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

export type HotfixFinishResult = {
  exitCode: number;
  payload?: {
    main_branch: string;
    hotfix_branch: string;
    /** 主干上打的 annotated tag（如 v1.3.1，前缀读 gitflow.prefix.versiontag 缺省 v） */
    tag: string;
    /** true = 主干结果已回合 develop（仓库无 develop 时为 false） */
    develop_merged: boolean;
    /** 回合的 release 分支名（本地无 release/* 时为 null；多于 1 个时阻断不返回） */
    release_branch: string | null;
    /** true = hotfix 分支已按经典 git-flow finish 语义删除（-d 只删已合并分支） */
    branch_deleted: boolean;
  };
  message?: string;
};

export type HotfixVersionSuggestResult = {
  exitCode: number;
  payload?: {
    main_branch: string;
    /** tag 前缀（读 gitflow.prefix.versiontag 缺省 v） */
    prefix: string;
    /** 主干上已有的最新版本 tag；主干无版本 tag 时为 null */
    latest_tag: string | null;
    /** 建议版本号（最新 tag 末段 +1）；无版本 tag 时为 null（由用户自由输入） */
    suggested_version: string | null;
  };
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

export type CommitAllResult = {
  exitCode: number;
  payload?: {
    /** true = 已创建提交；false = 工作区本来就干净（幂等，不动 git） */
    committed: boolean;
    /** 新提交的 SHA（committed=true 时存在） */
    sha?: string;
    /** 提交所在分支 */
    branch?: string;
  };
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

/** 从版本号字符串提取纯数字段（"1.10.2" → [1,10,2]）；含非数字字符（如 rc 后缀）→ 空数组。 */
function parseVersionSegments(raw: string): number[] {
  const s = raw.trim();
  if (!/^\d+(\.\d+)*$/.test(s)) return [];
  return s.split('.').map((n) => Number.parseInt(n, 10));
}

/** 版本号数字段从高到低比较（数字段比较，非字典序：1.10 > 1.3）；等长不足段按 0 补。 */
function compareVersionSegmentsDesc(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const na = a[i] ?? 0;
    const nb = b[i] ?? 0;
    if (na !== nb) return nb - na;
  }
  return 0;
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
   * 解析基线分支（功能分支的起点）—— 两种分支模式的单点解析：
   * - git-flow 模式（master + develop 配置键齐全）→ `gitflow.branch.develop` 配置值；
   * - 简单分支模式（未初始化 git-flow）→ 主干（`resolveMainBranch`：origin/HEAD → 本地 main → master）。
   * 模式判定只认 `gitflow.*` 配置键：未初始化时仓库里即使存在名为 develop 的分支也不作基线。
   * 主干也探测不到（非仓库 / 空仓库）→ null，由调用方阻断。
   */
  resolveBaseBranch(): string | null {
    return this.readConfig()?.develop ?? this.resolveMainBranch();
  }

  /**
   * git-flow 约定的功能分支名：`<feature 前缀><task_id>`。
   * 未初始化时前缀回落 `feature/`（仅作命名约定，不代表已初始化）。
   */
  featureBranchName(taskId: string): string {
    return `${this.readConfig()?.featurePrefix ?? 'feature/'}${taskId}`;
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
    const featureBranch = this.featureBranchName(taskId);
    if (refExists(this.root, `refs/heads/${featureBranch}`)) {
      return { exitCode: 1, message: `分支 ${featureBranch} 已存在` };
    }

    // 起点单点解析：git-flow 模式只认 develop（本地 → 远端跟踪分支），简单模式一律主干
    const baseBranch = flow
      ? refExists(this.root, `refs/heads/${flow.develop}`)
        ? flow.develop
        : refExists(this.root, `refs/remotes/origin/${flow.develop}`)
          ? `origin/${flow.develop}`
          : null
      : this.resolveMainBranch();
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
        develop: flow ? flow.develop : baseBranch,
        flow_mode: flow ? 'gitflow' : 'simple',
        checked_out: checkout,
      },
    };
  }

  /**
   * 基于主干创建 `hotfix/<version>` 并 checkout（经典 git-flow：hotfix 分支以版本号命名，
   * closeout 打 tag 时从该名派生）；脏工作区或分支已存在则失败。
   */
  async createHotfixBranch(versionRaw: string): Promise<HotfixBranchCreateResult> {
    if (!versionRaw) {
      return {
        exitCode: 1,
        message: '用法: hotfix-branch-create <version> <repo_root>',
      };
    }

    const version = sanitizeIssueId(versionRaw);
    if (!version) {
      return { exitCode: 1, message: `版本号无效：${versionRaw}` };
    }

    const resolved = await resolveRepoAndMain(this.root);
    if (!resolved.ok) return resolved.result;
    const { mainBranch } = resolved;

    const dirty = dirtyBlockResult(this.root, '创建修复分支');
    if (dirty) return dirty;

    const hotfixBranch = `hotfix/${version}`;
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
   * 仓库状态快照：一次取齐「git-flow 是否初始化 / 功能分支前缀 / 集成分支 / 基线分支 /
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
      base_branch: this.resolveBaseBranch(),
      current_branch: this.currentBranch(),
      dirty,
    };
  }

  /**
   * 经典 git-flow 的 hotfix finish（全部本地操作，不 push、不动远端）：
   * ① `hotfix/<version>` 以 `--no-ff` 合入主干；② 主干上打 annotated tag（tag 名 = 版本
   * 前缀 + 版本号，前缀读 `gitflow.prefix.versiontag`，未配置缺省 `v`）；③ 主干回合
   * develop（仓库无 develop 时跳过）；④ 主干回合 `release/*`（**同一时间只允许 1 个
   * release 分支**：0 个跳过、1 个回合、多于 1 个属异常状态阻断）；⑤ 删除 hotfix 分支（经典 finish 语义，`git branch -d` 只删已合并分支）。
   * 每步先探测再执行，中断续跑幂等；任一步冲突即 abort 并停止，已完成步骤
   * （tag 已打 / 主干已合）如实保留、不回滚，由人解决冲突后续跑。
   */
  async hotfixFinish(versionRaw: string): Promise<HotfixFinishResult> {
    if (!versionRaw?.trim()) {
      return { exitCode: 1, message: '用法: hotfix-finish <version> <repo_root>' };
    }

    const version = sanitizeIssueId(versionRaw);
    if (!version) {
      return { exitCode: 1, message: `版本号无效：${versionRaw}` };
    }

    const resolved = await resolveRepoAndMain(this.root);
    if (!resolved.ok) return resolved.result;
    const { mainBranch } = resolved;

    const dirty = dirtyBlockResult(this.root, 'hotfix 收尾');
    if (dirty) return dirty;

    const hotfixBranch = `hotfix/${version}`;
    if (!this.localBranchExists(hotfixBranch)) {
      // 中断续跑幂等：分支已删（finish 早已完成）且 tag 指向主干历史 ⇒ 幂等返回成功
      const tagProbe = `${gitConfig(this.root, 'gitflow.prefix.versiontag') ?? 'v'}${version}`;
      const tagC = this.tagCommit(tagProbe);
      if (tagC !== null && this.isAncestor(tagC, mainBranch)) {
        return {
          exitCode: 0,
          payload: {
            main_branch: mainBranch,
            hotfix_branch: hotfixBranch,
            tag: tagProbe,
            develop_merged:
              this.localBranchExists('develop') && this.isAncestor(mainBranch, 'develop'),
            release_branch: null,
            branch_deleted: true,
          },
        };
      }
      return { exitCode: 1, message: `分支 ${hotfixBranch} 不存在，无法收尾` };
    }

    // ① 合入主干：主干已包含该分支的合并结果 ⇒ 跳过（续跑幂等）
    try {
      git(this.root, ['checkout', mainBranch], { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `切换到主干 ${mainBranch} 失败: ${detail}` };
    }
    if (!this.isAncestor(hotfixBranch, mainBranch)) {
      try {
        git(this.root, ['merge', '--no-ff', '--no-edit', hotfixBranch], { stdio: 'pipe' });
      } catch (err) {
        try {
          git(this.root, ['merge', '--abort'], { stdio: 'ignore' });
        } catch {
          // 无进行中的 merge 时忽略
        }
        const detail = err instanceof Error ? err.message : String(err);
        return {
          exitCode: 1,
          message: `将 ${hotfixBranch} 合并到 ${mainBranch} 失败（已尝试 abort）: ${detail}`,
        };
      }
    }

    // ② 主干上打 annotated tag：已存在且指向主干头 ⇒ 续跑跳过；指向别处 ⇒ 阻断（版本号错或已发过）
    const tag = `${gitConfig(this.root, 'gitflow.prefix.versiontag') ?? 'v'}${version}`;
    const existingTagCommit = this.tagCommit(tag);
    if (existingTagCommit === null) {
      try {
        git(this.root, ['tag', '-a', tag, '-m', `Hotfix ${version}`], { stdio: 'pipe' });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return { exitCode: 1, message: `在 ${mainBranch} 上创建 tag ${tag} 失败: ${detail}` };
      }
    } else if (existingTagCommit !== this.commitOf(mainBranch)) {
      return {
        exitCode: 1,
        message: `tag ${tag} 已存在且不指向 ${mainBranch} 当前提交，请人工确认版本号`,
      };
    }

    // ③ 主干回合 develop：无 develop ⇒ 跳过；冲突 abort（tag 已打、主干已合，人工解决后续跑）
    let developMerged = false;
    if (this.localBranchExists('develop')) {
      try {
        git(this.root, ['checkout', 'develop'], { stdio: 'pipe' });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return { exitCode: 1, message: `切换到 develop 失败: ${detail}` };
      }
      if (!this.isAncestor(mainBranch, 'develop')) {
        try {
          git(this.root, ['merge', '--no-ff', '--no-edit', mainBranch], { stdio: 'pipe' });
        } catch (err) {
          try {
            git(this.root, ['merge', '--abort'], { stdio: 'ignore' });
          } catch {
            // 无进行中的 merge 时忽略
          }
          const detail = err instanceof Error ? err.message : String(err);
          return {
            exitCode: 1,
            message: `主干回合 develop 失败（已尝试 abort；tag ${tag} 已打、主干已合，人工解决冲突后续跑）: ${detail}`,
          };
        }
      }
      developMerged = true;
    }

    // ④ 主干回合 release/*：同一时间只允许 1 个 release 分支——0 个 ⇒ 跳过；
    //    1 个 ⇒ 回合；多于 1 个属异常状态（上一条未 finish），阻断报告，冲突 abort（同③报告）
    let releaseBranch: string | null = null;
    const releases = this.listLocalBranches('release/');
    if (releases.length > 1) {
      return {
        exitCode: 1,
        message: `存在 ${releases.length} 个 release 分支（${releases.join('、')}），违反「同一时间只允许 1 个 release 分支」约定：请先人工 finish 或删除多余 release 分支后再重跑（tag ${tag} 已打、主干已合，不回滚）`,
      };
    }
    if (releases.length === 1) {
      releaseBranch = releases[0];
      try {
        git(this.root, ['checkout', releaseBranch], { stdio: 'pipe' });
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return { exitCode: 1, message: `切换到 ${releaseBranch} 失败: ${detail}` };
      }
      if (!this.isAncestor(mainBranch, releaseBranch)) {
        try {
          git(this.root, ['merge', '--no-ff', '--no-edit', mainBranch], { stdio: 'pipe' });
        } catch (err) {
          try {
            git(this.root, ['merge', '--abort'], { stdio: 'ignore' });
          } catch {
            // 无进行中的 merge 时忽略
          }
          const detail = err instanceof Error ? err.message : String(err);
          return {
            exitCode: 1,
            message: `主干回合 ${releaseBranch} 失败（已尝试 abort；tag ${tag} 已打，人工解决冲突后续跑）: ${detail}`,
          };
        }
      }
    }

    // ⑤ 删除 hotfix 分支（经典 finish 语义；-d 拒删未合并分支，失败保留并如实报告）
    // 声明时不赋初值：成功/失败两条路径都会显式赋值，避免无用的初始赋值
    let branchDeleted: boolean;
    try {
      git(this.root, ['branch', '-d', hotfixBranch], { stdio: 'pipe' });
      branchDeleted = true;
    } catch {
      branchDeleted = false;
    }

    return {
      exitCode: 0,
      payload: {
        main_branch: mainBranch,
        hotfix_branch: hotfixBranch,
        tag,
        develop_merged: developMerged,
        release_branch: releaseBranch,
        branch_deleted: branchDeleted,
      },
    };
  }

  /**
   * 只读建议下一个 hotfix 版本号：取主干（master/main）上已合并的最新版本 tag
   * （前缀读 `gitflow.prefix.versiontag` 缺省 `v`），末段 +1 作为建议值；
   * 主干无版本 tag 时 suggested_version 为 null（由用户自由输入）。不动 git 状态。
   */
  async suggestHotfixVersion(): Promise<HotfixVersionSuggestResult> {
    const resolved = await resolveRepoAndMain(this.root);
    if (!resolved.ok) return resolved.result;
    const { mainBranch } = resolved;

    const prefix = gitConfig(this.root, 'gitflow.prefix.versiontag') ?? 'v';
    let tags: string[];
    try {
      tags = git(this.root, ['tag', '--merged', mainBranch])
        .split('\n')
        .map((t) => t.trim())
        .filter(Boolean);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `读取 tag 列表失败: ${detail}` };
    }

    // 只认「前缀 + 纯数字段」的版本 tag（v1.3.0）；带后缀（v1.3.1-rc1）或非版本的跳过
    const versioned = tags
      .filter((t) => t.startsWith(prefix))
      .map((t) => ({ tag: t, segments: parseVersionSegments(t.slice(prefix.length)) }))
      .filter((v) => v.segments.length > 0)
      .sort((a, b) => compareVersionSegmentsDesc(a.segments, b.segments));

    if (versioned.length === 0) {
      return {
        exitCode: 0,
        payload: { main_branch: mainBranch, prefix, latest_tag: null, suggested_version: null },
      };
    }

    const latest = versioned[0];
    const suggested = [...latest.segments];
    suggested[suggested.length - 1] += 1;
    return {
      exitCode: 0,
      payload: {
        main_branch: mainBranch,
        prefix,
        latest_tag: latest.tag,
        suggested_version: suggested.join('.'),
      },
    };
  }

  /** `a` 是否为 `b` 的祖先（含相等）；git 异常按「否」处理。 */
  private isAncestor(a: string, b: string): boolean {
    try {
      git(this.root, ['merge-base', '--is-ancestor', a, b], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  /** tag 指向的提交 SHA；tag 不存在返回 null。 */
  private tagCommit(tag: string): string | null {
    try {
      return git(this.root, ['rev-parse', `${tag}^{commit}`]).trim();
    } catch {
      return null;
    }
  }

  /** 指定分支头提交的 SHA。 */
  private commitOf(branch: string): string {
    return git(this.root, ['rev-parse', '--verify', branch]).trim();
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

  /**
   * 在当前分支提交全部变更（含未跟踪文件）：`git add -A` + `git commit`。
   * 工作区本来就干净时不动 git，返回 committed=false（幂等）。
   * 提交信息 = subject（首行）+ 可选 body（正文）；只做本地提交，不 push。
   */
  async commitAll(subject: string, body?: string): Promise<CommitAllResult> {
    const trimmed = subject?.trim();
    if (!trimmed) {
      return { exitCode: 1, message: '提交信息（subject）不能为空' };
    }
    if (!this.isWorkingTreeDirty()) {
      return { exitCode: 0, payload: { committed: false } };
    }
    try {
      git(this.root, ['add', '-A'], { stdio: 'pipe' });
      const commitArgs = ['commit', '-m', trimmed];
      if (body?.trim()) commitArgs.push('-m', body.trim());
      git(this.root, commitArgs, { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `git commit 失败: ${detail}` };
    }
    let sha = '';
    let branch = '';
    try {
      sha = git(this.root, ['rev-parse', 'HEAD'], { stdio: 'pipe' }).toString().trim();
      branch = git(this.root, ['rev-parse', '--abbrev-ref', 'HEAD'], { stdio: 'pipe' })
        .toString()
        .trim();
    } catch {
      // 元信息取不到不阻断：提交本身已成功
    }
    return { exitCode: 0, payload: { committed: true, sha, branch } };
  }
}
