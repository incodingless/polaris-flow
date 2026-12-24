/**
 * `polaris-flow state next <change-name>` 命令编排层：阶段守卫推进后的自动衔接。
 * 与 `core/runtime/tasks/state-next.ts` 的分工：核心判定（读 workflow 游标 + auto_transition，
 * 产出 NEXT: auto|manual|done 的结构化结果）在 core 层；本文件只做 CLI 编排
 * （stdout 输出与 exitCode 契约）。
 */
import { formatStateNextOutput, runStateNext } from '../../core/runtime/tasks/state-next.js';

export type StateNextCommandOptions = {
  repoRoot?: string;
};

/**
 * 运行 `state next`；按契约设置 process.exitCode。
 */
export async function stateNextCommand(
  changeName: string,
  options: StateNextCommandOptions,
): Promise<void> {
  const result = await runStateNext({
    changeName,
    repoRoot: options.repoRoot,
  });

  if (result.exitCode === 3) {
    console.error(`[state-next] 阻断：${result.message ?? '未知错误'}`);
    process.exitCode = 3;
    return;
  }

  for (const line of formatStateNextOutput(result)) {
    console.log(line);
  }
}
