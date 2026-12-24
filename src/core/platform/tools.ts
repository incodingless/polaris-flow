/**
 * 统一工具注册表：各宿主的工具映射表（内联数据），以及安装期的解析函数。
 * 位置：`src/core/platform/`（平台相关知识统一放本目录；安装布局见同目录 `platforms.ts`）。
 *
 * 职责：回答「Polaris 统一工具 X 在宿主 H 上叫什么、怎么调、agent 白名单里怎么写」。
 * 消费方：`platform/agents.ts`（agent frontmatter 白名单翻译）、`update/fingerprint.ts`（指纹输入）、
 * `subagent/scan-agents.ts`（探测结果里的工具名归一）、`commands/runtime/session-start.ts`（会话注入询问工具名）、
 * `platforms.ts`（`supportsSubagent` 由本表的 `dispatch_subagent` 推导，D2 并入）。
 *
 * 只登记、不代理：Polaris 代码无法在当前会话里代调宿主工具，本表只提供按宿主算出来的数据。
 *
 * 本文件的映射表是各宿主工具名的唯一真相。宿主的工具清单文档只是参考资料、会更新，
 * 核实后把结论改进这里的表；本文件不得引用、不得指向任何文档路径。
 */
import type { HostForm } from './platforms.js';

/**
 * Polaris 统一工具名。技能、命令、policy、agent 源文件里只允许出现这些名字，不写宿主工具名。
 * 命名沿用 `task-type-mapping.md` 既有的 `read_file` 一列；新增判据 = 有技能或 agent 需要点名它。
 */
export const POLARIS_TOOLS = [
  'read_file',
  'write_file',
  'edit',
  'glob',
  'grep',
  'execute_command',
  'web_search',
  'web_fetch',
  'ask_user',
  'load_skill',
  'dispatch_subagent',
  'search_codebase',
  'list_dir',
] as const;

/** Polaris 统一工具名 */
export type PolarisTool = (typeof POLARIS_TOOLS)[number];

/**
 * 宿主上下文。
 * - `platformId`：即 `PLATFORMS[].id`
 * - `hostForm`：预留给「同一平台 IDE 与 CLI 工具清单不同」的场景，当前映射表不区分
 */
export type HostContext = {
  platformId: string;
  hostForm?: HostForm | null;
};

/**
 * 调用方式（四态）。
 * - `direct`：直接调用
 * - `deferred`：先用 `deferredVia.lookup` 查到，再用 `deferredVia.exec` 调用
 * - `unavailable`：宿主确实没有，应立即走降级
 * - `unknown`：没有登记信息，不应直接降级
 */
export type Invocation = 'direct' | 'deferred' | 'unavailable' | 'unknown';

/** 一个统一工具在一个宿主上的映射 */
export type ToolBinding = {
  /** 宿主工具名；`unknown` / `unavailable` 时为空串 */
  name: string;
  invocation: Invocation;
  /** `invocation=deferred` 时必填：先查 schema 的工具、再执行的工具 */
  deferredVia?: { lookup: string; exec: string };
};

/** 单个宿主的工具映射表；没登记的统一工具不出现 */
export type HostToolTable = Partial<Record<PolarisTool, ToolBinding>>;

/** Trae 的延迟调用机制：先用 `ToolSearch` 查到，再用 `DeferExecuteTool` 调用 */
const TRAE_DEFERRED_VIA = { lookup: 'ToolSearch', exec: 'DeferExecuteTool' } as const;

/** Trae / Trae-CN 工具映射表（同源，共用一张表） */
const TRAE_TOOL_TABLE: HostToolTable = {
  read_file: { name: 'Read', invocation: 'direct' },
  write_file: { name: 'Write', invocation: 'direct' },
  edit: { name: 'Edit', invocation: 'direct' },
  glob: { name: 'Glob', invocation: 'direct' },
  grep: { name: 'Grep', invocation: 'direct' },
  execute_command: { name: 'Shell', invocation: 'direct' },
  web_search: { name: 'WebSearch', invocation: 'deferred', deferredVia: TRAE_DEFERRED_VIA },
  web_fetch: { name: 'WebFetch', invocation: 'deferred', deferredVia: TRAE_DEFERRED_VIA },
  ask_user: { name: 'AskUserQuestion', invocation: 'direct' },
  load_skill: { name: 'Skill', invocation: 'direct' },
  dispatch_subagent: { name: 'Agent', invocation: 'direct' },
};

