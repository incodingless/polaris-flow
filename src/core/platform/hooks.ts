/**
 * Polaris hooks 安装：按平台写入/合并宿主 hooks 配置。
 * trae-cn → `~/.trae-cn/hooks.json`；trae → context 下 `hooks.json`；
 * cursor → context 下 `hooks.json`（Cursor 原生扁平格式：`{version, hooks:{sessionStart:[{command}]}}`，
 * Cursor 不读 `.cursor/settings.local.json`，Claude 兼容导入只认 `.claude/settings*.json`）；
 * Claude → settings*.json 的 hooks 字段。
 * 落盘前将 command 改写为项目相对路径（不依赖 CLAUDE_PLUGIN_ROOT）。
 */
import type { InstallScope } from '../domain/types.js';
import os from 'os';
import path from 'path';

import { readJsonObjectOrEmpty, writeJsonPretty } from '../../utils/json-io.js';
import { fileExists } from '../../utils/file-system.js';
import { getSharedDir } from '../assets/manifest.js';
import type { Assets } from '../assets/manifest.js';
import { POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';
import type { Platform } from '../platform/platforms.js';

/** 模板 hooks.json 源路径：`assets/shared/hooks.json` */
export function getHooksJsonSrc(): string {
  return path.join(getSharedDir(), 'hooks.json');
}

/**
 * 解析宿主 hooks 配置落盘路径。
 * trae-cn：用户目录 `~/.trae-cn/hooks.json`（与安装 scope 无关）。
 * trae / cursor：平台 context 下的 `hooks.json`（cursor 为原生扁平格式）。
 * 其余 claude-code：project→settings.local.json，global→settings.json。
 * @param baseDir 平台 context 根（如 project/.claude、global 时 cursor/trae 为 `~/.cursor`、`~/.trae`）；trae-cn 不使用该目录
 * @param homeDir 用户主目录，测试可注入，默认 `os.homedir()`
 */
export function resolveHooksConfigPath(
  baseDir: string,
  platform: Platform,
  scope: InstallScope,
  homeDir: string = os.homedir(),
): string {
  if (platform.id === 'trae-cn') {
    return path.join(homeDir, platform.globalContextDir, platform.hooksConfigFile || 'hooks.json');
  }
  if (
    platform.id === 'trae' ||
    platform.hookFormat === 'trae' ||
    platform.hookFormat === 'cursor'
  ) {
    return path.join(baseDir, platform.hooksConfigFile || 'hooks.json');
  }
  const fileName = scope === 'project' ? 'settings.local.json' : 'settings.json';
  return path.join(baseDir, fileName);
}

/**
 * hooks 脚本相对项目根（或全局安装时的绝对目录）的父路径，不含 `hooks/` 文件名。
 * 项目级用 context 目录名（trae-cn 的 context 是 `.trae`，不是 `.trae-cn`）。
 */
function resolveHookScriptRoot(baseDir: string, scope: InstallScope): string {
  if (scope === 'global') {
    return path.join(baseDir, 'skills', POLARIS_PLUGIN_NAME).replace(/\\/g, '/');
  }
  return `${path.basename(baseDir)}/skills/${POLARIS_PLUGIN_NAME}`;
}

/**
 * 生成项目相对 hooks 脚本 command（cwd 一般为项目根）。
 */
export function buildPolarisHookCommand(scriptRoot: string, scriptName: string): string {
  const root = scriptRoot.replace(/\\/g, '/').replace(/\/$/, '');
  return `node "${root}/hooks/${scriptName}"`;
}

/**
 * 是否为 Polaris 已管的 hook command（合并前剔除以免重复）。
 */
export function isManagedHookCommand(command: unknown): boolean {
  if (typeof command !== 'string') return false;
  return (
    command.includes('polaris/hooks') ||
    command.includes('polaris-flow/hooks') ||
    command.includes('/hooks/session-start.mjs') ||
    command.includes('${CLAUDE_PLUGIN_ROOT}/hooks/') ||
    /\/skills\/polaris(-flow)?\/hooks\//.test(command)
  );
}

/**
 * 将托管 hook command 改写为平台相对路径；非托管原样返回。
 */
export function rewriteHookCommand(command: string, scriptRoot: string): string {
  if (!isManagedHookCommand(command)) {
    return command;
  }
  const match = command.match(/hooks\/([A-Za-z0-9_-]+\.mjs)/);
  if (!match) {
    return command;
  }
  return buildPolarisHookCommand(scriptRoot, match[1]);
}

/**
 * 深拷贝并改写 hooks 事件表中所有托管 command。
 */
export function rewriteHooksCommandsForPlatform(
  hooks: Record<string, Array<Record<string, unknown>>>,
  scriptRoot: string,
): Record<string, Array<Record<string, unknown>>> {
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const [event, groups] of Object.entries(hooks)) {
    out[event] = groups.map((group) => {
      if (!Array.isArray(group.hooks)) {
        return { ...group };
      }
      return {
        ...group,
        hooks: (group.hooks as Array<Record<string, unknown>>).map((hook) => ({
          ...hook,
          command: rewriteHookCommand(String(hook.command ?? ''), scriptRoot),
        })),
      };
    });
  }
  return out;
}

