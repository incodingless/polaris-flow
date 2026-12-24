/**
 * Polaris 资产命名空间归属单源：`polaris update --prune`（清理残留）、`polaris remove`
 * （项目退出移除）与 root-gitignore 托管块（.gitignore 放行规则）三方共用同一套
 * 判定与 glob，杜绝「清理 / 移除 / 放行」三处口径漂移。
 *
 * 独占命名空间（可整目录/按前缀判定归属）：
 * - skills：`polaris` 插件根与 `polaris-` 前缀叶技能目录（flat 布局）
 * - commands：flat 布局的 `psfl-*.md`；nested / namespaced-flat 的 `psfl/` 子树
 *   （namespaced-flat 另含 0.9.1 Trae flat 落盘的顶层 `psfl-*.md` 残留）
 * deps（openspec / codegraph）不归 Polaris 独占，但也提供统一的前缀口径供三方引用。
 */
import { POLARIS_PLUGIN_NAME, POLARIS_COMMAND_PREFIX } from '../../config/polaris-constants.js';
import { getCommandLayout, type Platform } from '../../platform/platforms.js';

/** 通用条目名归属判定：`<prefix>` 自身或 `<prefix>-*` 前缀 */
export function isOwnedEntryName(name: string, prefix: string): boolean {
  return name === prefix || name.startsWith(`${prefix}-`);
}

/** skills 独占命名空间条目：`polaris` 插件根或 `polaris-` 前缀叶技能目录 */
export function isOwnedSkillsEntry(name: string): boolean {
  return isOwnedEntryName(name, POLARIS_PLUGIN_NAME);
}

/** skills 独占条目的 gitignore 放行 glob（匹配 polaris 全族目录） */
export const OWNED_SKILLS_GLOB = `${POLARIS_PLUGIN_NAME}*`;

/** commands 独占条目的 gitignore 放行 glob（按布局：flat 是前缀文件，其余是 psfl/ 目录） */
export function ownedCommandsGlob(platform: Platform): string {
  return getCommandLayout(platform) === 'flat'
    ? `${POLARIS_COMMAND_PREFIX}-*.md`
    : `${POLARIS_COMMAND_PREFIX}/`;
}

/**
 * commands 顶层条目的归属与形态（供 remove / prune 扫描用；pruneTree 整树清理不逐名判定）。
 * @returns 'dir' = Polaris 独占目录（psfl）；'file' = 独占命令文件（psfl-*.md）；null = 不归属
 */
export function ownedCommandsEntryKind(name: string, platform: Platform): 'dir' | 'file' | null {
  if (name === POLARIS_COMMAND_PREFIX) return 'dir';
  const flatLikeFile = name.startsWith(`${POLARIS_COMMAND_PREFIX}-`) && name.endsWith('.md');
  const layout = getCommandLayout(platform);
  if (layout === 'flat') return flatLikeFile ? 'file' : null;
  if (layout === 'namespaced-flat') return flatLikeFile ? 'file' : null;
  return null;
}

/** deps 技能目录归属：`openspec-*` / `codegraph-*` → 组件 id；其它 null */
export function dependencySkillsEntryOwner(name: string): 'openspec' | 'codegraph' | null {
  if (name.startsWith('openspec-')) return 'openspec';
  if (name.startsWith('codegraph-')) return 'codegraph';
  return null;
}

/** deps 命令条目归属：`openspec*`（含 openspec/ 目录）与 `opsx-*` */
export function isDependencyCommandsEntry(name: string): boolean {
  return name.startsWith('openspec') || name.startsWith('opsx-');
}

/** deps 技能的 gitignore 放行 glob（superpowers 技能名单另见 registry，不在此处） */
export const DEPENDENCY_SKILLS_GLOBS = ['openspec-*'] as const;

/** deps 命令的 gitignore 放行 glob（nested 落 openspec/，flat 落 openspec-*.md，Trae/Cursor 落 opsx-*.md） */
export const DEPENDENCY_COMMANDS_GLOBS = ['openspec*', 'opsx-*'] as const;
