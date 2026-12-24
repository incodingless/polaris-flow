/**
 * 任务生命周期族命令薄包装聚合：task-init / task-finalize / split-children / finish-child。
 */
import { getTaskKindLayout, parseTaskKind } from '../../core/config/task-kind-layout.js';
import { workflowTaskKindErrorMessage } from '../../core/config/workflow-state.js';
import { createChildTasks, finishChildTask } from '../../core/runtime/tasks/task-lifecycle.js';
import { init, finalize } from '../../core/hooks/task.js';

export type TaskInitCommandOptions = {
  kind: string;
  taskId?: string;
};

/** 运行 task-init */
export async function taskInitCommand(
  repoRoot: string,
  options: TaskInitCommandOptions,
): Promise<void> {
  const kind = parseTaskKind(options.kind);
  if (!kind) {
    console.error(`[task-init] 阻断：${workflowTaskKindErrorMessage()}`);
    process.exitCode = 2;
    return;
  }
  const layout = getTaskKindLayout(kind);
  if (!layout.usesDraft && !(options.taskId ?? '').trim()) {
    console.error(`[task-init] 阻断：kind=${kind} 不使用 draft，须提供 --task-id`);
    process.exitCode = 2;
    return;
  }
  const result = await init(repoRoot, kind, { taskId: options.taskId });
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[task-init] 阻断：${result.message}`);
  }
  process.exitCode = result.exitCode;
}

/** 运行 task-finalize */
export async function taskFinalizeCommand(
  repoRoot: string,
  draftName: string,
  changeId: string,
): Promise<void> {
  const result = await finalize(repoRoot, draftName, changeId);
  if (result.payload) {
    console.log(JSON.stringify(result.payload));
  }
  if (result.message) {
    console.error(`[task-finalize] 阻断：${result.message}`);
  }
  process.exitCode = result.exitCode;
}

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
