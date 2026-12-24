/**
 * harness-sync 运行时命令包装：把 worktree 的 .polaris 产物合回主仓
 * （core/hooks/harness-sync.ts），结构化结果经 emitHookResult 落终端。
 */
import { runHarnessSync, type HarnessSyncConflictMode } from '../../core/hooks/harness-sync.js';
import { emitHookResult } from './cli-emit-result.js';

/** harness-sync */
export async function harnessSyncCommand(
  worktreePath: string,
  originRepo: string,
  changeId: string,
  conflictMode?: string,
): Promise<void> {
  const mode = (conflictMode || '') as HarnessSyncConflictMode;
  const result = await runHarnessSync(worktreePath, originRepo, changeId, mode);
  emitHookResult(
    'harness-sync',
    {
      exitCode: result.exitCode,
      message: result.message,
      lines: result.lines,
      payload: {
        metrics_files: result.metrics_files,
        overrides_lines: result.overrides_lines,
        state_yaml: result.state_yaml,
        pre_design: result.pre_design,
      },
    },
    { blockLabel: '' },
  );
}
