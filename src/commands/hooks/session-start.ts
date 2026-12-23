/**
 * SessionStart 事件实现（HostHookEventHandler）：调 core，并向 Agent 注入平台路径、
 * subagent 能力变量，以及 SessionStart 扫描得到的 probe 缓存路径。
 *
 * 路径事实（repoRoot / platformId / pluginRoot / skillsRoot）一律来自 `runSessionStart` 返回值，本层不拼接。
 * SKILLS_LAYOUT 为能力映射（按 platformId 查 `getSkillsLayout`），与 subagent 能力同模式。
 * 能力与 agents 快照由 `buildSubagentProbeSnapshot` 写出（与 platform-probe.md / subagent-probe 同源）。
 *
 * 注入渠道：
 * - additionalContext（Claude/Trae/Cursor 均可读入会话上下文）
 * - env（Cursor sessionStart stdout）
 * - CLAUDE_ENV_FILE（若宿主设置了该路径，追加 export）
 * - `.polaris/.cache/runtime-env`（`KEY=value`，供 skill 兜底读取 `PLUGIN_ROOT` / `REPO_ROOT`）
 * - `.polaris/.cache/subagent-probe.json`（完整 probe 形快照，不塞进 additionalContext）
 */
import { appendFile, mkdir, writeFile } from 'fs/promises';
import path from 'path';

import { getPolarisCacheDir, getSubagentProbeCachePath } from '../../core/assets/polaris-paths.js';
import {
  PLATFORMS,
  getSkillsLayout,
  resolveCompressionAction,
  resolveSubagentCapability,
} from '../../core/platform/platforms.js';
import { resolveAskToolName } from '../../core/platform/tools.js';
import { createHookIo, writeTtyLine } from '../../core/hooks/hook-io.js';
import { runSessionStart, type SessionStartPaths } from '../../core/hooks/session-start.js';
import {
  buildSubagentProbeSnapshot,
  type SubagentProbeSnapshot,
} from '../../core/platform/subagent/scan-agents.js';
import { hookDebug } from './handler/debug-log.js';
import type { HostHookEventHandler, HostHookEventResult } from './handler/host-hook-handler.js';

/** SessionStart 注入给 Agent / shell 的路径与平台能力环境 */
export type SessionRuntimePaths = {
  REPO_ROOT: string;
  CONTEXT_DIR: string;
  PLATFORM_ID: string;
  /** 与 skill 文档中的 PLUGIN_ROOT 对齐 */
  PLUGIN_ROOT: string;
  /** 技能安装根（`<contextDir>/skills`）；SKILL.md 内 `./` 相对引用的解析锚点 */
  SKILLS_ROOT: string;
  /**
   * 会话工作目录映射（worktree 感知快照）：JSON 对象，key = 在途任务 `task_id`，
   * value = 该任务工作根（首选 state.yaml `work_dir`；为空回退：启用 worktree → worktree 根；否则主仓根）。
   * 任务交接的 `work_dir` / `worktree_path` / `state.yaml: git.isolation` 是唯一真相，与快照冲突时以任务为准。
   */
  WORK_DIRS: string;
  /** 技能布局：flat → 技能目录 = `${SKILLS_ROOT}/<name>`；nested → `${PLUGIN_ROOT}/<family>/<name>` */
  SKILLS_LAYOUT: 'flat' | 'nested';
  /** 平台是否支持 subagent（'true' | 'false'） */
  SUPPORTS_SUBAGENT: 'true' | 'false';
  /** 空串 = probe 语义 null；否则 inline | unsupported */
  PLATFORM_DEGRADATION: '' | 'inline' | 'unsupported';
  /** 宿主形态：'ide' | 'cli' | ''（空串 = 未声明） */
  HOST_FORM: 'ide' | 'cli' | '';
  /**
   * 本宿主的结构化询问工具名（如 `AskUserQuestion`）；空串 = 该宿主不提供或未登记。
   * 询问是高频动作，技能优先读本变量；取不到时改读安装时展开进技能正文的说明。
   */
  ASK_TOOL_NAME: string;
  /**
   * 本平台本形态的上下文压缩操作描述（给用户看的提示语片段）。
   * 形态未知时返回两种形态的合并描述；平台未登记时为空串。
   * **agent 无法自己触发压缩** —— 只能把它作为提示语输出给用户。
   */
  CONTEXT_COMPRESSION_ACTION: string;
  /** SessionStart 写入的 probe 快照绝对路径 */
  SUBAGENT_PROBE_CACHE: string;
};

/** formatSessionPathContext 可选摘要（agents 数量与 id 列表） */
export type SessionPathContextExtras = {
  agentsCount: number;
  agentIds: string[];
};

/**
 * 将 core 返回的路径事实映射为 Agent/shell 环境变量名，并附带平台 subagent 能力与缓存路径。
 */
