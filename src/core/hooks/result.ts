/**
 * hooks 命令入口的统一结构化结果（输出通道字段）。
 *
 * core 层不直接 console：各入口返回本形状，由 `commands/runtime/emit-result.ts` 的
 * `emitHookResult` 落终端（payload → stdout，message/lines → stderr，exitCode → process.exitCode）。
 * 各入口自己的 Result 类型在保留程序化数据字段（taskIds / rows / value / metrics 等）的同时
 * 展开本类型的输出通道字段。
 */
export type HookCommandResult = {
  exitCode: number;
  /** stdout 输出：JSON 对象 / 逐行文本数组 / 裸字符串（由 emit 层 payloadMode 决定呈现） */
  payload?: unknown;
  /** stderr 附加行（锁内容、人工检查提示、逐项失败明细等），原样逐行输出 */
  lines?: string[];
  /** stderr 主消息；emit 层以 `[prefix] <blockLabel><message>` 输出（缺省阻断语义） */
  message?: string;
};