/** Cursor 的延迟调用机制：先用 `GetDynamicTools` 查到，再用 `CallDynamicTool` 调用 */
const CURSOR_DEFERRED_VIA = { lookup: 'GetDynamicTools', exec: 'CallDynamicTool' } as const;

/** Cursor 工具映射表 */
const CURSOR_TOOL_TABLE: HostToolTable = {
  read_file: { name: 'Read', invocation: 'direct' },
  write_file: { name: 'Write', invocation: 'direct' },
  edit: { name: 'StrReplace', invocation: 'direct' },
  glob: { name: 'Glob', invocation: 'direct' },
  grep: { name: 'Grep', invocation: 'direct' },
  execute_command: { name: 'Shell', invocation: 'direct' },
  web_search: { name: 'WebSearch', invocation: 'deferred', deferredVia: CURSOR_DEFERRED_VIA },
  web_fetch: { name: 'WebFetch', invocation: 'deferred', deferredVia: CURSOR_DEFERRED_VIA },
  ask_user: { name: 'AskQuestion', invocation: 'direct' },
  dispatch_subagent: { name: 'Task', invocation: 'deferred', deferredVia: CURSOR_DEFERRED_VIA },
};

/** Qoder 工具映射表：不支持子智能体（`dispatch_subagent` 记为不可用），也没有结构化询问工具 */
const QODER_TOOL_TABLE: HostToolTable = {
  ask_user: { name: '', invocation: 'unavailable' },
  dispatch_subagent: { name: '', invocation: 'unavailable' },
};

/**
 * 各宿主的工具映射表，键 = `PLATFORMS[].id`。
 * - claude：尚未登记，整列解析为 `unknown`
 * - WorkBuddy / CodeBuddy：暂不纳入安装目标，不进本表
 */
const HOST_TOOL_TABLES: Record<string, HostToolTable> = {
  trae: TRAE_TOOL_TABLE,
  'trae-cn': TRAE_TOOL_TABLE,
  cursor: CURSOR_TOOL_TABLE,
  qoder: QODER_TOOL_TABLE,
};

/** 未登记宿主、或宿主没登记该工具时的返回值 */
const UNKNOWN_BINDING: ToolBinding = { name: '', invocation: 'unknown' };

/** 工具用法占位符：源文件写 `{{TOOL:<统一工具名>}}`，安装期展开成「本宿主怎么调」 */
const TOOL_USAGE_PLACEHOLDER_RE = /\{\{TOOL:([^{}]+)\}\}/g;

/** 工具名归一表占位符：源文件写 `{{TOOL_MAP}}`，安装期展开成本宿主的「宿主工具名 → 统一工具名」 */
const TOOL_NAME_MAP_PLACEHOLDER = '{{TOOL_MAP}}';

/**
 * 统一工具不可用时的降级动作。这是 Polaris 自己的规则，不随宿主变；
 * 没在这里登记的工具用通用说法（降级规则在调用它的技能里）。
 */
const TOOL_FALLBACK_ACTION: Partial<Record<PolarisTool, string>> = {
  ask_user: '走文本降级模式',
  dispatch_subagent: '主代理 inline 执行',
};

/**
 * agent frontmatter `tools:` 白名单的写法（安装期翻译专用）。
 *
 * 全部沿用原 `Platform.agentToolMap`，**未经实测**：宿主 frontmatter `tools:` 字段的合法取值
 * 尚未核实。所以它和运行时调用名是两套值
 * （如 Cursor：运行时 `Shell` / `StrReplace`，白名单仍写 `Bash` / `Edit`）。
 * 核实后逐条删除，删除即回落到「同调用名」。
 *
 * Trae 的线索（原表注释摘录，疑似 Trae 自定义 agent `tools` 字段文档的取值）：
 * Read / Edit / Write / Delete / Glob / Grep / Bash / SearchCodebase / Skill / TodoWrite /
 * WebFetch / WebSearch / LSP / MCP。按此线索 `SearchCodebase` 是合法值，但原表从未登记、
 * 一直被丢弃；未经核实前不改行为。
 */
