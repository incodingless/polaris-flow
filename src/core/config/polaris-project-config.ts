/**
 * `.polaris/config.yaml` 的类型定义与读写逻辑。
 * 供 init、hooks、CLI 统一 load / save / patch。
 */
import path from 'path';
import { readFile } from 'fs/promises';
import { parse as parseYaml } from 'yaml';

import { fileExists } from '../../utils/file-system.js';
import { localIso } from '../../utils/time.js';
import { getPolarisConfigPath, getPolarisDir, type InstallScope } from '../assets/polaris-paths.js';
import { HarnessType, Platform, HostForm } from '../platform/platforms.js';
import { LANGUAGES } from '../domain/languages.js';
import os from 'os';

export { getPolarisConfigPath } from '../assets/polaris-paths.js';
export type { InstallScope } from '../assets/polaris-paths.js';

/** 上下文压缩开关，可选值: off-不压缩 | beta-压缩 */
export type ContextCompression = 'off' | 'beta';
/** 自动过渡，可选值: auto-自动过渡 | off-手动过渡 */
export type AutoTransition = 'auto' | 'off';
/**
 * 任务阶段。
 *
 * **刻意退化为 `string`，不再手写联合**（D16）：这里曾列 `idle | specify | ... | string`，
 * 末尾的 `| string` 让它形同虚设；更要紧的是它是**第二处枚举** —— 5 类 kind 的阶段序列
 * 各不相同，一个联合类型表达不了，而写在这里就必然与阶段表漂移。
 *
 * 合法值的唯一真相是 `src/core/config/task-kind-layout.ts` 的 `TASK_KIND_LAYOUTS[*].phases`
 * （TS 无法从常量派生字面量联合，所以枚举正确性由守卫测试承担：
 * `test/ts/task-kind-phases.test.ts`），写入时另由 `src/core/runtime/phase-validation.ts` 拦截。
 */
export type TaskPhase = string;

/** 语言清单唯一来源是 domain 层 `languages.ts`，此处仅引用并派生配置侧类型 */
export { LANGUAGES };

export const LANGUAGE_CODES = LANGUAGES.map((language) => language.id);
export type Languages = (typeof LANGUAGE_CODES)[number];

/**
 * 项目配置（`.polaris/config.yaml`），键位对齐 `assets/shared/templates/config.example.yaml`。
 * 模板没有的键不在此声明（config.review_mode / build_mode / phase / models / plugins
 * 均为旧设计残留，已于 2026-12-23 清除；review_mode / build_mode 的真身在任务 state）。
 */
export type ProjectPolarisConfig = {
  language: Languages;
  /** 安装时间（ISO 字符串；normalize 缺失时回填） */
  create_time: string | Date;
  platforms: Platform[];
  scope: InstallScope;
  main_repo_root: string;
  /** 插件根 `.<platform>/skills/polaris`（init 按首平台写入；resolveSkillNameSeparator 消费） */
  plugin_root: string;
  kind: string;
  /** 布局配置（对齐 config.example.yaml `layout` 段；kebab 键经 flattenKebabKeys 归一为 snake） */
  layout?: PolarisLayoutConfig;
  auto_transition?: AutoTransition;
  context_compression?: ContextCompression;
  /**
   * 宿主形态（`ide` | `cli`）。缺省 = 未声明 → 压缩提示降级为双形式。
   * 语义与消费见 `docs/specs/2026-09-22-context-boundary-and-compaction-design.md` §5.6.3。
   */
  host_form?: HostForm;
  model?: PolarisModelConfig;
  scorer?: PolarisScorerConfig;
  thresholds?: PolarisThresholds;
  triage?: PolarisTriageConfig;
  tiers?: Record<string, { path: string[] }>;
  deepread?: PolarisDeepreadConfig;
  constitution?: PolarisConstitutionConfig;
  /** 需求命名规则（config.example.yaml `req_naming` 段） */
  req_naming?: PolarisReqNamingConfig;
  /** 构建 / 测试执行配置（config.example.yaml `test` 段；verify 技能消费，执行期只读 H16） */
  test?: PolarisTestConfig;
};

/** 布局配置（config.example.yaml `layout` 段） */
export type PolarisLayoutConfig = {
  /** 工作树容器（项目内目录，每个任务的工作树是其下一个子目录） */
  worktree_dir?: string;
  /** openspec 目录 */
  openspec?: string;
  /** 任务目录 */
  tasks?: { root?: string; draft?: string };
  /** 文档目录（root / prd / prototype / architecture / design / testcases / bugfix / refactoring） */
  docs?: Record<string, string>;
};

/** 模型槽位配置（四角色） */
export type PolarisModelSlots = {
  propose?: string;
  code?: string;
  review?: string;
  challenger?: string;
};

/** 模型槽位名（四值，唯一合法 role） */
export type PolarisModelRole = keyof PolarisModelSlots;

/**
 * 模型配置（做法 B-严格）：模型名天然是平台私有的，不存在「跨平台全局默认模型名」。
 * 每个平台在 `platforms.<platformId>` 下**显式声明**所需槽位；某平台某槽位未声明时
 * 解析为 `inherit`（跟随宿主当前模型）。无 `default` 兜底 —— 保留 default 会诱导用户
 * 把主平台模型名塞进去，重蹈「claude 拿到 trae-cn 模型名」覆辙。
 */
