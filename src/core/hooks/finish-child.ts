/**
 * finish-child：子任务 ship 收尾时的父任务联动。
 *
 * 定位：`ship` Step 7.1 在 `ship-cleanup` 清理自己**之前**调用（子任务的 `state.yaml` 此刻仍在）。
 * 逻辑：读子任务 `parent_task_id` —— 为 `'none'` 则独立任务、跳过；否则从父任务
 * `pending_children` 移除自己，父已无剩余子任务时归档父任务（`intention.md` 归档 + `ship-cleanup`）。
 *
 * 父任务的 `pending_children` 自 `split-children` 建成子任务后一直保留（作「未完成子任务追踪清单」），
 * 本函数是它的唯一收缩点：每个子任务 ship 时移除自己，最后一个 ship 时收缩到空并归档父。
 */
import { mkdir, copyFile } from 'fs/promises';
import path from 'path';

import { loadTaskState, patchTaskState } from '../config/task-state.js';
import { fileExists } from '../../utils/file-system.js';
import { runDeliveryCleanup } from './delivery-cleanup.js';

export type FinishChildResult = {
  exitCode: number;
  /** 是否归档了父任务（最后一个子任务） */
  archived_parent?: boolean;
  message?: string;
};

/** 归档父任务的 intention.md（拆分决策档案）到 `.polaris/archive/<parentId>/` */
async function archiveParentIntention(repoRoot: string, parentId: string): Promise<void> {
  const src = path.join(repoRoot, '.polaris', 'tasks', parentId, 'intention.md');
  if (!(await fileExists(src))) {
    return;
  }
  const archiveDir = path.join(repoRoot, '.polaris', 'archive', parentId);
  await mkdir(archiveDir, { recursive: true });
  await copyFile(src, path.join(archiveDir, 'intention.md'));
}

/**
 * 子任务 ship 收尾：从父 pending_children 移除自己；父已无剩余子任务则归档父任务。
 */
export async function finishChildTask(
  repoRoot: string,
  childTaskId: string,
): Promise<FinishChildResult> {
  const child = await loadTaskState(repoRoot, childTaskId);
  if (!child) {
    return { exitCode: 2, message: `子任务 state 读不到：${childTaskId}` };
  }
  const parentId = child.task_splitting?.parent_task_id ?? 'none';
  if (parentId === 'none' || parentId === '') {
    return { exitCode: 0, archived_parent: false, message: '无父任务（独立任务），跳过' };
  }

  const parent = await loadTaskState(repoRoot, parentId);
  if (!parent) {
    // 父任务已不存在（可能已归档），视为已收尾
    return {
      exitCode: 0,
      archived_parent: false,
      message: `父任务 ${parentId} 不存在（可能已归档）`,
    };
  }

  // 从父 pending_children 移除自己
  const remaining = (parent.task_splitting?.pending_children ?? []).filter(
    (c) => c.task_id !== childTaskId,
  );
  if (remaining.length > 0) {
    await patchTaskState(repoRoot, parentId, {
      task_splitting: { ...(parent.task_splitting ?? {}), pending_children: remaining },
    });
    return {
      exitCode: 0,
      archived_parent: false,
      message: `还剩 ${remaining.length} 个子任务在途`,
    };
  }

  // 最后一个子任务：归档父任务
  await patchTaskState(repoRoot, parentId, {
    task_splitting: { ...(parent.task_splitting ?? {}), pending_children: [] },
  });
  await archiveParentIntention(repoRoot, parentId);
  const cleanup = await runDeliveryCleanup(parentId, repoRoot, 'coding');
  if (cleanup.exitCode !== 0) {
    return {
      exitCode: cleanup.exitCode,
      message: `归档父任务清理失败：${cleanup.message ?? '未知'}`,
    };
  }
  return { exitCode: 0, archived_parent: true, message: `已归档父任务 ${parentId}` };
}
