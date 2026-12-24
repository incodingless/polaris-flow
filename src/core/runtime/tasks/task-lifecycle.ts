/**
 * 子任务生命周期（hooks 域实现）：split-children（拆分建子任务）与 finish-child（ship 收尾联动）。
 *
 * - `createChildTasks`：specify 5.5.0 拆分出口调用（经 `split-children.mjs` 薄包装转发
 *   `polaris-flow split-children`）。子任务「出生即正式」—— 名字已在拆分清单里定好，直接
 *   `init(direct)` 建正式目录、跳过 draft，因此不碰 `draft-create` 的单 draft 锁。与
 *   `task-finalize` 同构：都是 `specify` 侧用底层原语做任务身份操作，不碰 `task-entry` 路由原语。
 * - `finishChildTask`：`ship` Step 7.1 在 `ship-cleanup` 清理自己**之前**调用（子任务的
 *   `state.yaml` 此刻仍在）。读子任务 `parent_task_id` —— 为空（模板缺省 = 无父）则独立任务、
 *   跳过；否则从父任务 `pending_children` 移除自己，父已无剩余子任务时归档父任务。
 *
 * 父任务的 `pending_children` 自子任务建成（split-children）后一直保留（作「未完成子任务追踪清单」），
 * `finishChildTask` 是它的唯一收缩点：每个子任务 ship 时移除自己，最后一个 ship 时收缩到空并归档父。
 */
import { mkdir, copyFile } from 'fs/promises';
import path from 'path';

import { loadTaskState, patchTaskState, type TaskState } from './task-state.js';
import { runDeliveryCleanup } from './ship-cleanup.js';
import { init } from './task-init.js';
import { runTaskStateEntry } from './task-state-entry.js';
import { runWorkflowEntry } from '../../hooks/workflow-entry.js';
import { getTaskArchiveDir, getTaskIntentionPath } from '../../config/polaris-paths.js';
import { fileExists } from '../../../utils/file-system.js';
import { localIso } from '../../../utils/time.js';

export type SplitChildrenResult = {
  exitCode: number;
  /** 成功创建（或已存在、幂等跳过）的子任务 task_id 列表 */
  created?: string[];
  message?: string;
};

export type FinishChildResult = {
  exitCode: number;
  /** 是否归档了父任务（最后一个子任务） */
  archived_parent?: boolean;
  message?: string;
};

/**
 * 拆分项合法的需求性质。**只允许这两个值**：`requirement_type` 决定子任务走
 * 业务验收（Given/When/Then）还是技术验收（契约 + 消费方 / 指标 / 结构等价），
 * 缺失或非法值一律阻断 —— 见 `validateChildren`。
 */
const VALID_REQUIREMENT_TYPES = ['business', 'technical'];

/**
 * 全量校验拆分项，**在任何子任务建成之前**执行。
 *
 * 为什么要前置校验而非边建边校验：边建边报会留下半成品子任务（前几个已建成正式目录并注册游标），
 * 恢复只能靠 diff 续建；而 `requirement_type` / `depends_on` 的缺陷属于拆分清单本身的错误，应整批打回重填。
 *
 * 依赖只允许引用**同一批拆分项**：跨任务依赖（引用已完成任务或批次外任务）没有完成判据 ——
 * 「是否完成」只能靠父任务 `pending_children` 的收缩来表达，批次外的 id 永远不会出现在该清单里。
 */
