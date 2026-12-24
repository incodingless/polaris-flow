/**
 * `polaris draft-create` 命令：kind 解析收敛在 core 的 runDraftCreate 入口，本层只组装输出。
 */
import { runDraftCreate } from '../../core/runtime/tasks/draft-create.js';
import { emitHookResult } from './cli-emit-result.js';

/** 运行 draft-create 并设置 exitCode / stdout JSON */
export async function draftCreateCommand(repoRoot: string, kindRaw: string): Promise<void> {
  const result = await runDraftCreate(repoRoot, kindRaw);
  if (result.exitCode === 0) {
    emitHookResult('draft-create', {
      exitCode: 0,
      payload: { kind: kindRaw, draft_name: result.draft_name, draft_dir: result.draft_dir },
    });
  } else if (result.exitCode === 1) {
    emitHookResult('draft-create', {
      exitCode: 1,
      payload: { kind: kindRaw, existing: result.existing },
    });
  } else {
    emitHookResult('draft-create', { exitCode: result.exitCode, message: result.error ?? '' });
  }
}
