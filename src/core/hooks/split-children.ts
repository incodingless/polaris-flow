/**
 * split-children：把拆分父任务的 `pending_children` 逐个建成正式子任务。
 *
 * 定位：`specify` 5.5.0 拆分出口调用（经 `split-children.mjs` 薄包装转发 `polaris-flow split-children`）。
 * 子任务「出生即正式」—— 名字已在拆分清单里定好，直接 `init(direct)` 建正式目录、跳过 draft，
 * 因此不碰 `draft-create` 的单 draft 锁。与 `task-finalize` 同构：都是 `specify` 侧用底层原语
 * 做任务身份操作，不碰 `task-entry` 路由原语。
 *
 * 建成后**不清空**父任务 `pending_children`：它转为「未完成子任务追踪清单」，每个子任务 ship 时
 * 从中移除自己，最后一个 ship 时归档父任务。
 */
import { loadTaskState, patchTaskState } from '../config/task-state.js';
import { init } from './task.js';
import { runTaskStateEntry } from './task-state-entry.js';
import { runWorkflowEntry } from './workflow-entry.js';
import { localIso } from '../../utils/time.js';

export type SplitChildrenResult = {
  exitCode: number;
  /** 成功创建（或已存在、幂等跳过）的子任务 task_id 列表 */
  created?: string[];
  message?: string;
};

/**
 * 逐个建子任务：init(direct) 建正式目录 → append-active 注册游标 → 写 parent_task_id / mode /
 * requirement_type。全部成功后标记父任务 `split_status=completed`（`pending_children` 保留作追踪清单）。
 */
export async function createChildTasks(
  repoRoot: string,
  parentTaskId: string,
): Promise<SplitChildrenResult> {
  const parent = await loadTaskState(repoRoot, parentTaskId);
  if (!parent) {
    return { exitCode: 2, message: `父任务 state 读不到：${parentTaskId}` };
  }
  const pending = parent.pending_children ?? [];
  if (pending.length === 0) {
    return { exitCode: 0, created: [], message: '无待建子任务（pending_children 为空）' };
  }

  const created: string[] = [];
  for (const child of pending) {
    const taskId = (child.task_id ?? '').trim();
    if (!taskId) {
      return { exitCode: 2, message: 'pending_children 含空 task_id，已中止' };
    }

    // 建正式目录（direct，跳过 draft；已存在则幂等跳过）
    const initRes = await init(repoRoot, 'coding', { taskId, direct: true });
    if (initRes.exitCode === 1 && initRes.payload?.status === 'existing') {
      created.push(taskId);
      continue;
    }
    if (initRes.exitCode !== 0) {
      return {
        exitCode: initRes.exitCode,
        message: `建子任务 ${taskId} 失败：${initRes.message ?? '未知错误'}`,
      };
    }

    // 注册游标（append-active 幂等）
    const registered = await runWorkflowEntry({
      op: 'append-active',
      skill: 'specify',
      kind: 'coding',
      repoRoot,
      taskId,
      startedAt: localIso(),
    });
    if (registered.exitCode !== 0) {
      return {
        exitCode: registered.exitCode,
        message: `注册子任务 ${taskId} 失败：${registered.message ?? '未知错误'}`,
      };
    }

    // 写父子关系 + 档位 + 性质（mode 缺省 normal = 宁严）
    const sets = [`parent_task_id=${parentTaskId}`, `workflow.mode=${child.mode ?? 'normal'}`];
    if (child.requirement_type) {
      sets.push(`requirement_type=${child.requirement_type}`);
    }
    const wrote = await runTaskStateEntry({
      op: 'set',
      repoRoot,
      taskId,
      kind: 'coding',
      sets,
      skill: 'specify',
    });
    if (wrote.exitCode !== 0) {
      return {
        exitCode: wrote.exitCode,
        message: `写子任务 ${taskId} state 失败：${wrote.message ?? '未知错误'}`,
      };
    }
    created.push(taskId);
  }

  // 标记拆分完成；pending_children **不清空** —— 它转作「未完成子任务追踪清单」：
  // 每个子任务 ship 时从父 pending_children 移除自己，最后一个 ship 时归档父任务。
  await patchTaskState(repoRoot, parentTaskId, {
    split_status: 'completed',
  });

  return { exitCode: 0, created };
}
