/**
 * 支持的 AI 编码平台定义（skillsDir、rules、hooks、skillsLayout、supportsSubagent）与平台/插件路径助手。
 * 对齐 OpenSpec AI_TOOLS 配置思路；不写盘，仅提供元数据与路径辅助函数。
 */
import path from 'path';
import os from 'os';
import type { InstallScope } from '../assets/polaris-paths.js';
import { POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';

/** polaris 插件根下的公共子目录名 */
export const PLUGIN_SUBDIR_NAMES = [
  'hooks',
  'templates',
  'adapters',
  'policies',
  'scorers',
] as const;

/** 平台配置根下始终创建的目录名 */
export const PLATFORM_ROOT_DIR_NAMES = ['skills', 'commands', 'agents'] as const;

/** 技能目录布局：nested 嵌套进 polaris；flat 子 skill 扁平为 polaris-<family>-<skill>（如 Trae） */
export type SkillsLayout = 'nested' | 'flat';

/**
 * 命令目录布局。与 `SkillsLayout` **互相独立**；落盘路径、`{{CMD_SPR}}`、`{{CMD_NS}}`
 * 三者都由同一个值决定，避免「布局 nested、命令名却按 flat 展开」这类非法组合。
 * - `nested`：`<contextDir>/commands/psfl/<相对路径>`，命令名 = 相对路径的 `/` → `:`
 *   （如 `commands/psfl/coding/normal.md` → `/psfl:coding:normal`，Claude Code / Qoder）
 * - `flat`：`<contextDir>/commands/psfl-<相对路径，/ → ->.md`，命令名 = 文件名
 *   （如 `commands/psfl-coding-normal.md` → `/psfl-coding-normal`）
 * - `namespaced-flat`：`<contextDir>/commands/psfl/<相对路径，/ → ->.md`，命令名仍是
 *   `/psfl:coding:normal`（如 `commands/psfl/coding-normal.md`）。分类压进文件名使
 *   `psfl/` 只留一层，命令名与 `nested` 一致；分类命名空间由 frontmatter 的 `name`
 *   带回来（`{{CMD_NS}}` → `coding:`，落盘为 `name: coding:normal`）。
 *
 * 平台依据：
 * - `flat` 仅用于 **Cursor**：官方行为是 **CLI 只读 `.cursor/commands/` 顶层的 `.md`、
 *   跳过全部子目录**（IDE 才递归扫描），多一层命名空间目录 CLI 就读不到；命名空间改由
 *   `psfl-` 文件名前缀承担（与 OpenSpec 的 `opsx-*.md` 同构）。
 * - `namespaced-flat` 仅用于 **Trae / Trae-CN**：命令文件需落在 `commands/psfl/` 下、
 *   但不建子目录；命令名由 frontmatter 的 `command_prefix` + `name` 推导，故用
 *   `{{CMD_NS}}` 在 `name` 里补回被文件名压平的分类层级。`command_prefix` 恒为 `psfl`。
 */
export type CommandLayout = 'nested' | 'flat' | 'namespaced-flat';

/**
 * 宿主形态。同一平台在 IDE 与 CLI 下的**上下文压缩入口不同**（如 Trae：IDE 点面板按钮、CLI 输入 `/compact`），
 * 故压缩提示须按形态分派。缺省（未声明）= 未知，消费方降级为双形式提示。
 */
export type HostForm = 'ide' | 'cli';

/**
 * 上下文压缩动作，按宿主形态分列。
 *
 * 取值是**给用户看的操作描述**（如「点击上下文面板上的『压缩』按钮」「输入 `/compact`」），
 * 不是可执行命令 —— 现有五个平台都没有把压缩暴露给 agent 程序化调用。
 * 依据见 `docs/specs/2026-09-22-context-boundary-and-compaction-design.md` §5.6.1。
 */
export type CompressionAction = {
  ide?: string;
  cli?: string;
};

/** 平台元数据：探测路径、skills/rules/hooks 能力与布局 */
export interface Platform {
  id: string;
  name: string;
  contextDir: string;
  globalContextDir: string;
  skillsDir: string;
  commandsDir: string;
  agentsDir: string;
  /** 规则子目录，相对 rulesBaseDir；不支持则省略 */
  rulesDir: string;
  /** 规则文件格式 */
  rulesFormat?: 'md' | 'mdc';

  /** 技能安装布局，默认 nested */
  skillsLayout: SkillsLayout;
  /** 命令安装布局，默认 nested；与 skillsLayout 互相独立 */
  commandLayout?: CommandLayout;
  /** 是否支持 PreToolUse hooks */
  supportsHooks?: boolean;
  /**
   * 是否支持派发独立 subagent（与 platform-probe.md 能力列同源）。
   * false → SessionStart / probe 记 platform_degradation=inline。
   */
  supportsSubagent: boolean;
  /**
   * 上下文压缩动作（按宿主形态）。用于技能衔接提示语。
   * 改本表须同步 `docs/specs/2026-09-22-context-boundary-and-compaction-design.md` §5.6.1。
   */
  compressionAction: CompressionAction;
  hooksConfigFile: string;
  /** Hook 配置写入格式 */
  hookFormat?: 'claude-code' | 'trae' | 'trae-cn';
  /**
   * 本机是否已安装该平台的探测路径。
   * 相对路径相对用户主目录（如 `.claude`）；绝对路径原样使用。
   * 另会探测项目内 `contextDir` 是否已存在。
   */
  detectionPaths?: string[];
  /**
   * 传给 OpenSpec CLI `--tools` 的工具 id（≠ polaris platform id）。
   * 落盘目录以 `contextDir` / `skillsDir` / `commandsDir` 为准；若与 OpenSpec 原生目录不同，init 后会迁入平台目录。
   */
  openspecToolId: string;
  /**
   * 规范工具名（资产 frontmatter，Trae 风格）→ 该平台实际工具名；未列出的名保持原样。
   */
  agentToolMap: Record<string, string>;
}

/**
 * Trae / Trae-CN：资产规范名
 * 工具名列表
 * Read	读取文件或目录。
 * Edit	编辑或删除文件。
 * Write 创建或覆写文件。
 * Delete	删除文件
 * Glob	按文件名模式搜索文件。
 * Grep	按内容正则搜索。
 * Bash	运行终端命令。
 * SearchCodebase	搜索代码库。
 * Skill 调用 Skill。
 * TodoWrite 管理任务清单。
 * WebFetch	抓取网页内容。
 * WebSearch	在网络上搜索。
 * LSP 通过 Language Server 检查语法问题。
 * MCP 限定调用某个 MCP Server 下的指定工具，需配合 mcpServers 字段一起使用，例如 mcp__github__get_issue（限定调用 GitHub MCP 中的 get_issue 工具）。
 */
const TRAE_AGENT_TOOL_MAP: Record<string, string> = {
  Read: 'Read',
  Write: 'Write',
  Delete: 'Delete',
  Edit: 'Edit',
  Glob: 'Glob',
  Grep: 'Grep',
  Bash: 'Bash',
  Skill: 'Skill',
  WebFetch: 'WebFetch',
  WebSearch: 'WebSearch',
  LSP: 'LSP',
  MCP: 'MCP',
  Ask: 'AskUserQuestion',
};

/** Claude Code agent tools allowlist 名 */
const CLAUDE_AGENT_TOOL_MAP: Record<string, string> = {
  Read: 'read',
  Write: 'write',
  Delete: 'delete',
  Edit: 'edit',
  Glob: 'glob',
  Grep: 'grep',
  Bash: 'bash',
  Skill: 'use_skill',
  TodoWrite: 'manage_todo',
  WebFetch: 'web_fetch',
  WebSearch: 'web_search',
  LSP: '',
  MCP: 'mcp_call',
  Ask: 'ask_user_question',
};

/** Cursor agent tools allowlist 名 */
const CURSOR_AGENT_TOOL_MAP: Record<string, string> = {
  Read: 'Read',
  Write: 'Write',
  Delete: 'Delete',
  Edit: 'Edit',
  Glob: 'Glob',
  Grep: 'Grep',
  Bash: 'Bash',
  Skill: 'Skill',
  WebFetch: 'WebFetch',
  WebSearch: 'WebSearch',
  LSP: 'LSP',
  MCP: 'MCP',
  Ask: 'AskUserQuestion',
};

/** 返回平台技能布局，缺省为 nested */
export function getSkillsLayout(platform: Platform): SkillsLayout {
  return platform.skillsLayout ?? 'nested';
}

/** 返回平台命令布局，缺省为 nested */
export function getCommandLayout(platform: Platform): CommandLayout {
  return platform.commandLayout ?? 'nested';
}

/**
 * 返回平台上下文目录（project→项目/.platform，global→~/.platform）
 * @param platform 平台
 * @param scope 安装作用域
 * @param projectRoot 项目根目录
 * @returns 平台上下文目录（project→项目/.platform，global→~/.platform）
 */
export function getPlatformContextDir(
  platform: Platform,
  scope: InstallScope = 'project',
  projectRoot: string,
): string {
  return scope === 'global'
    ? path.join(os.homedir(), platform.globalContextDir)
    : path.join(projectRoot, platform.contextDir);
}

/**
 * 返回平台技能目录（project→项目/skills，global→~/.platform/.skills）
 * @param platform 平台
 * @param scope 安装作用域
 * @param projectRoot 项目根目录
 * @returns 平台技能目录（project→项目/skills，global→~/.platform/.skills）
 */
export function getPlatformSkillsDir(
  platform: Platform,
  scope: InstallScope = 'project',
  projectRoot: string,
): string {
  return path.join(getPlatformContextDir(platform, scope, projectRoot), platform.skillsDir);
}

//---------------------------------
//     字符串版平台 / 插件路径
//---------------------------------

/** 规范化平台目录名（保证带前导点） */
function normalizePlatformDir(platform: string): string {
  const trimmed = platform.trim();
  if (!trimmed) {
    throw new Error('platform 不能为空');
  }
  return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
}

/**
 * 返回插件根相对路径：`.<platform>/skills/polaris`（写入 config.plugin_root）。
 */
export function getPluginRootRelPath(platform: string): string {
  return path.posix.join(normalizePlatformDir(platform), 'skills', POLARIS_PLUGIN_NAME);
}

/**
 * 返回插件根绝对路径：`<baseDir>/.<platform>/skills/polaris`。
 * `platform` 可为 `.trae` 或 `claude` 等。
 */
export function getPluginRoot(baseDir: string, platform: string): string {
  return path.join(baseDir, getPluginRootRelPath(platform));
}

/** 返回插件根下子目录（hooks / templates / adapters / policies / scorers） */
export function getPluginSubdir(pluginRoot: string, name: string): string {
  return path.join(pluginRoot, name);
}

/** 返回平台配置根绝对路径：`<baseDir>/.<platform>` */
export function getPlatformRoot(baseDir: string, platform: string): string {
  return path.join(baseDir, normalizePlatformDir(platform));
}

/** 返回平台 `skills` 目录 */
export function getPlatformSkillsPath(baseDir: string, platform: string): string {
  return path.join(getPlatformRoot(baseDir, platform), 'skills');
}

/** 返回平台 `commands` 目录 */
export function getPlatformCommandsPath(baseDir: string, platform: string): string {
  return path.join(getPlatformRoot(baseDir, platform), 'commands');
}

/** 返回平台 `agents` 目录 */
export function getPlatformAgentsPath(baseDir: string, platform: string): string {
  return path.join(getPlatformRoot(baseDir, platform), 'agents');
}

/** 返回平台 rules 目录（默认 `rules`） */
export function getPlatformRulesPath(
  baseDir: string,
  platform: string,
  rulesDir: string = 'rules',
): string {
  return path.join(getPlatformRoot(baseDir, platform), rulesDir);
}

export type HarnessType = 'rules' | 'skills' | 'commands' | 'agents' | 'hooks';

export enum HarnessTypes {
  Rules = 'rules',
  Skills = 'skills',
  Commands = 'commands',
  Agents = 'agents',
  Hooks = 'hooks',
}

/** 已注册平台列表（claude / cursor / trae 等） */
export const PLATFORMS: Platform[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    contextDir: '.claude',
    globalContextDir: '.claude',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    rulesFormat: 'md',
    skillsLayout: 'nested',
    supportsHooks: true,
    supportsSubagent: true,
    /** Claude Code 的 IDE 与 CLI 是同一套宿主，压缩入口一致 */
    compressionAction: {
      ide: '输入 /compact（可带焦点，如 /compact focus on X）',
      cli: '输入 /compact（可带焦点，如 /compact focus on X）',
    },
    /** project/global 实际文件由 hooks.ts 按 scope 选择 settings.local.json / settings.json */
    hooksConfigFile: 'settings.local.json',
    hookFormat: 'claude-code',
    /** 相对用户主目录：本机已安装 Claude Code 时通常存在 */
    detectionPaths: ['.claude'],
    openspecToolId: 'claude',
    agentToolMap: CLAUDE_AGENT_TOOL_MAP,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    contextDir: '.cursor',
    globalContextDir: '.cursor',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    rulesFormat: 'mdc',
    skillsLayout: 'nested',
    /** Cursor CLI 只读 `.cursor/commands/` 顶层 `.md`、跳过全部子目录 → 命令必须扁平落盘 */
    commandLayout: 'flat',
    supportsHooks: true,
    supportsSubagent: true,
    /** Cursor 的 IDE 与 CLI 压缩入口一致 */
    compressionAction: {
      ide: '输入 /summarize',
      cli: '输入 /summarize',
    },
    /** project/global 实际文件由 hooks.ts 按 scope 选择 settings.local.json / settings.json */
    hooksConfigFile: 'settings.local.json',
    hookFormat: 'claude-code',
    detectionPaths: ['.cursor'],
    openspecToolId: 'cursor',
    agentToolMap: CURSOR_AGENT_TOOL_MAP,
  },
  {
    id: 'trae',
    name: 'Trae',
    contextDir: '.trae',
    globalContextDir: '.trae',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    rulesFormat: 'md',
    skillsLayout: 'flat',
    /** 技能 flat、命令 namespaced-flat：落 `commands/psfl/` 一层，分类由 `name` 的 {{CMD_NS}} 补回 */
    commandLayout: 'namespaced-flat',
    supportsHooks: true,
    supportsSubagent: true,
    /** Trae IDE 的面板压缩按钮仅 SOLO Agent 可用；CLI 走斜杠命令 */
    compressionAction: {
      ide: '手动点击 “压缩”按钮',
      cli: '输入 /compact',
    },
    hooksConfigFile: 'hooks.json',
    hookFormat: 'claude-code',
    detectionPaths: ['.trae'],
    openspecToolId: 'trae',
    agentToolMap: TRAE_AGENT_TOOL_MAP,
  },
  {
    id: 'trae-cn',
    name: 'Trae-CN',
    contextDir: '.trae',
    globalContextDir: '.trae-cn',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    rulesFormat: 'md',
    skillsLayout: 'flat',
    /** 与 trae 同源（国内版）：命令同为 namespaced-flat */
    commandLayout: 'namespaced-flat',
    supportsHooks: true,
    supportsSubagent: true,
    /** 与 trae 同源（国内版） */
    compressionAction: {
      ide: '手动点击 “压缩”按钮',
      cli: '输入 /compact',
    },
    hooksConfigFile: 'hooks.json',
    hookFormat: 'trae',
    detectionPaths: ['.trae-cn'],
    openspecToolId: 'trae',
    agentToolMap: TRAE_AGENT_TOOL_MAP,
  },
  {
    id: 'qoder',
    name: 'Qoder',
    contextDir: '.qoder',
    globalContextDir: '.qoder',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    rulesFormat: 'md',
    skillsLayout: 'nested',
    supportsHooks: false,
    /** 宿主强制无独立 subagent，probe / SessionStart 记 inline */
    supportsSubagent: false,
    /** 压缩按钮在用量超过 40% 时才可用；对话早期与生成中禁用 */
    compressionAction: {
      ide: '点击 Smart Context Control 的「压缩当前会话」按钮',
      cli: '输入 /compact',
    },
    hooksConfigFile: 'settings.json',
    hookFormat: 'claude-code',
    detectionPaths: ['.qoder'],
    openspecToolId: 'qoder',
    agentToolMap: {},
  },
];

