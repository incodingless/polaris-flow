/**
 * GitFlow 门面：分支模型 / hotfix / workspace 三个域的聚合入口，
 * 实现分别在 git-branch-model.ts（分支模型与仓库状态查询）/ git-hotfix.ts（hotfix 域）/
 * git-workspace.ts（工作区操作）。保持类形态供既有调用方与测试零改动使用。
 */
import path from 'path';

import {
  createFeatureBranch,
  currentBranchOf,
  featureBranchName,
  isFlowInitialized,
  isWorkingTreeDirtyAt,
  listLocalBranches,
  localBranchExistsAt,
  mergeBranchToMain,
  readGitFlowConfig,
  resolveBaseBranch,
  resolveMainBranch,
  snapshot,
  type FeatureBranchCreateResult,
  type GitFlowConfig,
  type MergeBranchToMainResult,
  type WorkspaceStatus,
} from './git-branch-model.js';
import {
  createHotfixBranch,
  hotfixFinish,
  suggestHotfixVersion,
  type HotfixBranchCreateResult,
  type HotfixFinishResult,
  type HotfixVersionSuggestResult,
} from './git-hotfix.js';
import {
  commitAllChanges,
  stashWorkingTree,
  switchToBranch,
  type CheckoutBranchResult,
  type CommitAllResult,
  type StashPushResult,
} from './git-workspace.js';

export { TASK_ID_PATTERN, sanitizeIssueId } from './git-branch-model.js';
export type {
  FeatureBranchCreateResult,
  GitFlowConfig,
  MergeBranchToMainResult,
  WorkspaceStatus,
} from './git-branch-model.js';
export type {
  HotfixBranchCreateResult,
  HotfixFinishResult,
  HotfixVersionSuggestResult,
} from './git-hotfix.js';
export type { CheckoutBranchResult, CommitAllResult, StashPushResult } from './git-workspace.js';

export class GitFlow {
  private constructor(readonly root: string) {}

  /**
   * 以仓库根构造 GitFlow 实例；路径相对时按当前工作目录解析。
   */
  static for(repoRoot: string): GitFlow {
    return new GitFlow(path.resolve(repoRoot));
  }

  /** 读 git-flow 初始化写入的分支模型（未初始化为 null）。 */
  readConfig(): GitFlowConfig | null {
    return readGitFlowConfig(this.root);
  }

  /** 项目是否已执行 `git flow init`。 */
  isInitialized(): boolean {
    return isFlowInitialized(this.root);
  }

  /** 当前检出的分支名；detached HEAD 时为空串。 */
  currentBranch(): string {
    return currentBranchOf(this.root);
  }

  /** 当前工作区是否有未提交变更（含未跟踪）。 */
  isWorkingTreeDirty(): boolean {
    return isWorkingTreeDirtyAt(this.root);
  }

  /** 本地是否已存在指定分支。 */
  localBranchExists(branch: string): boolean {
    return localBranchExistsAt(this.root, branch);
  }

  /** 列出本地分支名，可按前缀过滤（如 `feature/`）。 */
  listLocalBranches(prefix = ''): string[] {
    return listLocalBranches(this.root, prefix);
  }

  /** 探测主干分支名：优先 origin/HEAD，否则本地 main / master。 */
  resolveMainBranch(): string | null {
    return resolveMainBranch(this.root);
  }

  /** 解析基线分支（功能分支的起点）：git-flow 模式 = develop 配置值；简单模式 = 主干。 */
  resolveBaseBranch(): string | null {
    return resolveBaseBranch(this.root);
  }

  /** git-flow 约定的功能分支名：`<feature 前缀><task_id>`。 */
  featureBranchName(taskId: string): string {
    return featureBranchName(this.root, taskId);
  }

  /** 为任务建功能分支 `<feature 前缀><task_id>`。 */
  createFeatureBranch(taskId: string, checkout: boolean): FeatureBranchCreateResult {
    return createFeatureBranch(this.root, taskId, checkout);
  }

  /** 基于主干创建 `hotfix/<version>` 并 checkout。 */
  async createHotfixBranch(versionRaw: string): Promise<HotfixBranchCreateResult> {
    return createHotfixBranch(this.root, versionRaw);
  }

  /** 将指定本地分支以 `merge --no-ff` 合并进主干并停留在主干。 */
  async mergeBranchToMain(sourceBranchRaw: string): Promise<MergeBranchToMainResult> {
    return mergeBranchToMain(this.root, sourceBranchRaw);
  }

  /** 仓库状态快照：git-flow 初始化 / 前缀 / 集成与基线分支 / 当前分支 / 脏区一次取齐。 */
  snapshot(): WorkspaceStatus {
    return snapshot(this.root);
  }

  /** 经典 git-flow 的 hotfix finish（合主干、打 tag、回合 develop / release、删分支）。 */
  async hotfixFinish(versionRaw: string): Promise<HotfixFinishResult> {
    return hotfixFinish(this.root, versionRaw);
  }

  /** 只读建议下一个 hotfix 版本号（主干最新版本 tag 的末段+1）。 */
  async suggestHotfixVersion(): Promise<HotfixVersionSuggestResult> {
    return suggestHotfixVersion(this.root);
  }

  /** 切换到已存在的本地分支（脏工作区阻断）。 */
  async switchTo(targetBranchRaw: string): Promise<CheckoutBranchResult> {
    return switchToBranch(this.root, targetBranchRaw);
  }

  /** 暂存当前工作区（含未跟踪文件），干净时不动 git。 */
  async stashPush(message?: string): Promise<StashPushResult> {
    return stashWorkingTree(this.root, message);
  }

  /** 在当前分支提交全部变更（含未跟踪文件），干净时不动 git；只做本地提交。 */
  async commitAll(subject: string, body?: string): Promise<CommitAllResult> {
    return commitAllChanges(this.root, subject, body);
  }
}