export function toSessionRuntimeEnv(paths: SessionStartPaths): SessionRuntimePaths {
  const cap = resolveSubagentCapability(paths.platformId);
  const platform = PLATFORMS.find((p) => p.id === paths.platformId);
  return {
    REPO_ROOT: paths.repoRoot,
    CONTEXT_DIR: paths.contextDir,
    PLATFORM_ID: paths.platformId,
    PLUGIN_ROOT: paths.pluginRoot,
    SKILLS_ROOT: paths.skillsRoot,
    WORK_DIRS: JSON.stringify(paths.workDirs),
    SKILLS_LAYOUT: platform ? getSkillsLayout(platform) : 'nested',
    SUPPORTS_SUBAGENT: cap.supportsSubagent ? 'true' : 'false',
    PLATFORM_DEGRADATION: cap.platformDegradation ?? '',
    HOST_FORM: paths.hostForm ?? '',
    ASK_TOOL_NAME: resolveAskToolName(paths.platformId),
    CONTEXT_COMPRESSION_ACTION: resolveCompressionAction(paths.platformId, paths.hostForm),
    SUBAGENT_PROBE_CACHE: getSubagentProbeCachePath(paths.repoRoot),
  };
}

/**
 * 生成注入 Agent 的 additionalContext 文本（路径 + 能力 + 缓存路径摘要，不含全量 agents）。
 */
export function formatSessionPathContext(
  paths: SessionRuntimePaths,
  extras?: SessionPathContextExtras,
): string {
  const count = extras?.agentsCount ?? 0;
  const ids = (extras?.agentIds ?? []).join(',') || '(none)';
  return [
    //'=== polaris-flow ready ===',
    'Polaris runtime paths for this session (use these absolute paths in skills/shell):',
    `REPO_ROOT=${paths.REPO_ROOT}`,
    `WORK_DIRS=${paths.WORK_DIRS}`,
    `PLATFORM_ID=${paths.PLATFORM_ID}`,
    `CONTEXT_DIR=${paths.CONTEXT_DIR}`,
    `PLUGIN_ROOT=${paths.PLUGIN_ROOT}`,
    `SKILLS_ROOT=${paths.SKILLS_ROOT}`,
    `SKILLS_LAYOUT=${paths.SKILLS_LAYOUT}`,
    `SUPPORTS_SUBAGENT=${paths.SUPPORTS_SUBAGENT}`,
    `PLATFORM_DEGRADATION=${paths.PLATFORM_DEGRADATION}`,
    `HOST_FORM=${paths.HOST_FORM}`,
    `ASK_TOOL_NAME=${paths.ASK_TOOL_NAME}`,
    `CONTEXT_COMPRESSION_ACTION=${paths.CONTEXT_COMPRESSION_ACTION}`,
    `SUBAGENT_PROBE_CACHE=${paths.SUBAGENT_PROBE_CACHE}`,
    `subagent_agents_summary=count=${count}; ids=${ids}`,
    `Placeholders: never expand <repo_root> / <platform>.`,
    `Path resolution:`,
    `- WORK_DIRS = JSON map task_id -> work dir snapshot at SessionStart (prefer state.yaml top-level work_dir; fallback: task with worktree enabled -> its worktree root; otherwise repo root). Task handover work_dir / worktree_path / state.yaml git.isolation remain the source of truth - if a task disagrees with this snapshot, follow the task.`,
    `- Shell scripts & plugin common files (scripts/templates/hooks/scorers): always use $PLUGIN_ROOT absolute paths.`,
    `- Relative ./xxx in a SKILL.md resolves against that SKILL.md's own skill dir:`,
    `- SKILLS_LAYOUT=flat: \${SKILLS_ROOT}/<skill-name>   (<skill-name> = frontmatter "name" of that SKILL.md)`,
    `- SKILLS_LAYOUT=nested: $PLUGIN_ROOT/<family>/<skill-name>   (top-level skills: omit <family>)`,

    //'Do not expand <repo_root> / <platform> placeholders.',
    //'Path resolution rules:',
    //'- Shell scripts and plugin common files (scripts/templates/hooks/scorers): use $PLUGIN_ROOT absolute paths.',
    //"- A relative ./xxx referenced inside a SKILL.md resolves against that SKILL.md's own directory:",
    //`  - SKILLS_LAYOUT=flat: skill dir = \${SKILLS_ROOT}/<skill-name>; <skill-name> equals the frontmatter "name" of that SKILL.md.`,
    //'  - SKILLS_LAYOUT=nested: skill dir = $PLUGIN_ROOT/<family>/<skill-name> (top-level skills omit <family>).',
    //'  Example (flat): name=polaris-coding-intake, ./policies/decision-point.md → ${SKILLS_ROOT}/polaris-coding-intake/policies/decision-point.md',
    //'Subagent: full agents list is in SUBAGENT_PROBE_CACHE (JSON). subagent-probe should prefer that cache when PLATFORM_ID matches, then apply task_type/subagent_id filters. If SUPPORTS_SUBAGENT=true and PLATFORM_DEGRADATION is empty and this step needs only the default general agent (no subagent_id / no task_type prefilter), orchestrators may skip subagent-probe and dispatch with agent=null. inline/unsupported → degrade without probe.',
  ].join('\n');
}

