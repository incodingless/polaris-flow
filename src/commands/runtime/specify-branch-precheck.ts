/**
 * specify-branch-precheck 命令包装：specify 4.2 分支准备的机械前置检查（幂等分类 /
 * 分支模型推导 / 主目录占用扫描），core 返回结构化结果，本层经 emitHookResult 落终端。
 */
import { runSpecifyBranchPrecheck } from '../../core/hooks/specify-branch-precheck.js';
import { emitHookResult } from './cli-emit-result.js';

/**
 * 运行 specify-branch-precheck：payload = 幂等分类 + 分支模型 + 占用判定的 JSON。
 */
export async function specifyBranchPrecheckCommand(
  repoRoot: string,
  options: { statePath?: string; taskId?: string } = {},
): Promise<void> {
  const result = await runSpecifyBranchPrecheck({
    repoRoot,
    statePath: options.statePath,
    taskId: options.taskId,
  });
  emitHookResult('specify-branch-precheck', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}
