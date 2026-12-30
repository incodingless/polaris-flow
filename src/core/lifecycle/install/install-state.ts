/**
 * 读写 `.polaris/install-state.json` —— 本目录的安装状态记录。
 *
 * ## 为什么叫 install-state
 *
 * 旧名 `skills-lock.json` 两处不准：
 * - 它记的不止 skills，还有 commands / agents / rules / hooks 五类资产指纹
 * - `lock` 容易被读成包管理那种「锁死精确版本保证可复现」的 lockfile（有 integrity、
 *   锁传递依赖），而这里只是「上次操作的结果」，没有 integrity，也不锁传递依赖
 *
 * ## 记录什么
 *
 * - `sources[]`：各依赖上次安装的结果（版本 + 状态），含附带技能
 * - `assets`：各平台各资产类别的源指纹，update 据此判断是否需要重写
 * - `platforms`：该目录装过哪些平台
 *
 * ## 不记录什么
 *
 * - `lang` / `scope`：语言与作用域以 `.polaris/config.yaml` 为准，这里记了也没人读
 * - 时间戳：没有消费者，磁盘上的 mtime 足够
 * - 依赖的「当前版本」：CLI 是机器级共享的，随时会被 `npm i -g` 改；要当前版本就现查
 * - 安装通道：无机器消费场景，排障看安装日志即可
 *
 * 因此 `sources[].version` 是**上次安装基线**，不是当前实际版本。
 */
import path from 'path';

import { fileExists } from '../../../utils/file-system.js';
import { readJsonObjectOrEmpty, writeJsonPretty } from '../../../utils/json-io.js';
import type { PolarisAssetKind } from '../../platform/types.js';

/** 单条依赖的安装记录 */
export interface InstallSourceEntry {
  id: string;
  /**
   * 上次安装时确定的版本。
   * - 可比版本（npm 包 / npx 上游 tag）→ 具体版本号
   * - 附带技能 → 声明里的钉值（tag 或 commit SHA）
   * - 未装成 → 空串（`isConcreteVersion` 会因此判定「无可比基线」，下次重装）
   */
  version: string;
  status: 'installed' | 'failed' | 'skipped';
}

/** 某平台下各资产类别的源指纹（见 core/update/fingerprint.ts） */
export type PlatformAssetFingerprints = Partial<Record<PolarisAssetKind, string>>;

/** install-state.json 结构 */
export interface InstallState {
  /** 记录格式版本；结构变更时递增，读取方据此判断是否需要重建 */
  version: number;
  /** 该目录装过哪些平台 */
  platforms: string[];
  /** 各依赖的安装结果（含附带技能） */
  sources: InstallSourceEntry[];
  /** platformId → 各资产类别源指纹；update 据此判断是否需要重写 */
  assets?: Record<string, PlatformAssetFingerprints>;
  /**
   * platformId → 上次安装落盘的 agent 文件名（仅文件名，不含目录）。
   *
   * 只记 agents：该目录与用户自有 agent 共用，`--prune` 不能靠「不在本次清单里」
   * 判定归属，只能靠这份历史记录做差集。skills / commands 有 Polaris 独占的命名
   * 空间（`polaris` 插件根、`psfl` 前缀），不需要落这份账。
   */
  agents?: Record<string, string[]>;
}

/** 返回 install-state 落盘路径 */
export function getInstallStatePath(projectPath: string): string {
  return path.join(projectPath, '.polaris', 'install-state.json');
}

/** 写出 install-state 对象 */
export async function saveInstallState(projectPath: string, state: InstallState): Promise<void> {
  await writeJsonPretty(getInstallStatePath(projectPath), state);
}

/** 读取 install-state；不存在或内容不是对象时返回 null */
export async function readInstallState(projectPath: string): Promise<InstallState | null> {
  const statePath = getInstallStatePath(projectPath);
  if (!(await fileExists(statePath))) {
    return null;
  }
  try {
    const raw = await readJsonObjectOrEmpty(statePath);
    if (Object.keys(raw).length === 0) {
      return null;
    }
    return raw as unknown as InstallState;
  } catch {
    return null;
  }
}

/**
 * 供 init 使用：按参数重建记录，不继承既有 assets 指纹。
 * `assets` 缺省不写 —— init 只记录安装事实，指纹由 update 负责。
 * `agents` 写入本次落盘的 agent 文件名，供后续 `update --prune` 判定旧文件归属。
 */
export async function writeInstallState(
  projectPath: string,
  platformIds: string[],
  sourceEntries: InstallSourceEntry[],
  assets?: Record<string, PlatformAssetFingerprints>,
  agents?: Record<string, string[]>,
): Promise<void> {
  const state: InstallState = {
    version: 1,
    platforms: platformIds,
    sources: sourceEntries,
  };
  if (assets) {
    state.assets = assets;
  }
  if (agents && Object.keys(agents).length > 0) {
    state.agents = agents;
  }
  await saveInstallState(projectPath, state);
}

/**
 * 供 update 使用：把本次更新结果合并进既有记录后写盘。
 * - assets 指纹：仅覆盖本次重写的资产类别（rewrittenKinds），其余类别沿用旧值
 * - agents：本次重写过的平台用本次清单（可为空数组，如资产里已无 agent），其余沿用旧记录
 * - platforms：本次未发现已装平台时沿用旧记录
 */
export async function mergeInstallState(
  projectPath: string,
  previousState: InstallState | null,
  update: {
    /** 本次发现的已装平台 id */
    platformIds: string[];
    /** 合并后的完整依赖安装记录（含 polaris 本体） */
    sourceEntries: InstallSourceEntry[];
    /** 本次重写过的平台的最新指纹 */
    fingerprints: Record<string, PlatformAssetFingerprints>;
    /** 本次计划重写的资产类别 */
    rewrittenKinds: PolarisAssetKind[];
    /** 本次落盘的 agent 文件名（按平台） */
    agentFileNames: Record<string, string[]>;
  },
): Promise<void> {
  const { platformIds, sourceEntries, fingerprints, rewrittenKinds, agentFileNames } = update;

  const nextAssets: Record<string, PlatformAssetFingerprints> = {
    ...(previousState?.assets ?? {}),
  };
  for (const [platformId, fresh] of Object.entries(fingerprints)) {
    const merged: PlatformAssetFingerprints = { ...(nextAssets[platformId] ?? {}) };
    for (const kind of rewrittenKinds) {
      merged[kind] = fresh[kind];
    }
    nextAssets[platformId] = merged;
  }

  const nextAgents: Record<string, string[]> = { ...(previousState?.agents ?? {}) };
  for (const [platformId, names] of Object.entries(agentFileNames)) {
    nextAgents[platformId] = names;
  }

  const state: InstallState = {
    version: 1,
    platforms: platformIds.length > 0 ? platformIds : (previousState?.platforms ?? []),
    sources: sourceEntries,
  };
  if (Object.keys(nextAssets).length > 0) {
    state.assets = nextAssets;
  }
  if (Object.keys(nextAgents).length > 0) {
    state.agents = nextAgents;
  }

  await saveInstallState(projectPath, state);
}
