/**
 * 资产源指纹 —— update 的门控依据。
 *
 * 取代原 `.polaris/installed-version` + `manifest.version` 的比对：后者把「版本号」当成
 * 「内容是否变化」的代理，一旦 manifest.version 不随资产内容递增，update 就永久跳过。
 *
 * 指纹 = `该类别会写出的源文件内容` + `影响落盘结果的改写输入`（布局、平台映射、config 的模型槽位）。
 * 前者保证资产改了能生效，后者保证改平台布局或 config 后重装能产出不同内容。
 *
 * 指纹按平台计算：同一份源在 nested / flat 布局、不同的工具映射表（白名单写法与 `{{TOOL:x}}` 展开文案）下产出的落盘内容不同。
 */
import type { InstallScope } from '../../domain/types.js';
import { createHash } from 'crypto';
import { readFile } from 'fs/promises';

import { fileExists } from '../../../utils/file-system.js';
import { parseDirTarget, type AssetFile, type Assets } from '../../assets/manifest.js';
import { getCommandLayout, type Platform } from '../../platform/platforms.js';
import { agentToolsFingerprintInput, toolUsageFingerprintInput } from '../../platform/tools.js';
import type { ProjectPolarisConfig } from '../../config/project-config.js';
import { getHooksJsonSrc } from '../../platform/hooks.js';
import { shouldSkipSkillShortPath } from '../../platform/skills.js';
import { type PolarisAssetKind } from '../../platform/types.js';

/**
 * skills 类别随技能一并落盘的 target 种类：插件根内容 + 逐技能注入。
 * 技能树（skills-tree）不在此列——collectSkillsStepFiles 已单独收集并套用跳过规则。
 */
const SKILLS_TARGET_KINDS = new Set(['plugin-root', 'per-skill']);

/** 按 target 种类过滤语言目录资产 */
function collectLangDirFiles(assets: Assets, kinds: Set<string>): AssetFile[] {
  return assets.langDirAssets
    .filter((asset) => {
      try {
        return kinds.has(parseDirTarget(asset.target).kind);
      } catch {
        return false; // 未知 target 由 validateManifestTargets 报错
      }
    })
    .flatMap((asset) => asset.files);
}

/** 按 target 种类过滤 shared 目录资产 */
function collectSharedDirFiles(assets: Assets, kinds: Set<string>): AssetFile[] {
  return assets.sharedAssets
    .filter((asset) => {
      try {
        return kinds.has(parseDirTarget(asset.target).kind);
      } catch {
        return false;
      }
    })
    .flatMap((asset) => asset.files);
}

/** skills 类别：技能树 + 注入文件 + 插件根公共内容（adapters/hooks/scorers/templates/scripts 等） */
function collectSkillsStepFiles(assets: Assets): AssetFile[] {
  const skillFiles = assets.langDirAssets
    .filter((asset) => {
      try {
        return parseDirTarget(asset.target).kind === 'skills-tree';
      } catch {
        return false;
      }
    })
    .flatMap((asset) => asset.files.filter((file) => !shouldSkipSkillShortPath(file.shortPath)));

  return [
    ...skillFiles,
    ...collectLangDirFiles(assets, SKILLS_TARGET_KINDS),
    ...collectSharedDirFiles(assets, SKILLS_TARGET_KINDS),
  ];
}

/** routes 声明参与 skills 指纹：仅改路由不改文件内容时也必须触发重装 */
function collectRoutesFingerprintInput(assets: Assets): unknown {
  const routes = [...assets.langDirAssets, ...assets.sharedAssets].flatMap((entry) =>
    entry.routes.map((route) => ({ dir: entry.dir, source: route.source, target: route.target })),
  );
  routes.sort((a, b) => `${a.dir}/${a.source}`.localeCompare(`${b.dir}/${b.source}`));
  return routes;
}