/** SessionStart / probe 用的平台级退化结论 */
export type PlatformDegradation = null | 'inline' | 'unsupported';

/** 平台 subagent 能力解析结果 */
export type SubagentCapability = {
  supportsSubagent: boolean;
  platformDegradation: PlatformDegradation;
};

/**
 * 按 platformId 从 PLATFORMS 解析是否支持 subagent 及退化结论。
 * 未登记 → unsupported；已登记且 supportsSubagent=false → inline；支持 → degradation=null。
 */
export function resolveSubagentCapability(platformId: string): SubagentCapability {
  const id = platformId.trim();
  if (!id) {
    return { supportsSubagent: false, platformDegradation: 'unsupported' };
  }
  const platform = PLATFORMS.find((p) => p.id === id);
  if (!platform) {
    return { supportsSubagent: false, platformDegradation: 'unsupported' };
  }
  if (!platform.supportsSubagent) {
    return { supportsSubagent: false, platformDegradation: 'inline' };
  }
  return { supportsSubagent: true, platformDegradation: null };
}

/**
 * 归一宿主形态原始值。只认 'ide' / 'cli'；其余（含空串、undefined、未知字符串）→ null。
 * 由 config 的 `host-form` 或未来的运行时探测提供。
 */
export function normalizeHostForm(raw: unknown): HostForm | null {
  return raw === 'ide' || raw === 'cli' ? raw : null;
}

