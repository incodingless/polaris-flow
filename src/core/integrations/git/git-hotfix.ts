/**
 * hotfix 域：基于主干建 `hotfix/<version>` 分支（经典 git-flow：hotfix 分支以版本号命名）、
 * 经典 git-flow 的 hotfix finish（合主干、主干打 annotated tag、回合 develop / release/*、
 * 删除 hotfix 分支；每步先探测再执行，中断续跑幂等）与只读的下一版本号建议。
 * 共享的 checkout→merge→abort 样板收敛为 mergeNoFFWithAbort（见 git-branch-model.ts）。
 */
import { runGit } from '../../../utils/git-run.js';
import {
  commitOfRef,
  dirtyBlockResult,
  gitConfigValue,
  isAncestorCommit,
  listLocalBranches,
  localBranchExistsAt,
  mergeNoFFWithAbort,
  resolveRepoAndMain,
  sanitizeIssueId,
  tagCommitOf,
} from './git-branch-model.js';

const git = runGit;

export type HotfixBranchCreateResult = {
  exitCode: number;
  payload?: { main_branch: string; hotfix_branch: string };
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
 * 基于主干创建 `hotfix/<version>` 并 checkout（经典 git-flow：hotfix 分支以版本号命名，
 * closeout 打 tag 时从该名派生）；脏工作区或分支已存在则失败。
 */
export async function createHotfixBranch(
  root: string,
  versionRaw: string,
): Promise<HotfixBranchCreateResult> {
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

  const resolved = await resolveRepoAndMain(root);
  if (!resolved.ok) return resolved.result;
  const { mainBranch } = resolved;

  const dirty = dirtyBlockResult(root, '创建修复分支');
  if (dirty) return dirty;

  const hotfixBranch = `hotfix/${version}`;
  if (localBranchExistsAt(root, hotfixBranch)) {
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
 * 经典 git-flow 的 hotfix finish（全部本地操作，不 push、不动远端）：
 * ① `hotfix/<version>` 以 `--no-ff` 合入主干；② 主干上打 annotated tag（tag 名 = 版本
 * 前缀 + 版本号，前缀读 `gitflow.prefix.versiontag`，未配置缺省 `v`）；③ 主干回合
 * develop（仓库无 develop 时跳过）；④ 主干回合 `release/*`（**同一时间只允许 1 个
 * release 分支**：0 个跳过、1 个回合、多于 1 个属异常状态阻断）；⑤ 删除 hotfix 分支（经典 finish 语义，`git branch -d` 只删已合并分支）。
 * 每步先探测再执行，中断续跑幂等；任一步冲突即 abort 并停止，已完成步骤
 * （tag 已打 / 主干已合）如实保留、不回滚，由人解决冲突后续跑。
 */
export async function hotfixFinish(root: string, versionRaw: string): Promise<HotfixFinishResult> {
  if (!versionRaw?.trim()) {
    return { exitCode: 1, message: '用法: hotfix-finish <version> <repo_root>' };
  }

  const version = sanitizeIssueId(versionRaw);
  if (!version) {
    return { exitCode: 1, message: `版本号无效：${versionRaw}` };
  }

  const resolved = await resolveRepoAndMain(root);
  if (!resolved.ok) return resolved.result;
  const { mainBranch } = resolved;

  const dirty = dirtyBlockResult(root, 'hotfix 收尾');
  if (dirty) return dirty;

  const hotfixBranch = `hotfix/${version}`;
  if (!localBranchExistsAt(root, hotfixBranch)) {
    // 中断续跑幂等：分支已删（finish 早已完成）且 tag 指向主干历史 ⇒ 幂等返回成功
    const tagProbe = `${gitConfigValue(root, 'gitflow.prefix.versiontag') ?? 'v'}${version}`;
    const tagC = tagCommitOf(root, tagProbe);
    if (tagC !== null && isAncestorCommit(root, tagC, mainBranch)) {
      return {
        exitCode: 0,
        payload: {
          main_branch: mainBranch,
          hotfix_branch: hotfixBranch,
          tag: tagProbe,
          develop_merged:
            localBranchExistsAt(root, 'develop') && isAncestorCommit(root, mainBranch, 'develop'),
          release_branch: null,
          branch_deleted: true,
        },
      };
    }
    return { exitCode: 1, message: `分支 ${hotfixBranch} 不存在，无法收尾` };
  }

  // ① 合入主干：checkout 主干无条件执行（tag 须打在主干头）；
  //    主干已包含该分支的合并结果 ⇒ mergeNoFFWithAbort 内部跳过 merge（续跑幂等）
  const mergeFail = await mergeNoFFWithAbort(root, mainBranch, hotfixBranch, (phase, detail) =>
    phase === 'checkout'
      ? `切换到主干 ${mainBranch} 失败: ${detail}`
      : `将 ${hotfixBranch} 合并到 ${mainBranch} 失败（已尝试 abort）: ${detail}`,
  );
  if (mergeFail) return { exitCode: 1, message: mergeFail };

  // ② 主干上打 annotated tag：已存在且指向主干头 ⇒ 续跑跳过；指向别处 ⇒ 阻断（版本号错或已发过）
  const tag = `${gitConfigValue(root, 'gitflow.prefix.versiontag') ?? 'v'}${version}`;
  const existingTagCommit = tagCommitOf(root, tag);
  if (existingTagCommit === null) {
    try {
      git(root, ['tag', '-a', tag, '-m', `Hotfix ${version}`], { stdio: 'pipe' });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { exitCode: 1, message: `在 ${mainBranch} 上创建 tag ${tag} 失败: ${detail}` };
    }
  } else if (existingTagCommit !== commitOfRef(root, mainBranch)) {
    return {
      exitCode: 1,
      message: `tag ${tag} 已存在且不指向 ${mainBranch} 当前提交，请人工确认版本号`,
    };
  }

  // ③ 主干回合 develop：无 develop ⇒ 跳过；冲突 abort（tag 已打、主干已合，人工解决后续跑）
  let developMerged = false;
  if (localBranchExistsAt(root, 'develop')) {
    const fail = await mergeNoFFWithAbort(root, 'develop', mainBranch, (phase, detail) =>
      phase === 'checkout'
        ? `切换到 develop 失败: ${detail}`
        : `主干回合 develop 失败（已尝试 abort；tag ${tag} 已打、主干已合，人工解决冲突后续跑）: ${detail}`,
    );
    if (fail) return { exitCode: 1, message: fail };
    developMerged = true;
  }

  // ④ 主干回合 release/*：同一时间只允许 1 个 release 分支——0 个 ⇒ 跳过；
  //    1 个 ⇒ 回合；多于 1 个属异常状态（上一条未 finish），阻断报告，冲突 abort（同③报告）
  let releaseBranch: string | null = null;
  const releases = listLocalBranches(root, 'release/');
  if (releases.length > 1) {
    return {
      exitCode: 1,
      message: `存在 ${releases.length} 个 release 分支（${releases.join('、')}），违反「同一时间只允许 1 个 release 分支」约定：请先人工 finish 或删除多余 release 分支后再重跑（tag ${tag} 已打、主干已合，不回滚）`,
    };
  }
  if (releases.length === 1) {
    releaseBranch = releases[0];
    const fail = await mergeNoFFWithAbort(root, releaseBranch, mainBranch, (phase, detail) =>
      phase === 'checkout'
        ? `切换到 ${releaseBranch} 失败: ${detail}`
        : `主干回合 ${releaseBranch} 失败（已尝试 abort；tag ${tag} 已打，人工解决冲突后续跑）: ${detail}`,
    );
    if (fail) return { exitCode: 1, message: fail };
  }

  // ⑤ 删除 hotfix 分支（经典 finish 语义；-d 拒删未合并分支，失败保留并如实报告）
  // 声明时不赋初值：成功/失败两条路径都会显式赋值，避免无用的初始赋值
  let branchDeleted: boolean;
  try {
    git(root, ['branch', '-d', hotfixBranch], { stdio: 'pipe' });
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
export async function suggestHotfixVersion(root: string): Promise<HotfixVersionSuggestResult> {
  const resolved = await resolveRepoAndMain(root);
  if (!resolved.ok) return resolved.result;
  const { mainBranch } = resolved;

  const prefix = gitConfigValue(root, 'gitflow.prefix.versiontag') ?? 'v';
  let tags: string[];
  try {
    tags = git(root, ['tag', '--merged', mainBranch])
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
