/**
 * `.polaris/config.yaml` 的类型定义与读写逻辑。
 * 供 init、hooks、CLI 统一 load / save / patch。
 */
import path from 'path';
import { writeFile, readFile } from 'fs/promises';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

import { fileExists, ensureDir } from '../../utils/file-system.js';
import { localIso } from '../../utils/time.js';
import { getPolarisConfigPath, getPolarisDir, type InstallScope } from '../assets/polaris-paths.js';
import { HarnessType, Platform, HostForm } from '../platform/platforms.js';
import os from 'os';

export { getPolarisConfigPath } from '../assets/polaris-paths.js';
export type { InstallScope } from '../assets/polaris-paths.js';

/** 上下文压缩开关，可选值: off-不压缩 | beta-压缩 */
export type ContextCompression = 'off' | 'beta';
/** 审查模式，可选值: off-不审查 | standard-标准审查 | thorough-彻底审查 */
export type ReviewMode = 'off' | 'standard' | 'thorough';
/** 隔离模式，可选值: worktree-工作树隔离 | branch-分支隔离 */
export type IsolationMode = 'worktree' | 'branch';
/** 验证模式，可选值: light-轻量验证 | heavy-重量验证 */
export type VerifyMode = 'light' | 'heavy';
/** 自动过渡，可选值: auto-自动过渡 | off-手动过渡 */
export type AutoTransition = 'auto' | 'off';
/** 开发模式，可选值: tdd-测试驱动开发 | none-非测试驱动开发 */
export type BuildMode = 'tdd' | 'none';
/** 工作流类型，可选值: sdd | tweak | bugfix | strict（sdd / bugfix 为历史值） */
export type WorkflowType = 'sdd' | 'tweak' | 'bugfix' | 'strict';
/**
 * 任务阶段。
 *
 * **刻意退化为 `string`，不再手写联合**（D16）：这里曾列 `idle | specify | ... | string`，
 * 末尾的 `| string` 让它形同虚设；更要紧的是它是**第二处枚举** —— 5 类 kind 的阶段序列
 * 各不相同，一个联合类型表达不了，而写在这里就必然与阶段表漂移。
 *
 * 合法值的唯一真相是 `src/core/config/task-kind-layout.ts` 的 `TASK_KIND_LAYOUTS[*].phases`
 * （TS 无法从常量派生字面量联合，所以枚举正确性由守卫测试承担：
 * `test/ts/task-kind-phases.test.ts`），写入时另由 `src/core/hooks/phase-validation.ts` 拦截。
 */
export type TaskPhase = string;

/** 语言, 可选值: en-英文 | zh-中文 */

export type Language = {
  code: string;
  name: string;
};

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文' },
] as const;

export const LANGUAGE_CODES = LANGUAGES.map((language) => language.code);
export type Languages = (typeof LANGUAGE_CODES)[number];

/** init 写入 config 时的可选平台字段 */
export type ProjectPolarisConfig = {
  language: Languages;
  install_time: Date;
  platforms: Platform[];
  scope: InstallScope;
  main_repo_root: string;
  plugin_root: string;
  worktree_dir: string;
  kind: string;
  plugins?: Record<string, string | number>;
  workflow?: WorkflowType;
  phase?: TaskPhase;
  auto_transition?: AutoTransition;
  context_compression?: ContextCompression;
  /**
   * 宿主形态（`ide` | `cli`）。缺省 = 未声明 → 压缩提示降级为双形式。
   * 语义与消费见 `docs/specs/2026-09-22-context-boundary-and-compaction-design.md` §5.6.3。
   */
  host_form?: HostForm;
  review_mode?: ReviewMode;
  build_mode?: BuildMode;
  models?: PolarisModelSlots;
  model?: { propose: string; code: string; review: string; challenger: string; default: string };
  scorer?: PolarisScorerConfig;
  thresholds?: PolarisThresholds;
  triage?: PolarisTriageConfig;
  tiers?: Record<string, { path: string[] }>;
  deepread?: PolarisDeepreadConfig;
  constitution?: PolarisConstitutionConfig;
};

/** 模型槽位配置 */
export type PolarisModelSlots = {
  propose?: string;
  code?: string;
  review?: string;
  challenger?: string;
};

/** 评分权重等 */
export type PolarisScorerConfig = {
  model?: string;
  weights?: Record<string, number>;
};

/** 阈值 */
export type PolarisThresholds = {
  solo?: { warn_below?: number };
  team?: { block_below?: number };
};

/** triage 配置 */
export type PolarisTriageConfig = {
  mechanical_script?: string;
  sensitive_keywords_file?: string;
  default_tier_when_unclear?: string;
};