export type PolarisModelConfig = {
  /** 平台映射：key = platforms 中的平台 id（与 PLATFORMS[].id 对齐），值只声明该平台启用的槽位 */
  platforms?: Record<string, Partial<PolarisModelSlots>>;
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

/** 需求命名规则（config.example.yaml `req_naming` 段） */
export type PolarisReqNamingConfig = {
  /** 前缀规则：derived-从需求派生 | fixed-固定模式 | manual-人工指定 */
  prefix_rule?: string;
  /** 固定前缀模式（仅 fixed 使用；占位符运行时求解） */
  prefix_pattern?: string;
  /** 命名冲突处置策略 */
  conflict_policy?: string;
};

/** 构建 / 测试命令槽（config.example.yaml `test.commands` 的五个槽位名） */
export type PolarisTestCommandSlot = 'build' | 'unit' | 'contract' | 'integration' | 'smoke';

/** 构建 / 测试执行配置（config.example.yaml `test` 段；verify 技能消费，执行期只读 H16） */
export type PolarisTestConfig = {
  /** 命令槽；留空 = 该槽不可用，verify 走探测回路 */
  commands?: Partial<Record<PolarisTestCommandSlot, string>>;
  /** 来源标记：probed-探测 | confirmed-确认回路固化 | corrected-人工修正 */
  source?: string;
  /** 固化时间（程序写入） */
  confirmed_at?: string;
  /** 超时（秒），按槽位覆盖 */
  timeout?: Partial<Record<PolarisTestCommandSlot, number>>;
  /** 失败测试处置：retry_and_mark | fail_on_flake | retry_once */
  flaky_policy?: string;
  /** 探测不到测试入口的处置：by_mode | block | pass（只作用于测试槽） */
  no_framework_policy?: string;
  /** 基线红名单来源（项目 CI 本身有红时启用） */
  baseline?: { command?: string; file?: string };
};

export interface GlobalPolarisConfig {
  create_time?: string | Date;
  version: string;
  dashboard_port: number;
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
  if (!config.create_time) {
    config.create_time = localIso();
  }

  return config;
}

/**
 * 递归把对象键从 kebab-case 转为 snake_case（已是 snake/camel 则保留）。
 *
 * 例外：`platforms` 键的**子键**不转 —— 那层是平台 id（如 `trae-cn`），是数据值而非 kebab 命名的字段；
 * 转了会导致 `model.platforms.trae-cn` 与 `PLATFORMS[].id`（仍带横杠）对不上。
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
    if (key === 'platforms') {
      // 平台 id 层：原样保留（平台 id 如 `trae-cn` 是数据值，横杠不能转）
      out[key] = child;
      continue;
    }
    const normalized = key.includes('-') ? key.replace(/-/g, '_') : key;
    out[normalized] = flattenKebabKeys(child);
  }
  return out;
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

/**
 * 解析 agent 模型
 * <pre>
 * # 模型配置（做法 B-严格：各平台显式声明，无跨平台默认）
 * ```yaml
 * model:
 *   platforms:
 *     trae-cn:
 *       propose: GLM5.3
 *       code: Doubao-Seed-2.1-Pro
 *       review: DeepSeek-V4-Flash
 *       challenger: DeepSeek-V4-Pro
 *     claude:
 *       propose: claude-sonnet-4
 *       code: claude-sonnet-4
 *       review: claude-haiku-4
 *       challenger: claude-opus-4
 * ```
 * </pre>
 * 解析优先级：`platforms.<platformId>.<role>` → `inherit`（跟随宿主当前模型）。
 * `role` 非法、或缺省平台、或该平台未声明该槽位，一律 `inherit`。
 * @param config 配置
 * @param role 模型角色（propose | code | review | challenger）
 * @param platformId 平台 id（对应 config.platforms 中的 id）
 * @returns 模型名
 */
export function resolveAgentModel(
  config: ProjectPolarisConfig | null | undefined,
  role: string,
  platformId?: string | null | undefined,
): string {
  const model = config?.model;

  // role 非法 → inherit
  const isKnownRole =
    role === 'propose' || role === 'code' || role === 'review' || role === 'challenger';
  if (!isKnownRole) {
    return 'inherit';
  }

  // 无平台 → inherit（模型名平台私有，缺平台无从解析）
  const pid = platformId?.trim();
  if (!pid) {
    return 'inherit';
  }

  const slot = role as PolarisModelRole;
  const platformModel = model?.platforms?.[pid]?.[slot]?.trim();
  return platformModel ?? 'inherit';
}

/**
 * 评审 agent 注入用 model：`platforms.<platformId>.challenger` → `platforms.<platformId>.review`
 * → `inherit`。供 SessionStart 给 review agent 注入。
 */
export function resolveReviewAgentModel(
  config: ProjectPolarisConfig | null | undefined,
  platformId?: string | null | undefined,
): string {
  const slotChallenger = resolveAgentModel(config, 'challenger', platformId);
  if (slotChallenger && slotChallenger !== 'inherit') return slotChallenger;
  return resolveAgentModel(config, 'review', platformId);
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