/** 专用步骤（commands / agents）类别的语言目录资产 */
function collectDedicatedFiles(assets: Assets, name: 'agents' | 'commands'): AssetFile[] {
  return assets.langDirAssets
    .filter((asset) => {
      try {
        const parsed = parseDirTarget(asset.target);
        return parsed.kind === 'dedicated' && parsed.name === name;
      } catch {
        return false;
      }
    })
    .flatMap((asset) => asset.files);
}

/** rules 类别：`rules/` 及其子目录（当前资产为空，保留以对齐安装语义） */
function collectRuleFiles(assets: Assets): AssetFile[] {
  return assets.langDirAssets
    .filter((asset) => asset.dir.startsWith('rules/'))
    .flatMap((asset) => asset.files);
}

/**
 * hooks 类别的模板源。
 * `sharedFiles` 声明的单文件（当前为 hooks.json）与 shared 直读路径两个候选都收集、按 fullPath 去重。
 */
function collectHooksTemplateFiles(assets: Assets): AssetFile[] {
  const candidates: AssetFile[] = [
    ...assets.sharedFileAssets,
    { shortPath: 'hooks.json', fullPath: getHooksJsonSrc() },
  ];
  const seen = new Set<string>();
  return candidates.filter((file) => {
    if (seen.has(file.fullPath)) return false;
    seen.add(file.fullPath);
    return true;
  });
}

/**
 * 对文件集合与改写输入求 sha256。
 * 缺失的可选声明文件以存在位参与哈希 —— 只比内容无法区分「声明了但不存在」与「未声明」。
 */
async function hashAssetFiles(files: AssetFile[], extra: unknown): Promise<string> {
  const hash = createHash('sha256');
  hash.update(JSON.stringify(extra ?? null));

  const sorted = [...files].sort((a, b) => a.shortPath.localeCompare(b.shortPath));
  for (const file of sorted) {
    hash.update('\u0000');
    hash.update(file.shortPath);
    const exists = await fileExists(file.fullPath);
    hash.update(exists ? '\u0001' : '\u0000');
    if (exists) {
      hash.update(await readFile(file.fullPath));
    }
  }

  return hash.digest('hex').slice(0, 16);
}

/** 单个平台下各类资产的源指纹 */
export type AssetFingerprints = Record<PolarisAssetKind, string>;

/**
 * 计算某平台下各资产类别的源指纹。
 * @param assets 语言资产清单（`readAssets(lang)` 的结果）
 * @param platform 目标平台（布局与工具名映射参与哈希）
 * @param config 项目 config，模型槽位参与 agents 指纹
 * @param scope 安装作用域，影响 hooks command 的落盘写法
 */
export async function computeAssetFingerprints(
  assets: Assets,
  platform: Platform,
  config: ProjectPolarisConfig | null,
  scope: InstallScope,
): Promise<AssetFingerprints> {
  const configWithChallenger = config as (ProjectPolarisConfig & { challenger?: unknown }) | null;

  return {
    skills: await hashAssetFiles(collectSkillsStepFiles(assets), {
      skillsLayout: platform.skillsLayout,
      toolUsage: toolUsageFingerprintInput(platform.id),
      routes: collectRoutesFingerprintInput(assets),
    }),
    commands: await hashAssetFiles(collectDedicatedFiles(assets, 'commands'), {
      skillsLayout: platform.skillsLayout,
      commandLayout: getCommandLayout(platform),
      toolUsage: toolUsageFingerprintInput(platform.id),
    }),
    agents: await hashAssetFiles(collectDedicatedFiles(assets, 'agents'), {
      agentTools: agentToolsFingerprintInput(platform.id),
      model: config?.model ?? null,
      challenger: configWithChallenger?.challenger ?? null,
    }),
    rules: await hashAssetFiles(collectRuleFiles(assets), {
      rulesFormat: platform.rulesFormat ?? 'md',
    }),
    hooks: await hashAssetFiles(collectHooksTemplateFiles(assets), {
      hookFormat: platform.hookFormat ?? null,
      platformId: platform.id,
      scope,
    }),
  };
}