/**
 * 将路径写入 `.polaris/.cache/runtime-env`（每行 KEY=value）。
 */
async function persistRuntimeEnv(repoRoot: string, paths: SessionRuntimePaths): Promise<void> {
  await mkdir(getPolarisCacheDir(repoRoot), { recursive: true });
  const file = path.join(getPolarisCacheDir(repoRoot), 'runtime-env');
  const body =
    Object.entries(paths)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') + '\n';
  await writeFile(file, body, 'utf-8');
  hookDebug('persisted runtime-env', { file, paths });
}

/**
 * 将 probe 形快照写入 `.polaris/.cache/subagent-probe.json`。
 */
export async function persistSubagentProbeCache(
  repoRoot: string,
  snapshot: SubagentProbeSnapshot,
): Promise<string> {
  await mkdir(getPolarisCacheDir(repoRoot), { recursive: true });
  const file = getSubagentProbeCachePath(repoRoot);
  await writeFile(file, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf-8');
  hookDebug('persisted subagent-probe cache', {
    file,
    agents: snapshot.agents.length,
    reason: snapshot.reason,
  });
  return file;
}

/**
 * 扫描并落盘；失败时写空 agents + reason=scan_failed，避免编排读到陈旧缓存。
 */
export async function writeSessionSubagentProbeCache(
  repoRoot: string,
  platformId: string,
): Promise<SubagentProbeSnapshot> {
  try {
    const snapshot = await buildSubagentProbeSnapshot(repoRoot, platformId);
    await persistSubagentProbeCache(repoRoot, snapshot);
    return snapshot;
  } catch (err) {
    hookDebug('subagent scan failed; writing empty snapshot', {
      error: err instanceof Error ? err.message : String(err),
    });
    const failed = await buildSubagentProbeSnapshot(repoRoot, platformId, {
      agents: [],
      reason: 'scan_failed',
    });
    await persistSubagentProbeCache(repoRoot, failed);
    return failed;
  }
}

/**
 * 若存在 CLAUDE_ENV_FILE，追加 export（Claude Code SessionStart 约定）。
 */
async function appendClaudeEnvFile(paths: SessionRuntimePaths): Promise<void> {
  const envFile = process.env.CLAUDE_ENV_FILE?.trim();
  if (!envFile) return;
  const lines =
    Object.entries(paths)
      .map(([k, v]) => `export ${k}=${JSON.stringify(v)}`)
      .join('\n') + '\n';
  await appendFile(envFile, lines, 'utf-8');
  hookDebug('appended CLAUDE_ENV_FILE', { envFile });
}

/**
 * SessionStart：跑 core 检查，注入路径/能力，并扫描 agents 落盘缓存。
 * 即使仅有 WARN（exitCode=1）也注入路径，便于会话继续跑 skill。
 */
export const sessionStartEventHandler: HostHookEventHandler<'SessionStart'> = {
  event: 'SessionStart',
  async handle(payload, ctx) {
    const resolved = path.resolve(ctx.projectPath || payload.cwd || process.cwd());
    const io = createHookIo({
      stdout: (line) => writeTtyLine(line),
    });
    const result = await runSessionStart({
      projectPath: resolved,
      platformId: ctx.resolvedPlatformId ?? undefined,
      sessionId: payload.session_id,
      io,
    });

    if (!result.paths) {
      hookDebug('skip path injection: runSessionStart did not return paths');
      return { exitCode: result.exitCode };
    }

    const envPaths = toSessionRuntimeEnv(result.paths);
    let snapshot: SubagentProbeSnapshot | undefined;
    try {
      snapshot = await writeSessionSubagentProbeCache(
        result.paths.repoRoot,
        result.paths.platformId,
      );
      await persistRuntimeEnv(result.paths.repoRoot, envPaths);
      await appendClaudeEnvFile(envPaths);
    } catch (err) {
      hookDebug('path persistence failed (non-fatal)', {
        error: err instanceof Error ? err.message : String(err),
      });
      io.warn('failed to persist runtime path env file — Agent context injection still applied');
    }

    if (snapshot?.reason === 'scan_failed') {
      io.warn('subagent agent scan failed — wrote empty SUBAGENT_PROBE_CACHE (reason=scan_failed)');
    }

    const extras: SessionPathContextExtras | undefined = snapshot
      ? {
          agentsCount: snapshot.agents.length,
          agentIds: snapshot.agents.map((a) => a.id),
        }
      : undefined;

    const out: HostHookEventResult = {
      exitCode: result.exitCode,
      additionalContext: formatSessionPathContext(envPaths, extras),
      env: { ...envPaths },
    };
    hookDebug('SessionStart path injection', envPaths);
    return out;
  },
};
