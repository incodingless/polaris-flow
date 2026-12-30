/**
 * 任务生命周期族命令薄包装聚合：task-init / task-finalize / split-children / finish-child。
 * kind 解析与 usesDraft/taskId 校验全部收敛在 core（hooks/task.ts 的 init 入口），
 * 本层只做「调 core → emitHookResult」。
 */
import { createChildTasks, finishChildTask } from '../../core/runtime/tasks/task-lifecycle.js';
import { init, finalize } from '../../core/runtime/tasks/task-init.js';
import { emitHookResult } from './cli-emit-result.js';

export type TaskInitCommandOptions = {
  kind: string;
  taskId?: string;
};

/** 运行 task-init */
export async function taskInitCommand(
  repoRoot: string,
  options: TaskInitCommandOptions,
): Promise<void> {
  const result = await init(repoRoot, options.kind, { taskId: options.taskId });
  emitHookResult('task-init', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** 运行 task-finalize */
export async function taskFinalizeCommand(
  repoRoot: string,
  draftName: string,
  changeId: string,
): Promise<void> {
  const result = await finalize(repoRoot, draftName, changeId);
  emitHookResult('task-finalize', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}

/** 运行 split-children */
export async function splitChildrenCommand(repoRoot: string, parentTaskId: string): Promise<void> {
  const result = await createChildTasks(repoRoot, parentTaskId);
  emitHookResult(
    'split-children',
    {
      exitCode: result.exitCode,
      payload: result.created ? { created: result.created } : undefined,
      message: result.message,
    },
    { blockLabel: '' },
  );
}

/** 运行 finish-child（mainRepoRoot = 主仓根，游标所在；缺省同 repoRoot） */
export async function finishChildCommand(
  repoRoot: string,
  childTaskId: string,
  mainRepoRoot?: string,
): Promise<void> {
  const result = await finishChildTask(repoRoot, childTaskId, mainRepoRoot);
  emitHookResult(
    'finish-child',
    {
      exitCode: result.exitCode,
      payload:
        result.archived_parent !== undefined
          ? { archived_parent: result.archived_parent }
          : undefined,
      message: result.message,
    },
    { blockLabel: '' },
  );
}