/**
 * 解析某平台在某宿主形态下的**压缩操作描述**（给用户看的提示语片段）。
 *
 * - 形态已知 → 取该形态的动作；
 * - 形态未知（null）→ 返回两种形态描述的**合并**（「或」连接），即降级为双形式提示；
 *   两侧描述相同（如 Claude Code / Cursor）时去重，只留一条；
 * - 平台未登记或未声明动作 → 空串（消费方按「无提示」处理）。
 */
export function resolveCompressionAction(platformId: string, hostForm?: HostForm | null): string {
  const platform = PLATFORMS.find((p) => p.id === platformId.trim());
  const action = platform?.compressionAction;
  if (!action) {
    return '';
  }
  if (hostForm === 'ide') {
    return action.ide ?? action.cli ?? '';
  }
  if (hostForm === 'cli') {
    return action.cli ?? action.ide ?? '';
  }
  const parts = Array.from(new Set([action.ide, action.cli].filter((x): x is string => !!x)));
  return parts.join('；或 ');
}

/**
 * 会话宿主 → 结构化询问工具名。
 *
 * 与 `PLATFORMS` 是**两个集合**，不要合并：`PLATFORMS` 是 polaris 的**安装目标**（决定 skills /
 * commands / hooks 落盘位置、OpenSpec `--tools` id、superpowers `-a` 参数）；本表只回答「该宿主
 * 发结构化询问用哪个工具」。WorkBuddy / CodeBuddy 能运行 skills，但 polaris 不向它们安装资产，
 * 故不进 `PLATFORMS`——硬塞进去会带出一整套无法确认的安装元数据。
 *
 * 未登记的宿主（如 `qoder` 无原生结构化询问工具）返回空串，调用方直接走文本降级。
 */
const ASK_TOOL_NAME_BY_HOST: Record<string, string> = {
  claude: 'AskUserQuestion',
  cursor: 'AskUserQuestion',
  trae: 'AskUserQuestion',
  'trae-cn': 'AskUserQuestion',
  codebuddy: 'AskUserQuestion',
  workbuddy: 'AskUserQuestion',
};

/**
 * 解析某宿主的询问工具名，供 SessionStart 注入 `ASK_TOOL_NAME`（skills 只读该变量，不自行查表）。
 * @param platformId 宿主 id（即 `PLATFORM_ID`）
 * @returns 工具名；空串 = 该宿主无原生结构化询问工具或未登记，调用方直接文本降级
 */
export function resolveAskToolName(platformId: string): string {
  return ASK_TOOL_NAME_BY_HOST[platformId.trim()] ?? '';
}
