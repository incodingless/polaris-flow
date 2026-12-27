/**
 * `finish-child` 单测 —— 子任务 ship 收尾时的父任务联动。
 *
 * 覆盖：
 *   1. 独立任务（parent_task_id=none）→ 跳过
 *   2. 父还有兄弟 → 只移除自己、不归档父
 *   3. 最后一个子任务 → 归档父任务（intention.md 归档 + 父清出游标）
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import {
  createDefaultTaskState,
  loadTaskState,
  saveTaskState,
} from '../../src/core/runtime/tasks/task-state.js';
import { loadWorkflowState } from '../../src/core/config/workflow-yaml-config.js';
import { finishChildTask } from '../../src/core/runtime/tasks/task-lifecycle.js';
import { runWorkflowEntry } from '../../src/core/hooks/workflow-entry.js';

async function tmpRepo(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-finish-child-'));
  await mkdir(path.join(dir, '.polaris'), { recursive: true });
  await writeFile(
    path.join(dir, '.polaris', 'config.yaml'),
    "lang: zh\nplatform: claude\nplugin_root: '.claude/skills/polaris'\n",
    'utf-8',
  );
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

async function register(root: string, taskId: string): Promise<void> {
  await runWorkflowEntry({
    op: 'append-active',
    skill: 'specify',
    kind: 'coding',
    repoRoot: root,
    taskId,
    startedAt: new Date().toISOString(),
  });
}

describe('finishChildTask', () => {
  it('独立任务（parent_task_id 为空 = 无父）→ 跳过', async () => {
    const root = await tmpRepo();
    const solo = createDefaultTaskState({ change_id: 'solo', phase: 'ship' });
    await saveTaskState(root, 'solo', solo);

    const result = await finishChildTask(root, 'solo');
    expect(result.exitCode).toBe(0);
    expect(result.archived_parent).toBe(false);
  });

  it('父还有兄弟 → 只移除自己、不归档父', async () => {
    const root = await tmpRepo();
    const parent = createDefaultTaskState({ change_id: 'p', phase: 'specify' });
    parent.task_splitting!.split_status = 'completed';
    parent.task_splitting!.pending_children = [
      { task_id: 'c1' },
      { task_id: 'c2' },
      { task_id: 'c3' },
    ];
    await saveTaskState(root, 'p', parent);
    await register(root, 'p');

    const c1 = createDefaultTaskState({ change_id: 'c1', phase: 'ship' });
    c1.task_splitting!.parent_task_id = 'p';
    await saveTaskState(root, 'c1', c1);
    await register(root, 'c1');

    const result = await finishChildTask(root, 'c1');
    expect(result.exitCode).toBe(0);
    expect(result.archived_parent).toBe(false);

    const reloaded = await loadTaskState(root, 'p');
    expect(reloaded?.task_splitting?.pending_children).toHaveLength(2);
    expect(reloaded?.task_splitting?.pending_children?.map((c) => c.task_id)).not.toContain('c1');

    const wf = await loadWorkflowState(root);
    expect(wf.coding_tasks.map((e) => e.task_id)).toContain('p');
  });

  it('最后一个子任务 → 归档父任务', async () => {
    const root = await tmpRepo();
    const parent = createDefaultTaskState({ change_id: 'p', phase: 'specify' });
    parent.task_splitting!.split_status = 'completed';
    parent.task_splitting!.pending_children = [{ task_id: 'c1' }];
    await saveTaskState(root, 'p', parent);
    await register(root, 'p');
    await writeFile(path.join(root, '.polaris', 'tasks', 'p', 'intention.md'), '拆分决策', 'utf-8');

    const c1 = createDefaultTaskState({ change_id: 'c1', phase: 'ship' });
    c1.task_splitting!.parent_task_id = 'p';
    await saveTaskState(root, 'c1', c1);
    await register(root, 'c1');

    const result = await finishChildTask(root, 'c1');
    expect(result.exitCode).toBe(0);
    expect(result.archived_parent).toBe(true);

    // 父清出游标
    const wf = await loadWorkflowState(root);
    expect(wf.coding_tasks.map((e) => e.task_id)).not.toContain('p');

    // intention.md 归档
    const archived = await readFile(
      path.join(root, '.polaris', 'archive', 'p', 'intention.md'),
      'utf-8',
    );
    expect(archived).toBe('拆分决策');
  });

  it('承接任务（无父、清单含自己）→ 从自己清单移除自己，无归档动作', async () => {
    const root = await tmpRepo();
    const carrier = createDefaultTaskState({ change_id: 'r', phase: 'ship' });
    carrier.task_splitting!.split_status = 'completed';
    carrier.task_splitting!.pending_children = [{ task_id: 'r' }, { task_id: 'c2' }];
    await saveTaskState(root, 'r', carrier);

    const result = await finishChildTask(root, 'r');
    expect(result.exitCode).toBe(0);
    expect(result.archived_parent).toBe(false);
    expect(result.message).toContain('承接任务收尾');

    const reloaded = await loadTaskState(root, 'r');
    expect(reloaded?.task_splitting?.pending_children?.map((c) => c.task_id)).toEqual(['c2']);
  });

  it('父 state 在 worktree（游标 worktree_path 回退）→ 兄弟 ship 正常收缩父清单', async () => {
    const mainRoot = await tmpRepo();
    const wtRoot = await mkdtemp(path.join(os.tmpdir(), 'polaris-finish-child-wt-'));

    // 父（承接任务）state 只存在于它的 worktree 里
    const parent = createDefaultTaskState({ change_id: 'p', phase: 'specify' });
    parent.task_splitting!.split_status = 'completed';
    parent.task_splitting!.pending_children = [
      { task_id: 'p' },
      { task_id: 'c1' },
      { task_id: 'c2' },
    ];
    await saveTaskState(wtRoot, 'p', parent);

    // 游标在主仓，p 条目带 worktree_path
    await runWorkflowEntry({
      op: 'append-active',
      skill: 'specify',
      kind: 'coding',
      repoRoot: mainRoot,
      taskId: 'p',
      worktreePath: wtRoot,
      startedAt: new Date().toISOString(),
    });

    const c1 = createDefaultTaskState({ change_id: 'c1', phase: 'ship' });
    c1.task_splitting!.parent_task_id = 'p';
    await saveTaskState(mainRoot, 'c1', c1);

    const result = await finishChildTask(mainRoot, 'c1', mainRoot);
    expect(result.exitCode).toBe(0);
    expect(result.message).toContain('还剩 2');

    const reloaded = await loadTaskState(wtRoot, 'p');
    expect(reloaded?.task_splitting?.pending_children?.map((c) => c.task_id)).toEqual(['p', 'c2']);
  });
});