/** deepread 配置 */
export type PolarisDeepreadConfig = {
  default_action?: string;
  template_path?: string;
  output_dir?: string;
  token_threshold?: number;
};

/** 宪法配置 */
export type PolarisConstitutionConfig = {
  required?: boolean;
  path?: string;
};

export interface GlobalPolarisConfig {
  install_time?: string | Date;
  version: string;
  dashboard_port: number;
}

/**
 * 生成 init 阶段的默认配置（最小集，保持既有落盘格式）
 * @param language
 * @param options
 * @returns
 */
export function createDefaultProjectPolarisConfig(
  language: Languages,
  platforms: Platform[],
  scope: InstallScope,
  main_repo_root: string,
  plugin_root: string,
  worktree_dir: string,
  kind: string,
): ProjectPolarisConfig {
  return {
    language: language ?? 'zh',
    install_time: new Date(),
    platforms: platforms,
    scope: scope,
    main_repo_root: main_repo_root,
    plugin_root: plugin_root,
    worktree_dir: worktree_dir,
    kind: kind,
  };
}

/** 将 init 最小配置格式化为带分区注释的 YAML 文本 */
function formatPolarisConfigYaml(config: ProjectPolarisConfig): string {
  const lines = [
    '# 基础',
    `language: ${config.language ?? 'zh'}`,
    `install_time: '${config.install_time ?? localIso()}'`,
  ];

  if (config.platforms) {
    lines.push(`platforms: ${config.platforms.map((platform) => platform.name).join(',')}`);
  }
  if (config.scope) {
    lines.push(`scope: ${config.scope}`);
  }
  if (config.main_repo_root) {
    lines.push(`main_repo_root: ${config.main_repo_root}`);
  }
  if (config.plugin_root) {
    lines.push(`plugin_root: ${config.plugin_root}`);
  }

  lines.push(
    '',
    '# 工作流状态',
    `workflow: '${config.workflow ?? ''}'`,
    `phase: '${config.phase ?? ''}'`,
    `auto_transition: ${config.auto_transition ?? 'off'}`,
    '',
    '# 功能开关',
    '# context_compression: off | beta',
    `context_compression: ${config.context_compression ?? 'beta'}`,
    '# review_mode: off | standard | thorough',
    `review_mode: ${config.review_mode ?? 'off'}`,
    '# host_form: ide | cli（留空 = 未声明，压缩提示降级为双形式）',
    `host_form: '${config.host_form ?? ''}'`,
    '',
  );

  return lines.join('\n');
}

/**
 * 将 YAML 原始对象键归一为 snake_case，并回填 lang ↔ language。
 */
export function normalizePolarisConfig(raw: Record<string, unknown>): ProjectPolarisConfig {
  const flat = flattenKebabKeys(raw);
  const config = flat as ProjectPolarisConfig;

  if (!config.language) {
    config.language = 'zh' as Languages;
  }
  if (!config.install_time) {
    config.install_time = new Date();
  }

  return config;
}

/**
 * 递归把对象键从 kebab-case 转为 snake_case（已是 snake/camel 则保留）。
 */
function flattenKebabKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(flattenKebabKeys);
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.includes('-') ? key.replace(/-/g, '_') : key;
    out[normalized] = flattenKebabKeys(child);
  }
  return out;
}

/**
 * 深度合并 plain object（数组直接覆盖，不按元素合并）。
 */
