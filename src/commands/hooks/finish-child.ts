/**
 * `polaris-flow finish-child` 命令：子任务 ship 收尾时的父任务联动。
 */
import { finishChildTask } from '../../core/hooks/finish-child.js';

/** 运行 finish-child */
export async function finishChildCommand(repoRoot: string, childTaskId: string): Promise<void> {
  const result = await finishChildTask(repoRoot, childTaskId);
  if (result.archived_parent !== undefined) {
    console.log(JSON.stringify({ archived_parent: result.archived_parent }));
  }
  if (result.message) {
    console.error(`[finish-child] ${result.message}`);
  }
  process.exitCode = result.exitCode;
}
