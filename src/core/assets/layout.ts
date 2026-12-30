/**
 * 平台差异化安装目标路径映射。
 * 职责：技能资产路径解析（族/叶技能）、agent 目标路径、插件根路径。
 * manifest 条目的抽象 target 语法与解析见 `manifest.ts`（parseDirTarget）；
 * 发布包 assets 源路径见 `manifest.ts`。
 */
import path from 'path';

import type { Platform } from '../platform/platforms.js';
import type { InstallScope } from '../domain/types.js';
import { POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';

/**
 * 技能族目录（其下为叶技能）。
 * 注意：族名必须与 `assets/<lang>/skills/` 下的实际目录名一致，否则族目录会被误判为独立技能。
 * 测试族固定为 `testing`——**不可用 `test`**，与仓库根 `test/`（单元测试）及保留目录冲突。
 * `prototype` 自 2026-09-14 从 `prd` 族独立成族：其下为 `blueprint`（蓝图）/ `build`（建造）/ `review`（交付评审）。
 * `debug` 为缺陷修复族：其下为 `diagnose`（诊断与方案）/ `patch`（实现与自验）/ `closeout`（关闭Bug）。
 * `maintance` 为维护族：其下为 `code-review`（代码评审）等服务型技能。
 * 两条通道（bugfix / hotfix）**不再各占一个入口技能**——入口在 `commands/maintance/`，
 * 通道由 `diagnose` 的场景分流步判定并写入 `state.yaml` 的 `channel`。
 * 新增族时须同步 `assets/<lang>/skills/` 下目录，否则该目录会被降级识别为「顶层叶技能」，
 * 导致其下所有技能塌缩为同一个技能根、注入层级错位。
 */
export const SKILL_FAMILIES = new Set(['coding', 'debug', 'maintance', 'prd', 'prototype', 'testing']);

/**
 * 返回平台上下文相对目录名（project→contextDir，global→globalContextDir）。
 */
function getPlatformContextRel(platform: Platform, scope: InstallScope = 'project'): string {
  return scope === 'global' ? platform.globalContextDir : platform.contextDir;
}

/**
 * 返回插件根目录相对路径（相对 baseDir）。
 * 例：`.claude/skills/polaris`
 */
export function getPluginRootRel(platform: Platform, scope: InstallScope = 'project'): string {
  return path.posix.join(getPlatformContextRel(platform, scope), 'skills', POLARIS_PLUGIN_NAME);
}

/**
 * 解析 skills 资产相对路径中的族 / 叶技能。
 * - `coding/specify/SKILL.md` → family=coding, skill=specify
 * - `subagent-probe/SKILL.md` → family=null, skill=subagent-probe
 */
export function parseSkillAssetPath(shortPath: string): {
  family: string | null;
  skill: string;
  underSkill: string;
} | null {
  const normalized = shortPath.replace(/\\/g, '/');
  if (!normalized || normalized === 'README.md' || !normalized.includes('/')) {
    return null;
  }
  const parts = normalized.split('/');
  if (parts[0] === 'backup' || parts[0] === 'requirements-engineering') {
    return null;
  }
  if (SKILL_FAMILIES.has(parts[0])) {
    if (parts.length < 2) {
      return null;
    }
    return {
      family: parts[0],
      skill: parts[1],
      underSkill: parts.slice(2).join('/'),
    };
  }
  return {
    family: null,
    skill: parts[0],
    underSkill: parts.slice(1).join('/'),
  };
}

/**
 * 将 hooks 清单相对路径（hooks/foo.sh）转为插件根下的相对片段。
 */
export function hookScriptPluginRel(scriptRelPath: string): string {
  const normalized = scriptRelPath.replace(/\\/g, '/');
  const file = normalized.startsWith('hooks/') ? normalized.slice('hooks/'.length) : normalized;
  return path.posix.join('hooks', file);
}

/**
 * 解析 agent 文件应安装到的平台 agents 目录路径（相对 baseDir）。
 */
export function resolveAgentInstallDest(
  agentFileName: string,
  platform: Platform,
  scope: InstallScope = 'project',
): string {
  const baseName = agentFileName.endsWith('.md') ? agentFileName : `${agentFileName}.md`;
  return path.posix.join(getPlatformContextRel(platform, scope), 'agents', baseName);
}

/**
 * 获取项目的 Polaris 插件根路径。
 */
export async function getPolarisPluginRootPath(
  projectPath: string,
  platform: Platform,
): Promise<string> {
  return path.posix.join(projectPath, platform.contextDir, platform.skillsDir, POLARIS_PLUGIN_NAME);
}