/**
 * 按平台安装 Polaris hooks。
 * - 目标不存在：写入模板（command 已按平台改写）
 * - overwrite：Trae / Cursor 整文件覆盖；settings 仅替换 hooks 字段
 * - 非 overwrite：按事件/matcher/command 合并
 */
export async function installPolarisHooksForPlatform(
  baseDir: string,
  platform: Platform,
  scope: InstallScope,
  asset: Assets,
  overwrite: boolean = false,
  homeDir: string = os.homedir(),
): Promise<{ installed: boolean; reason?: string }> {
  if (!platform.supportsHooks || !platform.hookFormat) {
    return { installed: false, reason: 'platform does not support hooks' };
  }

  const fromAsset = asset.langFileAssets.find((a) => a.shortPath === 'hooks.json');
  const candidates = [fromAsset?.fullPath, getHooksJsonSrc()].filter((p): p is string =>
    Boolean(p),
  );

  let templatePath: string | undefined;
  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      templatePath = candidate;
      break;
    }
  }
  if (!templatePath) {
    return { installed: false, reason: 'hooks config file not found' };
  }

  const destPath = resolveHooksConfigPath(baseDir, platform, scope, homeDir);
  const isStandaloneHooksFile = platform.id === 'trae';
  const isTraeCnGlobalHooks = platform.id === 'trae-cn';
  const isCursorNativeHooks = platform.hookFormat === 'cursor';

  try {
    const template = await readJsonObjectOrEmpty(templatePath);
    const templateHooks = rewriteHooksCommandsForPlatform(
      asHooksMap(template.hooks),
      resolveHookScriptRoot(baseDir, scope),
    );

    if (isTraeCnGlobalHooks) {
      await writeTraeCnHooksFile(destPath, templateHooks);
      return { installed: true };
    }

    if (isCursorNativeHooks) {
      await writeCursorNativeHooks(destPath, toCursorNativeHooks(templateHooks), overwrite);
      return { installed: true };
    }

    if (!(await fileExists(destPath))) {
      if (isStandaloneHooksFile) {
        await writeJsonPretty(destPath, { ...template, hooks: templateHooks });
      } else {
        await writeJsonPretty(destPath, { hooks: templateHooks });
      }
      return { installed: true };
    }

    if (overwrite) {
      if (isStandaloneHooksFile) {
        await writeJsonPretty(destPath, { ...template, hooks: templateHooks });
      } else {
        const settings = await readJsonObjectOrEmpty(destPath);
        settings.hooks = templateHooks;
        await writeJsonPretty(destPath, settings);
      }
      return { installed: true };
    }

    // 合并：保留用户其它配置，合入模板 hooks
    const existing = await readJsonObjectOrEmpty(destPath);
    if (isStandaloneHooksFile) {
      const mergedHooks = mergeHooksMaps(asHooksMap(existing.hooks), templateHooks);
      const next: Record<string, unknown> = {
        ...existing,
        hooks: mergedHooks,
      };
      if (existing.$schema === undefined && template.$schema !== undefined) {
        next.$schema = template.$schema;
      }
      await writeJsonPretty(destPath, next);
    } else {
      const existingHooks = asHooksMap(existing.hooks);
      existing.hooks = mergeHooksMaps(existingHooks, templateHooks);
      await writeJsonPretty(destPath, existing);
    }
    return { installed: true };
  } catch (err) {
    return { installed: false, reason: (err as Error).message };
  }
}

/**
 * 写入 `~/.trae-cn/hooks.json`。
 * 已存在时只合并 hooks，保留 version 和用户自己的事件，不整文件覆盖。
 */
async function writeTraeCnHooksFile(
  destPath: string,
  templateHooks: Record<string, Array<Record<string, unknown>>>,
): Promise<void> {
  if (!(await fileExists(destPath))) {
    await writeJsonPretty(destPath, { version: 1, hooks: templateHooks });
    return;
  }
  const existing = await readJsonObjectOrEmpty(destPath);
  existing.hooks = mergeHooksMaps(asHooksMap(existing.hooks), templateHooks);
  if (existing.version === undefined) {
    existing.version = 1;
  }
  await writeJsonPretty(destPath, existing);
}

/**
 * Claude Code 事件名 → Cursor 原生事件名。
 * 映射表来自 Cursor 官方「Third Party Hooks」文档的 Hook Step Mapping；
 * 未登记的事件名原样保留。
 */
