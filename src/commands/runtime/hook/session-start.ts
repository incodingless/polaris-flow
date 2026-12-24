/**
 * SessionStart 事件实现（HostHookEventHandler）：调 core，并向 Agent 注入平台路径、
 * subagent 能力变量，以及 SessionStart 扫描得到的 probe 缓存路径。
 *
 * 业务全部在 core/hooks/session-start.ts（env 映射、additionalContext 文案、
 * runtime-env / subagent-probe 缓存落盘、CLAUDE_ENV_FILE 追加）；本层只做
 * 「分发器上下文 → core 入参 → 组装 HostHookEventResult」的适配。
 *
 * 注入渠道（由 core 产出、分发器写出）：
 * - additionalContext（Claude/Trae/Cursor 均可读入会话上下文）
 * - env（Cursor sessionStart stdout）
 * - CLAUDE_ENV_FILE（若宿主设置了该路径，追加 export）
 * - `.polaris/.cache/runtime-env`（`KEY=value`，供 skill 兜底读取 `PLUGIN_ROOT` / `REPO_ROOT`）
 * - `.polaris/.cache/subagent-probe.json`（完整 probe 形快照，不塞进 additionalContext）
 */
import { createHookIo, writeTtyLine } from '../../../core/hooks/hook-io.js';
import {
  appendClaudeEnvFile,
  formatSessionPathContext,
  persistRuntimeEnv,
  runSessionStart,
  toSessionRuntimeEnv,
  writeSessionSubagentProbeCache,
  type SessionPathContextExtras,
} from '../../../core/hooks/session-start.js';
import type { SubagentProbeSnapshot } from '../../../core/platform/agent/scan-agents.js';
import { hookDebug } from '../../../core/hooks/debug-log.js';
import type { HostHookEventHandler, HostHookEventResult } from './handler/host-hook-handler.js';

/**
 * SessionStart：跑 core 检查，注入路径/能力，并扫描 agents 落盘缓存。
 * 即使仅有 WARN（exitCode=1）也注入路径，便于会话继续跑 skill。
 */
export const sessionStartEventHandler: HostHookEventHandler<'SessionStart'> = {
  event: 'SessionStart',
  async handle(payload, ctx) {
    // 分发器（host-hook-handler）已 resolve 出绝对路径写回 ctx.projectPath；
    // 即使缺失，core 的 runSessionStart 内部也会做 path.resolve 兜底
    const io = createHookIo({
      stdout: (line) => writeTtyLine(line),
    });
    const result = await runSessionStart({
      projectPath: ctx.projectPath ?? payload.cwd,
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
