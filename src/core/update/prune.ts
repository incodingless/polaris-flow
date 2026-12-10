/**
 * 托管文件清理（`polaris update --prune`）。
 *
 * 增量拷贝只增不减：资产里被删除或改名的技能/命令/agent 会在目标目录永久残留
 * （安装器的覆盖策略只作用于「源清单里存在」的路径）。
 *
 * 清理边界按「能否判定归属」分两档：
 * - **独占命名空间**（直接按目录/前缀扫）：skills 的 `polaris` 插件根与 flat 的
 *   `polaris-<family>-<skill>/`；commands 的 `psfl` 子树与 `psfl-*.md`
 * - **共用目录**（只按历史记录做差集）：agents 目录里用户也会放自己的 agent，
 *   不能靠「不在本次清单里」判定归属 —— 只删 `install-state.agents` 记过名的文件
 *   （外加 `LEGACY_AGENT_NAMES` 这张一次性迁移名单，见其注释）
 *
 * rules / hooks 仍不参与清理：它们与用户自有内容共用目录，且没有可用的历史记录。
 */
import path from 'path';
import { readdir, rm } from 'fs/promises';

import { fileExists } from '../../utils/file-system.js';
import { POLARIS_COMMAND_PREFIX, POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';
import type { InstallScope } from '../config/polaris-project-config.js';
import { getCommandLayout, type Platform } from '../platform/platforms.js';
import { initializeProjectLayout } from '../install/layout.js';

/** 支持清理的资产类别 */
export type PrunableKind = 'skills' | 'commands' | 'agents';

/**
 * Polaris 曾用过的 agent 文件名（含 `.md`），仅用于**一次性迁移清理**。
 *
 * 改名后旧文件既不在本次安装清单里、也不在 `install-state.agents` 里（旧版本没记），
 * 只靠差集永远清不掉。因此对这批明确的旧文件名直接判归属。
 *
 * 约束：只增不删；新条目仅在「agent 再次改名」时追加。用户自建 agent 不会与这些名字
 * 撞车（都是 Polaris 专有命名）。到下一个 major 可整表移除。
 */
const LEGACY_AGENT_NAMES = new Set([
  'plan-reviewer.md',
  'plan-review-agent.md',
  'plan-mechanical-check-agent.md',
  'openspec-review-agent.md',
  'design-review-agent.md',
]);

/** 清理结果 */
export type PruneResult = {
  /** 被删除的绝对路径（文件或目录） */
  deleted: string[];
  /** 未执行清理时的原因 */
  reason?: string;
};

/** 统一为 posix 分隔符，便于跨平台比较 */
function toPosix(value: string): string {
  return value.replace(/\\/g, '/');
}

/** 是否为指定前缀托管的条目名（`<prefix>` 或 `<prefix>-*`） */
function isOwnedEntryName(name: string, prefix: string): boolean {
  return name === prefix || name.startsWith(`${prefix}-`);
}

/** 列目录；不存在或不可读时返回空数组 */
async function readDirSafe(dirPath: string): Promise<string[]> {
  if (!(await fileExists(dirPath))) return [];
  try {
    return await readdir(dirPath);
  } catch {
    return [];
  }
}

/**
 * 递归清理 `root` 下不在 `expected` 中的文件，并移除因此变空的子目录。
 * `root` 自身即使变空也保留（安装器会重建，避免误删用户可能保留的插件根）。
 * @returns 被删除的绝对路径
 */
async function pruneTree(root: string, expected: Set<string>): Promise<string[]> {
  if (!(await fileExists(root))) return [];
  const deleted: string[] = [];

  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        const remaining = await readDirSafe(full);
        if (remaining.length === 0) {
          await rm(full, { recursive: true, force: true });
          deleted.push(full);
        }
        continue;
      }
      if (!expected.has(toPosix(full))) {
        await rm(full, { force: true });
        deleted.push(full);
      }
    }
  };

  await walk(root);
  return deleted;
}