const CURSOR_EVENT_NAMES: Record<string, string> = {
  SessionStart: 'sessionStart',
  SessionEnd: 'sessionEnd',
  PreToolUse: 'preToolUse',
  PostToolUse: 'postToolUse',
  UserPromptSubmit: 'beforeSubmitPrompt',
  Stop: 'stop',
  SubagentStop: 'subagentStop',
  PreCompact: 'preCompact',
};

/**
 * 将 Claude 分组格式（`{matcher, hooks:[…]}`）转换为 Cursor 原生扁平条目（`{type?, command, …}`）。
 * 分组级 `matcher` 是 Claude 的 source 过滤（如 SessionStart 的 `startup|resume`），
 * Cursor 原生条目没有该语义，丢弃；模板中每条 hook 自身的字段（type/command）原样保留。
 */
function toCursorNativeHooks(
  claudeHooks: Record<string, Array<Record<string, unknown>>>,
): Record<string, Array<Record<string, unknown>>> {
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const [event, groups] of Object.entries(claudeHooks)) {
    const nativeEvent = CURSOR_EVENT_NAMES[event] ?? event;
    const entries = groups.flatMap((group) =>
      Array.isArray(group.hooks)
        ? (group.hooks as Array<Record<string, unknown>>).map((hook) => ({ ...hook }))
        : [],
    );
    if (entries.length > 0) {
      out[nativeEvent] = entries;
    }
  }
  return out;
}

/**
 * 合并 Cursor 原生 hooks 事件表：先剔除**所有**事件中的 Polaris 托管条目，
 * 再把 incoming 条目按 command 去重追加。与 Claude 分组版的 mergeHooksMaps 同语义。
 */
function mergeCursorNativeHooks(
  existing: Record<string, Array<Record<string, unknown>>>,
  incoming: Record<string, Array<Record<string, unknown>>>,
): Record<string, Array<Record<string, unknown>>> {
  const result: Record<string, Array<Record<string, unknown>>> = {};

  for (const [event, entries] of Object.entries(existing)) {
    const cleaned = entries.filter((entry) => !isManagedHookCommand(entry.command));
    if (cleaned.length > 0) {
      result[event] = cleaned;
    }
  }

  for (const [event, incomingEntries] of Object.entries(incoming)) {
    const current = result[event] ?? [];
    const commands = new Set(current.map((entry) => String(entry.command ?? '')));
    for (const entry of incomingEntries) {
      const command = String(entry.command ?? '');
      if (!commands.has(command)) {
        current.push(entry);
        commands.add(command);
      }
    }
    if (current.length > 0) {
      result[event] = current;
    }
  }

  return result;
}

/**
 * 写入 Cursor 原生 hooks.json（`{version: 1, hooks: {sessionStart: [{command}]}}`）。
 * - 目标不存在或 overwrite：整文件按模板写入（overwrite 会清掉用户自有事件，与 trae 整文件覆盖语义一致）
 * - 否则合并：保留用户事件与自有配置键，缺失 version 补 1
 */
async function writeCursorNativeHooks(
  destPath: string,
  nativeHooks: Record<string, Array<Record<string, unknown>>>,
  overwrite: boolean,
): Promise<void> {
  if (!(await fileExists(destPath)) || overwrite) {
    await writeJsonPretty(destPath, { version: 1, hooks: nativeHooks });
    return;
  }
  const existing = await readJsonObjectOrEmpty(destPath);
  const next: Record<string, unknown> = {
    ...existing,
    hooks: mergeCursorNativeHooks(asHooksMap(existing.hooks), nativeHooks),
  };
  if (existing.version === undefined) {
    next.version = 1;
  }
  await writeJsonPretty(destPath, next);
}

/** 从分组中剔除 Polaris 已管 hooks；组内 hooks 清空且原有 hooks 非空则去掉该组 */
function stripManagedHookCommands(
  groups: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return groups.flatMap((group) => {
    if (!Array.isArray(group.hooks)) return [group];
    const hooks = (group.hooks as Array<Record<string, unknown>>).filter(
      (hook) => !isManagedHookCommand(hook.command),
    );
    if (hooks.length === 0 && (group.hooks as unknown[]).length > 0) return [];
    return [{ ...group, hooks }];
  });
}

function asHooksMap(value: unknown): Record<string, Array<Record<string, unknown>>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const [event, groups] of Object.entries(value as Record<string, unknown>)) {
    out[event] = asHookGroup(groups);
  }
  return out;
}

/** 将解析出的 hooks 分组规范为数组。非数组一律视为空以免下游抛错 */
function asHookGroup(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
}

