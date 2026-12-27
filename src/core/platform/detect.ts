/**
 * 平台探测：本机/项目平台识别（detectPlatforms）、组件落盘判定（hasSkills）、
 * 安装根解析（getBaseDir）与「已装 polaris 的平台」清单（findInstalledPlatforms）。
 * 与 superpowers / openspec 插件级探测（`core/integrations/detect.ts`）分域：本文件
 * 只回答「装没装在哪个平台」，不关心插件缓存与 CLI 变体。
 */
import type { InstallScope } from '../domain/types.js';
import os from 'os';
import path from 'path';

import { fileExists } from '../../utils/file-system.js';
import {
  PLATFORMS,
  getPlatformContextDir,
  getPlatformSkillsDir,
  type Platform,
} from './platforms.js';
import { POLARIS_SELF_PROBE, probeInSkillsDir } from '../deps/probe.js';
import { findDependency } from '../deps/registry.js';

/** 返回安装目标根目录：project 用项目路径，global 用用户主目录 */
export function getBaseDir(scope: InstallScope, projectPath: string): string {
  return scope === 'global' ? os.homedir() : projectPath;
}

/**
 * 探测本机/项目可能使用的平台集合。
 * 命中任一即可：项目内 `contextDir`、主目录下 `detectionPaths`、或全局 contextDir。
 */
export async function detectPlatforms(projectPath: string): Promise<Set<string>> {
  const detectedPlatforms = new Set<string>();
  const homeDir = os.homedir();

  for (const platform of PLATFORMS) {
    const projectCtx = getPlatformContextDir(platform, 'project', projectPath);
    if (await fileExists(projectCtx)) {
      detectedPlatforms.add(platform.id);
      continue;
    }

    let hitHome = false;
    if (platform.detectionPaths && platform.detectionPaths.length > 0) {
      for (const p of platform.detectionPaths) {
        const candidate = path.isAbsolute(p) ? p : path.join(homeDir, p);
        if (await fileExists(candidate)) {
          hitHome = true;
          break;
        }
      }
    } else {
      const globalCtx = getPlatformContextDir(platform, 'global', projectPath);
      if (await fileExists(globalCtx)) {
        hitHome = true;
      }
    }

    if (hitHome) {
      detectedPlatforms.add(platform.id);
    }
  }

  return detectedPlatforms;
}

/**
 * 检查指定 scope 的 baseDir 下，某平台组件是否已安装。
 * 只检查当前安装目标目录（project 或 global），不跨 scope 查主目录，避免误报。
 *
 * 判据来自 `deps/registry.ts` 的 probe 声明；Polaris 自身不在依赖表里
 * （它随包分发，不是外部依赖），用 `POLARIS_SELF_PROBE`。这里只看 skills 目录部分，
 * 不因为全局装了 CLI 就认为项目里已装（否则 init 会跳过落盘）。
 */
export async function hasSkills(skillsDir: string, component: string): Promise<boolean> {
  if (component === 'polaris') {
    return probeInSkillsDir(POLARIS_SELF_PROBE, skillsDir);
  }
  const spec = findDependency(component);
  if (!spec) return false;
  return probeInSkillsDir(spec.probe, skillsDir);
}

/**
 * 跨平台兜底探测 openspec 是否已在本安装根初始化过：
 * 任一平台 skills 目录已有 openspec-* 技能（probe 复用 registry 的 openspec 声明，
 * 其 `cli` 支在 skills-dir 探测里恒 false），或根下已有 `openspec/` 数据目录（原生 init 产物）。
 *
 * init 的 presence 判据用它补足单平台盲区：openspec init 是安装根级一次性动作，
 * 技能落在 A 平台、这次选 B 平台时单查 B 的 skills 目录会漏检并无声重跑 openspec init。
 */
export async function openspecInstalledAnywhere(
  baseDir: string,
  scope: InstallScope,
): Promise<boolean> {
  const spec = findDependency('openspec');
  if (spec) {
    for (const platform of PLATFORMS) {
      if (await probeInSkillsDir(spec.probe, getPlatformSkillsDir(platform, scope, baseDir))) {
        return true;
      }
    }
  }
  return fileExists(path.join(baseDir, 'openspec'));
}

