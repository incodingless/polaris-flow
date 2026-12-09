/**
 * `polaris-flow split-children` 命令：拆分父任务的 pending_children 建成正式子任务。
 */
import { createChildTasks } from '../../core/hooks/split-children.js';

/** 运行 split-children */
export async function splitChildrenCommand(repoRoot: string, parentTaskId: string): Promise<void> {
  const result = await createChildTasks(repoRoot, parentTaskId);
  if (result.created) {
    console.log(JSON.stringify({ created: result.created }));
  }
  if (result.message) {
    console.error(`[split-children] ${result.message}`);
  }
  process.exitCode = result.exitCode;
}