const LEGACY_AGENT_ALLOWLIST: Record<string, Partial<Record<PolarisTool, string>>> = {
  claude: {
    read_file: 'read',
    write_file: 'write',
    edit: 'edit',
    glob: 'glob',
    grep: 'grep',
    execute_command: 'bash',
    load_skill: 'use_skill',
    web_fetch: 'web_fetch',
    web_search: 'web_search',
    ask_user: 'ask_user_question',
  },
  cursor: {
    read_file: 'Read',
    write_file: 'Write',
    edit: 'Edit',
    glob: 'Glob',
    grep: 'Grep',
    execute_command: 'Bash',
    load_skill: 'Skill',
    web_fetch: 'WebFetch',
    web_search: 'WebSearch',
    ask_user: 'AskUserQuestion',
  },
  trae: {
    read_file: 'Read',
    write_file: 'Write',
    edit: 'Edit',
    glob: 'Glob',
    grep: 'Grep',
    execute_command: 'Bash',
    load_skill: 'Skill',
    web_fetch: 'WebFetch',
    web_search: 'WebSearch',
    ask_user: 'AskUserQuestion',
  },
  qoder: {},
};
LEGACY_AGENT_ALLOWLIST['trae-cn'] = LEGACY_AGENT_ALLOWLIST.trae;

/** 判断一个名字是否为 Polaris 统一工具名 */
export function isPolarisTool(name: string): name is PolarisTool {
  return (POLARIS_TOOLS as readonly string[]).includes(name);
}

/** 取某宿主的工具映射表；未登记宿主返回空表 */
function getHostToolTable(platformId: string): HostToolTable {
  return HOST_TOOL_TABLES[platformId.trim()] ?? {};
}

/**
 * 解析一个统一工具在一个宿主上的调用映射（调用名 + 调用方式）。
 * 未登记宿主、或宿主没登记该工具 → `unknown`。
 */
export function resolveToolBinding(ctx: HostContext, tool: PolarisTool): ToolBinding {
  return getHostToolTable(ctx.platformId)[tool] ?? UNKNOWN_BINDING;
}

/**
 * 解析某宿主是否支持派发子智能体，由 `dispatch_subagent` 的登记推导（D2 并入注册表）。
 * - 宿主能派发（direct / deferred）→ true
 * - 宿主明确没有（unavailable）→ false
 * - 宿主未登记该工具 → 回落到 `PLATFORMS` 的 `supportsSubagent` 兜底；仍无 → false
 * @returns supportsSubagent；消费方据此决定 probe 结果是否 inline / unsupported
 */
export function resolveSupportsSubagent(platformId: string, fallback: boolean): boolean {
  const binding = resolveToolBinding({ platformId }, 'dispatch_subagent');
  if (binding.invocation === 'direct' || binding.invocation === 'deferred') {
    return true;
  }
  if (binding.invocation === 'unavailable') {
    return false;
  }
  return fallback;
}

/**
 * 会话注入 `ASK_TOOL_NAME` 用的询问工具名。询问是高频动作，SessionStart 把它注入会话，
 * 技能不必读文件就能拿到；本函数与安装期展开读同一张映射表。
 * @returns 工具名；空串 = 该宿主不提供或未登记，技能改读安装时展开进正文的 `{{TOOL:ask_user}}`
 */
export function resolveAskToolName(platformId: string): string {
  const binding = resolveToolBinding({ platformId }, 'ask_user');
  return binding.invocation === 'direct' || binding.invocation === 'deferred' ? binding.name : '';
}

/**
 * 解析一个统一工具在某宿主 agent frontmatter `tools:` 白名单里的写法。
 * 优先取沿用值；没有沿用值时取运行时调用名；两者都没有 → `null`（该宿主丢弃此工具）。
 */
export function resolveAgentAllowlistName(platformId: string, tool: PolarisTool): string | null {
  const id = platformId.trim();
  const legacy = LEGACY_AGENT_ALLOWLIST[id]?.[tool];
  if (legacy !== undefined) {
    return legacy;
  }
  const binding = getHostToolTable(id)[tool];
  if (!binding || binding.invocation === 'unknown' || binding.invocation === 'unavailable') {
    return null;
  }
  return binding.name;
}

/** agent frontmatter `tools:` 行的翻译结果 */
export type AgentToolsMapping = {
  /** 落盘的 `tools:` 值（保序去重后按字母排序，逗号分隔）；空串 = 无可用工具 */
  tools: string;
  /** 该宿主没有登记、被丢弃的统一工具 */
  dropped: PolarisTool[];
};

