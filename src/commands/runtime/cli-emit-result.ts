/**
 * hooks 命令族统一输出适配：core 返回结构化结果（HookCommandResult），本层落终端。
 * 收编原先每个命令包装各写一份的「payload → stdout JSON / message → stderr / exitCode」样板。
 */
import type { HookCommandResult } from '../../core/hooks/result.js';

export type HookEmitOptions = {
  /**
   * message 前缀标签：缺省「阻断：」（参数 / 校验失败语义）；
   * 传空串则原样输出（提示 / 汇总类消息）。
   */
  blockLabel?: string;
  /**
   * payload 呈现模式：`json`（缺省，JSON.stringify 一行）|
   * `lines`（逐行 stdout，如 state-next / workflow-entry 文本流）|
   * `raw`（payload 为字符串时原样输出，非字符串 JSON.stringify——get 单 path 场景）。
   */
  payloadMode?: 'json' | 'lines' | 'raw';
};

/**
 * 把结构化结果落到终端：payload → stdout，message/lines → stderr，exitCode → process.exitCode。
 */
export function emitHookResult(
  prefix: string,
  result: HookCommandResult,
  options: HookEmitOptions = {},
): void {
  const { payloadMode = 'json', blockLabel = '阻断：' } = options;

  if (result.payload !== undefined) {
    if (payloadMode === 'lines') {
      for (const line of result.payload as string[]) console.log(line);
    } else if (payloadMode === 'raw') {
      const v = result.payload;
      console.log(typeof v === 'string' ? v : JSON.stringify(v));
    } else {
      console.log(JSON.stringify(result.payload));
    }
  }

  if (result.message) {
    console.error(`[${prefix}] ${blockLabel}${result.message}`);
  }
  for (const line of result.lines ?? []) {
    console.error(line);
  }

  if (result.exitCode !== 0) {
    process.exitCode = result.exitCode;
  }
}
