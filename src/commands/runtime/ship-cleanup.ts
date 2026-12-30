/**
 * ship-cleanup 运行时命令包装：删除 workflow active entry 与 .polaris 残留
 * （core/hooks/delivery-cleanup.ts），结构化结果经 emitHookResult 落终端。
 */
import type { WorkflowTaskKind } from '../../core/domain/types.js';
import { runDeliveryCleanup } from '../../core/runtime/tasks/ship-cleanup.js';
import {
  parseWorkflowTaskKind,
  workflowTaskKindErrorMessage,
} from '../../core/config/workflow-yaml-config.js';
import { emitHookResult } from './cli-emit-result.js';

/**
 * ship-cleanup。
 *
 * `--kind` 缺省 `coding` 仅为兼容旧调用；**对非 coding 任务必须显式传** ——
 * 写死 coding 会让「删条目」静默失败而档案照样被删（见 `delivery-cleanup.ts` 文件头）。
 */
export async function shipCleanupCommand(
  changeId: string,
  originRepo: string,
  options?: { kind?: string; dryRun?: boolean },
): Promise<void> {
  let kind: WorkflowTaskKind | undefined;
  if (options?.kind !== undefined) {
    const parsed = parseWorkflowTaskKind(options.kind);
    if (!parsed) {
      emitHookResult(
        'ship-cleanup',
        { exitCode: 1, message: workflowTaskKindErrorMessage() },
        { blockLabel: '' },
      );
      return;
    }
    kind = parsed;
  }

  const result = await runDeliveryCleanup(changeId, originRepo, kind, {
    dryRun: options?.dryRun,
  });
  emitHookResult(
    'ship-cleanup',
    {
      exitCode: result.exitCode,
      message: result.message,
      payload: result.plan?.ok
        ? {
            task_id: changeId,
            kind: result.plan.kind,
            entry: result.plan.entry,
            will_delete: result.plan.willDelete,
            dry_run: options?.dryRun === true,
          }
        : undefined,
    },
    { blockLabel: '' },
  );
}