/**
 * 把 agent 源文件 frontmatter 里的统一工具名 CSV 翻译成某宿主的白名单写法。
 * 源名不是 Polaris 统一工具名 → 抛错（不再静默丢弃）；宿主没登记的工具 → 进 `dropped`。
 */
export function mapAgentTools(ctx: HostContext, toolsCsv: string): AgentToolsMapping {
  const names = new Set<string>();
  const dropped: PolarisTool[] = [];
  for (const part of toolsCsv.split(',')) {
    const name = part.trim();
    if (!name) {
      continue;
    }
    if (!isPolarisTool(name)) {
      throw new Error(
        `agent tools 里的 "${name}" 不是 Polaris 统一工具名（可用：${POLARIS_TOOLS.join(', ')}）`,
      );
    }
    const mapped = resolveAgentAllowlistName(ctx.platformId, name);
    if (mapped === null) {
      dropped.push(name);
    } else {
      names.add(mapped);
    }
  }
  return { tools: Array.from(names).sort().join(', '), dropped };
}

/**
 * 某宿主「统一工具 → agent 白名单写法」的全量投影，供 update 计算 agents 指纹：
 * 映射表一变，指纹就变，update 才会重新落盘 agents。
 */
export function agentToolsFingerprintInput(platformId: string): Record<PolarisTool, string | null> {
  const input = {} as Record<PolarisTool, string | null>;
  for (const tool of POLARIS_TOOLS) {
    input[tool] = resolveAgentAllowlistName(platformId, tool);
  }
  return input;
}

/**
 * 某宿主「宿主工具名 → 统一工具名」的反查表：先收白名单沿用值，再收运行时调用名。
 * 同一个宿主名指向多个统一工具时，先收到的优先（与 `LEGACY_AGENT_ALLOWLIST` 的优先级一致）。
 */
function buildHostNameMap(platformId: string): Map<string, PolarisTool> {
  const id = platformId.trim();
  const reverse = new Map<string, PolarisTool>();
  for (const tool of POLARIS_TOOLS) {
    const legacy = LEGACY_AGENT_ALLOWLIST[id]?.[tool];
    if (legacy) {
      reverse.set(legacy, tool);
    }
  }
  const table = getHostToolTable(id);
  for (const tool of POLARIS_TOOLS) {
    const binding = table[tool];
    if (
      binding &&
      binding.name &&
      binding.invocation !== 'unknown' &&
      binding.invocation !== 'unavailable' &&
      !reverse.has(binding.name)
    ) {
      reverse.set(binding.name, tool);
    }
  }
  return reverse;
}

/**
 * 把探测到的 agent 工具名归一为 Polaris 统一工具名。
 * 已是统一工具名、或认不出的名字原样保留；其余按该宿主的白名单写法与调用名反查。
 */
export function normalizeAgentToolNames(platformId: string, tools: string[]): string[] {
  const reverse = buildHostNameMap(platformId);
  return tools.map((name) => (isPolarisTool(name) ? name : (reverse.get(name) ?? name)));
}

/**
 * 生成某宿主「宿主工具名 → 统一工具名」归一表（一行文本），供技能把扫盘读到的宿主名归一。
 * 宿主未登记时给出「原样输出」的说明。
 */
export function describeToolNameMap(platformId: string): string {
  const pairs = Array.from(
    buildHostNameMap(platformId),
    ([hostName, tool]) => `\`${hostName}\`→\`${tool}\``,
  );
  return pairs.length > 0 ? pairs.join('、') : '宿主未登记：宿主名原样输出';
}

/**
 * 生成「本宿主怎么调这个统一工具」的一句话（四态各一种说法）。
 * 调用方须先保证 `tool` 是统一工具名。
 */
function describeToolUsage(ctx: HostContext, tool: PolarisTool): string {
  const binding = resolveToolBinding(ctx, tool);
  switch (binding.invocation) {
    case 'unavailable':
      return `本宿主不提供，${TOOL_FALLBACK_ACTION[tool] ?? '按本步骤的降级规则处理'}`;
    case 'unknown':
      return '宿主未登记：按宿主自带工具清单对应，调用失败再降级';
    case 'deferred':
      return binding.deferredVia
        ? `\`${binding.name}\`，延迟工具：先用 \`${binding.deferredVia.lookup}\` 查到它，再用 \`${binding.deferredVia.exec}\` 调用`
        : `\`${binding.name}\`，直接调用`;
    default:
      return `\`${binding.name}\`，直接调用`;
  }
}