/**
 * 已装 polaris 的平台：detected ∩ 该平台 skills 目录下确实装了 polaris。
 * update / remove / doctor 共用的单点口径（scope 参数化，global 时根目录为主目录）。
 */
export async function findInstalledPlatforms(
  projectPath: string,
  scope: InstallScope = 'project',
): Promise<Platform[]> {
  const baseDir = getBaseDir(scope, projectPath);
  const detected = await detectPlatforms(projectPath);
  const installed: Platform[] = [];
  for (const platform of PLATFORMS) {
    if (!detected.has(platform.id)) continue;
    if (await hasSkills(getPlatformSkillsDir(platform, scope, baseDir), 'polaris')) {
      installed.push(platform);
    }
  }
  return installed;
}

/**
 * 返回缺失时的安装提示行（不含前缀）。
 */
export function getInstallHints(platformId: string, pluginName: PluginHintName): string[] {
  if (pluginName === 'superpowers') {
    const hints: string[] = [];
    switch (platformId) {
      case 'claude':
        hints.push('  - Claude Code：Plugin 设置 → Add plugin → superpowers（要求 >= 4.0.0）');
        hints.push('  - 或：npx skills add obra/superpowers -a claude-code');
        break;
      case 'codebuddy':
        hints.push('  - CodeBuddy：Plugin Marketplace → 搜索 superpowers → Install');
        hints.push('  - 或：npx skills add obra/superpowers -a codebuddy');
        break;
      case 'trae':
        hints.push('  - Trae：npx skills add obra/superpowers -y --agent trae');
        hints.push('  - 全局：写入 ~/.trae/skills/；项目级：在项目根执行');
        break;
      case 'trae-cn':
        hints.push('  - Trae-CN：npx skills add obra/superpowers -y --agent trae-cn');
        hints.push('  - 全局：写入 ~/.trae-cn/skills/；项目级：在项目根执行');
        break;
      case 'qoder':
        hints.push('  - Qoder：npx skills add obra/superpowers -a qoder');
        hints.push('  - 全局：写入 ~/.qoder/skills/；项目级：在项目根执行');
        break;
      default:
        hints.push('  - Trae-CN：npx skills add obra/superpowers -y --agent trae-cn');
        hints.push('  - Trae：执行 polaris install 选择 superpowers 插件');
        hints.push('  - CodeBuddy：打开 Plugin Marketplace → 搜索 superpowers → Install');
        hints.push('  - Claude Code：打开 plugin 设置 → Add plugin → superpowers');
        break;
    }
    hints.push('  - 详情：https://github.com/obra/superpowers');
    hints.push('（缺失不阻断会话，但 build/lock 等阶段的 subagent 派发将不可用）');
    return hints;
  }

  return [
    '接受以下任一上游（任一存在即视为通过）：',
    "  - 官方版：@fission-ai/openspec   → 二进制 'openspec'",
    "  - 社区版：@studyzy/openspec   → 二进制 'openspec'（中文/镜像）",
    '要求 Node.js >= 20.19.0',
    '安装方式（任选其一）：',
    '  - 官方全局：     npm install -g @fission-ai/openspec@latest',
    '  - 社区全局：     npm install -g @studyzy/openspec',
    '  - pnpm 全局：    pnpm add -g @fission-ai/openspec   # 或 @studyzy/openspec',
    '  - 临时使用：     npx -y @fission-ai/openspec <subcommand>',
    "安装后用 'openspec --version' 验证",
    '详情：https://github.com/Fission-AI/OpenSpec  /  https://www.npmjs.com/package/@studyzy/openspec',
    '（缺失不阻断会话，但 openspec 相关阶段会失败）',
  ];
}

/** 可给出安装提示的插件名（与 integrations/detect 的探测对象一致） */
export type PluginHintName = 'superpowers' | 'openspec';