function deepMerge<T extends Record<string, unknown>>(base: T, patch: Partial<T>): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const existing = result[key];
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      existing &&
      typeof existing === 'object' &&
      !Array.isArray(existing)
    ) {
      result[key] = deepMerge(
        existing as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

/** 若 config.yaml 不存在则写入默认配置 */
export async function writeProjectPolarisConfigIfMissing(
  projectPath: string,
  lang: Languages,
  platforms: Platform[],
  scope: InstallScope,
  main_repo_root: string,
  plugin_root: string,
  worktree_dir: string,
  kind: string,
): Promise<boolean> {
  await ensureDir(getPolarisDir(projectPath));

  const configPath = getPolarisConfigPath(projectPath);
  if (await fileExists(configPath)) {
    return false;
  }

  const config = createDefaultProjectPolarisConfig(
    lang,
    platforms,
    scope,
    main_repo_root,
    plugin_root,
    worktree_dir,
    kind,
  );
  await writeFile(configPath, formatPolarisConfigYaml(config), 'utf-8');
  return true;
}

/** 读取 `.polaris/config.yaml`；不存在或解析失败时返回 null */
export async function loadPolarisConfig(projectPath: string): Promise<ProjectPolarisConfig | null> {
  const configPath = getPolarisConfigPath(projectPath);
  if (!(await fileExists(configPath))) {
    return null;
  }

  try {
    const raw = await readFile(configPath, 'utf-8');
    const parsed = parseYaml(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return normalizePolarisConfig(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** 将配置整文件写回（YAML，无额外分区注释） */
export async function savePolarisConfig(
  projectPath: string,
  config: ProjectPolarisConfig,
): Promise<void> {
  await ensureDir(getPolarisDir(projectPath));
  const configPath = getPolarisConfigPath(projectPath);
  const text = stringifyYaml(config, { lineWidth: 0 });
  await writeFile(configPath, text.endsWith('\n') ? text : `${text}\n`, 'utf-8');
}

/** 读-合并-写：partial 深度合并到现有配置；文件不存在时以 partial 为底新建 */
export async function patchPolarisConfig(
  projectPath: string,
  partial: Partial<ProjectPolarisConfig>,
): Promise<ProjectPolarisConfig> {
  const existing = (await loadPolarisConfig(projectPath)) ?? {};
  const merged = deepMerge(
    existing as Record<string, unknown>,
    partial as Record<string, unknown>,
  ) as ProjectPolarisConfig;
  await savePolarisConfig(projectPath, merged);
  return merged;
}

/**
 * 解析 agent 模型
 * <pre>
 * # 模型配置
 * ```yaml
 * model:
 *   propose: GLM5.2
 *   code: Doubao-Seed-2.1-Pro
 *   review: DeepSeek-V4-Flash
 *   challenger: DeepSeek-V4-Pro
 *   default: GLM5.2
 * ```
 * </pre>
 * @param config 配置
 * @param type 模型类型
 * @returns 模型名
 */
export function resolveAgentModel(
  config: ProjectPolarisConfig | null | undefined,
  type: string,
): string {
  const defaultModel = config?.model?.default?.trim();
  const model = config?.model?.[type as keyof typeof config.model]?.trim();
  return model ?? defaultModel ?? 'inherit';
}

/**
 * 评审 agent 注入用 model：顶层 challenger.model → model.challenger → model.review → inherit。
 */
export function resolveReviewAgentModel(config: ProjectPolarisConfig | null | undefined): string {
  const raw = config as
    (ProjectPolarisConfig & { challenger?: { model?: string } }) | null | undefined;
  const topChallenger = raw?.challenger?.model?.trim();
  if (topChallenger) return topChallenger;
  const slotChallenger = config?.model?.challenger?.trim();
  if (slotChallenger) return slotChallenger;
  const review = config?.model?.review?.trim();
  if (review) return review;
  return 'inherit';
}

/** 返回宪法相对/绝对路径；缺省 openspec/memory/constitution.md */
export function getConstitutionPath(config: ProjectPolarisConfig | null | undefined): string {
  const fromConfig = config?.constitution?.path?.trim();
  if (fromConfig) return fromConfig;
  return 'openspec/memory/constitution.md';
}

export type PluginName = 'hooks' | 'templates' | 'adapters' | 'policies' | 'scorers';

export const POLARIS_PLUGIN_SUBDIR_NAMES: PluginName[] = [
  'hooks',
  'templates',
  'adapters',
  'policies',
  'scorers',
];

export function getProjectPluginSubdirSrc(pluginName: PluginName): string {
  return `assets/shared/${pluginName}`;
}

export function getProjectPluginSubdirDest(projectPath: string, pluginName: PluginName): string {
  return path.join(getPolarisDir(projectPath), 'skills', 'polaris', pluginName);
}

export function getContextDir(
  platform: Platform,
  scope: InstallScope,
  projectPath: string,
): string {
  if (scope === 'project') {
    return path.join(projectPath, platform.contextDir);
  } else {
    return path.join(os.homedir(), platform.globalContextDir);
  }
}

export function getHarnessDir(
  platform: Platform,
  scope: InstallScope,
  projectPath: string,
  harnessType: HarnessType,
): string {
  const contextDir = getContextDir(platform, scope, projectPath);
  switch (harnessType) {
    case 'skills':
      return path.join(contextDir, platform.skillsDir);
    case 'commands':
      return path.join(contextDir, platform.commandsDir);
    case 'agents':
      return path.join(contextDir, platform.agentsDir);
    case 'rules':
      return path.join(contextDir, platform.rulesDir);
    case 'hooks':
      return path.join(contextDir, platform.hooksConfigFile);
  }
}
