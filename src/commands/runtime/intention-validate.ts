/**
 * `polaris intention-validate` 命令：输出走 emitHookResult 统一适配。
 */
import { runIntentionValidate } from '../../core/hooks/intention-validate.js';
import { emitHookResult } from './cli-emit-result.js';

/** 运行 intention-validate：stdout JSON / stderr 阻断信息 / exitCode */
export async function intentionValidateCommand(filePath: string): Promise<void> {
  const result = await runIntentionValidate(filePath);
  emitHookResult('intention-validate', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}