/**
 * 合并两个 hooks 事件表：对每个事件做 mergeHookGroups。
 *
 * 合并前剔除**所有**事件中的 Polaris 托管 command，再写入模板条目。只清 incoming 事件是不够的：
 * 模板中被删除的事件不会进入 incoming，其托管 command 会永久残留在宿主配置里。
 */
function mergeHooksMaps(
  existing: Record<string, Array<Record<string, unknown>>>,
  incoming: Record<string, Array<Record<string, unknown>>>,
): Record<string, Array<Record<string, unknown>>> {
  const result: Record<string, Array<Record<string, unknown>>> = {};

  for (const [event, groups] of Object.entries(existing)) {
    const cleaned = stripManagedHookCommands(asHookGroup(groups));
    if (cleaned.length > 0) {
      result[event] = cleaned;
    }
  }

  for (const [event, incomingGroups] of Object.entries(incoming)) {
    result[event] = mergeHookGroups(asHookGroup(result[event]), incomingGroups);
  }

  return result;
}

/**
 * 合并 hooks 分组：以 matcher 对齐；同 matcher 按 command 去重追加。
 */
function mergeHookGroups(
  existingGroups: Array<Record<string, unknown>>,
  incomingGroups: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const merged: Array<Record<string, unknown>> = existingGroups.map((g) => ({
    ...g,
    hooks: Array.isArray(g.hooks) ? [...(g.hooks as unknown[])] : [],
  }));

  for (const newGroup of incomingGroups) {
    const matcher = newGroup.matcher;
    const existingGroup = merged.find(
      (group) => group.matcher === matcher && Array.isArray(group.hooks),
    );
    const newHooks = Array.isArray(newGroup.hooks)
      ? (newGroup.hooks as Array<Record<string, unknown>>)
      : [];

    if (existingGroup) {
      const hooks = existingGroup.hooks as Array<Record<string, unknown>>;
      const existingCommands = new Set(
        hooks.map((h) => String((h as Record<string, unknown>).command ?? '')),
      );
      for (const hook of newHooks) {
        const cmd = String(hook.command ?? '');
        if (!existingCommands.has(cmd)) {
          hooks.push(hook);
          existingCommands.add(cmd);
        }
      }
    } else {
      merged.push({
        ...newGroup,
        hooks: [...newHooks],
      });
    }
  }

  return merged;
}

/**
 * 从宿主 hooks 配置中移除 Polaris 托管条目（`polaris uninstall` 用）。
 * 不删除宿主配置文件本身，只剔除 Polaris 写入的 hook，用户自有条目原样保留。
 * @returns 实际移除的托管 hook 条目数；配置文件不存在或解析失败时返回 0
 */
export async function removePolarisHooksForPlatform(
  baseDir: string,
  platform: Platform,
  scope: InstallScope,
  homeDir: string = os.homedir(),
): Promise<{ removed: number }> {
  if (!platform.supportsHooks || !platform.hookFormat) {
    return { removed: 0 };
  }

  const destPath = resolveHooksConfigPath(baseDir, platform, scope, homeDir);
  if (!(await fileExists(destPath))) {
    return { removed: 0 };
  }

  try {
    const existing = await readJsonObjectOrEmpty(destPath);
    const existingHooks = asHooksMap(existing.hooks);

    if (platform.hookFormat === 'cursor') {
      // Cursor 原生扁平条目（事件 → [{command}]）：直接按 command 剔除托管条目
      let removedNative = 0;
      const nextNativeHooks: Record<string, Array<Record<string, unknown>>> = {};
      for (const [event, entries] of Object.entries(existingHooks)) {
        const cleaned = entries.filter((entry) => {
          const managed = isManagedHookCommand(entry.command);
          if (managed) removedNative += 1;
          return !managed;
        });
        if (cleaned.length > 0) {
          nextNativeHooks[event] = cleaned;
        }
      }
      existing.hooks = nextNativeHooks;
      await writeJsonPretty(destPath, existing);
      return { removed: removedNative };
    }

    let removed = 0;
    for (const groups of Object.values(existingHooks)) {
      for (const group of asHookGroup(groups)) {
        if (Array.isArray(group.hooks)) {
          removed += (group.hooks as Array<Record<string, unknown>>).filter((hook) =>
            isManagedHookCommand(hook.command),
          ).length;
        }
      }
    }

    const nextHooks: Record<string, Array<Record<string, unknown>>> = {};
    for (const [event, groups] of Object.entries(existingHooks)) {
      const cleaned = stripManagedHookCommands(asHookGroup(groups));
      if (cleaned.length > 0) {
        nextHooks[event] = cleaned;
      }
    }

    existing.hooks = nextHooks;
    await writeJsonPretty(destPath, existing);
    return { removed };
  } catch {
    return { removed: 0 };
  }
}