/**
 * 把文本里的两种工具占位符按宿主展开：
 * - `{{TOOL:<统一工具名>}}` → 「本宿主怎么调」
 * - `{{TOOL_MAP}}` → 本宿主的「宿主工具名 → 统一工具名」归一表
 * `{{TOOL:x}}` 的 x 不是 Polaris 统一工具名 → 抛错（安装期 lint 也会提前拦住）。
 */
export function expandToolUsage(raw: string, ctx: HostContext): string {
  return raw
    .split(TOOL_NAME_MAP_PLACEHOLDER)
    .join(describeToolNameMap(ctx.platformId))
    .replace(TOOL_USAGE_PLACEHOLDER_RE, (_match, name: string) => {
      const tool = name.trim();
      if (!isPolarisTool(tool)) {
        throw new Error(
          `{{TOOL:${tool}}} 不是 Polaris 统一工具名（可用：${POLARIS_TOOLS.join(', ')}）`,
        );
      }
      return describeToolUsage(ctx, tool);
    });
}

/**
 * 技能 / 命令 / policy 源文件里不得出现的宿主专属写法。
 * 只收「一看就是某个宿主的工具」的词，不收 Read / Task 这类通用英文词，避免误伤正文。
 * 发现新的宿主专属写法就加进来，不要靠人盯。
 */
const HOST_TOOL_LITERALS: readonly string[] = [
  'use_skill(',
  'AskUserQuestion',
  'AskQuestion',
  'ask_followup_question',
  'ToolSearch',
  'DeferExecuteTool',
  'GetDynamicTools',
  'CallDynamicTool',
  'AgentTool',
  '宿主原生 Task',
];

/** 给英文标识符加首尾边界：`AgentTool` 不得命中 `normalizeAgentToolNames` 这类更长的标识符 */
function toLiteralPattern(literal: string): RegExp {
  const isFirstAscii = /^[A-Za-z0-9_]/.test(literal);
  const isLastAscii = /[A-Za-z0-9_]$/.test(literal);
  const source = literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    `${isFirstAscii ? '(?<![A-Za-z0-9_])' : ''}${source}${isLastAscii ? '(?![A-Za-z0-9_])' : ''}`,
  );
}

/** 宿主专属写法的匹配式，与 `HOST_TOOL_LITERALS` 一一对应 */
const HOST_TOOL_LITERAL_PATTERNS: readonly RegExp[] = HOST_TOOL_LITERALS.map(toLiteralPattern);

/**
 * 找出文本里写死的宿主工具写法（安装期 lint 用）。
 * @returns 命中的写法，按清单顺序
 */
export function findHostToolLiterals(raw: string): string[] {
  return HOST_TOOL_LITERALS.filter((_literal, index) =>
    HOST_TOOL_LITERAL_PATTERNS[index].test(raw),
  );
}

/**
 * 找出文本里 `{{TOOL:x}}` 用了未登记名字的占位符（安装期 lint 用）。
 * @returns 命中的占位符原文，如 `{{TOOL:nope}}`
 */
export function findUnknownToolPlaceholders(raw: string): string[] {
  const unknown: string[] = [];
  for (const match of raw.matchAll(TOOL_USAGE_PLACEHOLDER_RE)) {
    if (!isPolarisTool(match[1].trim())) {
      unknown.push(match[0]);
    }
  }
  return unknown;
}

/**
 * 某宿主全部工具展开结果的指纹输入，供 update 计算 skills / commands 指纹：
 * 映射表或展开文案一变，指纹就变，update 才会重新落盘。
 * @returns 每个统一工具的展开文案 + 工具名归一表，拼成一段文本
 */
export function toolUsageFingerprintInput(platformId: string): string {
  const ctx: HostContext = { platformId };
  const usage = POLARIS_TOOLS.map((tool) => `${tool}=${describeToolUsage(ctx, tool)}`);
  return `${usage.join('\u0000')}\u0000${describeToolNameMap(platformId)}`;
}