function validateChildren(
  pending: NonNullable<NonNullable<TaskState['task_splitting']>['pending_children']>,
): string | null {
  // ① 逐项：task_id 非空且不重复、性质合法
  const ids = new Set<string>();
  for (const [i, child] of pending.entries()) {
    const taskId = (child.task_id ?? '').trim();
    if (!taskId) {
      return `pending_children 第 ${i + 1} 项缺 task_id`;
    }
    if (ids.has(taskId)) {
      return `pending_children 含重复 task_id「${taskId}」`;
    }
    ids.add(taskId);
    const type = (child.requirement_type ?? '').trim();
    if (!VALID_REQUIREMENT_TYPES.includes(type)) {
      return `子任务 ${taskId} 的 requirement_type 为「${child.requirement_type ?? ''}」，须显式写成 business 或 technical`;
    }
  }

  // ② 依赖引用：必须指向本批拆分项、禁自引用
  for (const child of pending) {
    const taskId = (child.task_id ?? '').trim();
    for (const raw of child.depends_on ?? []) {
      const dep = (raw ?? '').trim();
      if (!dep) {
        return `子任务 ${taskId} 的 depends_on 含空值`;
      }
      if (dep === taskId) {
        return `子任务 ${taskId} 的 depends_on 含自身`;
      }
      if (!ids.has(dep)) {
        return `子任务 ${taskId} 依赖「${dep}」，它不在本批拆分项内（跨任务依赖无完成判据）`;
      }
    }
  }

  // ③ 无环：三色 DFS（依赖是「我要等谁」，环 = 永远都等不到）
  const graph = new Map<string, string[]>(
    pending.map((c) => [
      (c.task_id ?? '').trim(),
      (c.depends_on ?? []).map((d) => (d ?? '').trim()),
    ]),
  );
  const color = new Map<string, 0 | 1 | 2>();
  const visit = (id: string): string | null => {
    color.set(id, 1);
    for (const dep of graph.get(id) ?? []) {
      const c = color.get(dep) ?? 0;
      if (c === 1) {
        return `depends_on 成环：${id} → ${dep}`;
      }
      if (c === 0) {
        const cycle = visit(dep);
        if (cycle) {
          return cycle;
        }
      }
    }
    color.set(id, 2);
    return null;
  };
  for (const id of graph.keys()) {
    if ((color.get(id) ?? 0) === 0) {
      const cycle = visit(id);
      if (cycle) {
        return cycle;
      }
    }
  }
  return null;
}

/**
 * 逐个建子任务：init(direct) 建正式目录 → append-active 注册游标 → 写 parent_task_id / mode /
 * requirement_type / depends_on。全部成功后标记父任务 `split_status=completed`
 * （`pending_children` 保留作追踪清单）。
 */
export async function createChildTasks(
  repoRoot: string,
  parentTaskId: string,
): Promise<SplitChildrenResult> {
  const parent = await loadTaskState(repoRoot, parentTaskId);
  if (!parent) {
    return { exitCode: 2, message: `父任务 state 读不到：${parentTaskId}` };
  }
  const pending = parent.task_splitting?.pending_children ?? [];
  if (pending.length === 0) {
    return { exitCode: 0, created: [], message: '无待建子任务（pending_children 为空）' };
  }

  // 先全量校验，再建第一个子任务（任一拆分项性质缺失/非法 → 整批打回，不留半成品）
  const invalid = validateChildren(pending);
  if (invalid) {
    return { exitCode: 2, message: `${invalid}；已中止，未建任何子任务` };
  }

  const created: string[] = [];
  for (const child of pending) {
    const taskId = child.task_id.trim();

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

    // 写父子关系 + 档位 + 性质 + 依赖（mode 缺省 normal = 宁严；性质/依赖已在前置校验保证合法）
    // 无依赖写 `[]` 而非留空：读端只判空数组，不必区分「字段缺失」与「确实无依赖」。
    const sets = [
      `task_splitting.parent_task_id=${parentTaskId}`,
      `workflow.mode=${child.mode ?? 'normal'}`,
      `requirement.requirement_type=${child.requirement_type.trim()}`,
      `task_splitting.depends_on=${JSON.stringify((child.depends_on ?? []).map((d) => (d ?? '').trim()))}`,
    ];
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
    task_splitting: { ...(parent.task_splitting ?? {}), split_status: 'completed' },
  });

  return { exitCode: 0, created };
}

/** 归档父任务的 intention.md（拆分决策档案）到 `.polaris/archive/<parentId>/` */
async function archiveParentIntention(repoRoot: string, parentId: string): Promise<void> {
  const src = getTaskIntentionPath(repoRoot, parentId);
  if (!(await fileExists(src))) {
    return;
  }
  const archiveDir = getTaskArchiveDir(repoRoot, parentId);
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
  // 空串 = 无父（模板缺省）；存量任务的哨兵值 'none' 同样按无父处理
  const parentId = (child.task_splitting?.parent_task_id ?? '').trim();
  if (!parentId || parentId === 'none') {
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