/**
 * 清理某平台某类别下已不在当前资产清单中的托管文件。
 * @param expectedFiles 本次安装返回的落盘文件清单（绝对路径）
 * @param previousAgentFiles `install-state` 记录的该平台上次落盘的 agent 文件名；
 *   仅 agents 类别使用，缺省为空（此时只清 `LEGACY_AGENT_NAMES` 里的旧文件）
 */
export async function pruneOwnedFiles(options: {
  platform: Platform;
  scope: InstallScope;
  projectPath: string;
  kind: PrunableKind;
  expectedFiles: string[];
  previousAgentFiles?: string[];
}): Promise<PruneResult> {
  const { platform, scope, projectPath, kind, expectedFiles, previousAgentFiles } = options;
  const expected = new Set(expectedFiles.map(toPosix));
  const layout = await initializeProjectLayout(projectPath, scope, platform);

  if (kind === 'agents') {
    if (!(await fileExists(layout.agentsDir))) return { deleted: [] };

    const expectedNames = new Set(expectedFiles.map((file) => path.basename(toPosix(file))));
    const recorded = new Set(previousAgentFiles ?? []);
    const deleted: string[] = [];

    for (const name of await readDirSafe(layout.agentsDir)) {
      if (!name.endsWith('.md')) continue;
      if (expectedNames.has(name)) continue;
      // 归属判定：本次装过、或历史记录过、或命中一次性迁移名单；其余视为用户自建，不碰
      if (!recorded.has(name) && !LEGACY_AGENT_NAMES.has(name)) continue;
      const file = path.join(layout.agentsDir, name);
      await rm(file, { force: true });
      deleted.push(file);
    }
    return { deleted };
  }

  if (kind === 'skills') {
    // 插件根（hooks / scripts / templates / adapters + nested 布局下的技能树）
    const deleted = await pruneTree(layout.skillsDir, expected);

    if (platform.skillsLayout === 'flat') {
      // flat 布局：每个叶技能是 <ctx>/skills/polaris-<family>-<skill>/
      const skillsRoot = path.join(layout.baseDir, platform.skillsDir);
      const skillsRootPosix = `${toPosix(skillsRoot)}/`;
      const expectedTopDirs = new Set(
        [...expected]
          .filter((file) => file.startsWith(skillsRootPosix))
          .map((file) => file.slice(skillsRootPosix.length).split('/')[0]),
      );

      for (const name of await readDirSafe(skillsRoot)) {
        if (!isOwnedEntryName(name, POLARIS_PLUGIN_NAME)) continue;
        const dir = path.join(skillsRoot, name);
        if (dir === layout.skillsDir) continue;
        if (expectedTopDirs.has(name)) continue;
        await rm(dir, { recursive: true, force: true });
        deleted.push(dir);
      }
    }

    return { deleted };
  }

  if (getCommandLayout(platform) === 'flat') {
    const commandsRoot = path.join(layout.baseDir, platform.commandsDir);
    const deleted: string[] = [];
    for (const name of await readDirSafe(commandsRoot)) {
      if (!isOwnedEntryName(name, POLARIS_COMMAND_PREFIX) || !name.endsWith('.md')) continue;
      const file = path.join(commandsRoot, name);
      if (expected.has(toPosix(file))) continue;
      await rm(file, { force: true });
      deleted.push(file);
    }
    return { deleted };
  }

  // nested / namespaced-flat：commands/psfl 整棵子树归 Polaris 独占
  const deleted = await pruneTree(layout.commandsDir, expected);

  // 0.9.1 的 Trae 曾按 flat 落盘到 commands/psfl-*.md；升级到 namespaced-flat 后这些
  // 顶层文件不在 psfl/ 树内、pruneTree 看不到，不清理就会与新命令并存成两套触发名。
  if (getCommandLayout(platform) === 'namespaced-flat') {
    const commandsRoot = path.join(layout.baseDir, platform.commandsDir);
    for (const name of await readDirSafe(commandsRoot)) {
      if (!isOwnedEntryName(name, POLARIS_COMMAND_PREFIX) || !name.endsWith('.md')) continue;
      const file = path.join(commandsRoot, name);
      if (expected.has(toPosix(file))) continue;
      await rm(file, { force: true });
      deleted.push(file);
    }
  }
  return { deleted };
}
