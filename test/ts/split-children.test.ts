/**
 * `split-children` 单测 —— 拆分父任务的 pending_children 建成正式子任务。
 *
 * 覆盖：
 *   1. 父拆 3 → 建 3 个正式任务，各自 parent_task_id / mode / requirement_type 正确，
 *      父 pending_children 保留作追踪清单 + split_status=completed，游标注册 3 个子任务
 *   2. pending_children 为空 → exit 0，无副作用
 *   3. 父任务 state 读不到 → exit 2
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import {
  createDefaultTaskState,
  loadTaskState,
  saveTaskState,
} from '../../src/core/config/task-state.js';
import { loadWorkflowState } from '../../src/core/config/workflow-state.js';
import { createChildTasks } from '../../src/core/hooks/split-children.js';

async function tmpRepo(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-split-children-'));
  await mkdir(path.join(dir, '.polaris'), { recursive: true });
  // init(direct) 依赖 .polaris/config.yaml（缺则 exit 2）
  await writeFile(
    path.join(dir, '.polaris', 'config.yaml'),
    "lang: zh\nplatform: claude\nplugin_root: '.claude/skills/polaris'\n",
    'utf-8',
  );
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

describe('createChildTasks', () => {
  it('父拆 3 → 建 3 个正式子任务，父子关系与档位性质正确，父清单清空', async () => {
    const root = await tmpRepo();
    const parentId = 'order-export';
    const parent = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    parent.pending_children = [
      { task_id: 'order-export-api', requirement_type: 'business', mode: 'normal' },
      { task_id: 'order-export-permission', requirement_type: 'business', mode: 'normal' },
      { task_id: 'order-export-audit', requirement_type: 'technical', mode: 'strict' },
    ];
    await saveTaskState(root, parentId, parent);

    const result = await createChildTasks(root, parentId);
    expect(result.exitCode).toBe(0);
    expect(result.created).toEqual([
      'order-export-api',
      'order-export-permission',
      'order-export-audit',
    ]);

    // 子任务 parent_task_id / mode / requirement_type 正确
    const api = await loadTaskState(root, 'order-export-api');
    expect(api?.parent_task_id).toBe(parentId);
    expect(api?.workflow?.mode).toBe('normal');
    expect(api?.requirement_type).toBe('business');
    const audit = await loadTaskState(root, 'order-export-audit');
    expect(audit?.parent_task_id).toBe(parentId);
    expect(audit?.workflow?.mode).toBe('strict');
    expect(audit?.requirement_type).toBe('technical');

    // 父任务 pending_children 保留作追踪清单 + split_status=completed
    const reloadedParent = await loadTaskState(root, parentId);
    expect(reloadedParent?.pending_children).toHaveLength(3);
    expect(reloadedParent?.split_status).toBe('completed');

    // 游标注册了三个子任务
    const wf = await loadWorkflowState(root);
    const ids = (wf.coding_tasks ?? []).map((e) => e.task_id).sort();
    expect(ids).toEqual(
      ['order-export-api', 'order-export-audit', 'order-export-permission'].sort(),
    );
  });

  it('pending_children 为空 → exit 0，无副作用', async () => {
    const root = await tmpRepo();
    const parentId = 'empty-parent';
    const parent = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    await saveTaskState(root, parentId, parent);

    const result = await createChildTasks(root, parentId);
    expect(result.exitCode).toBe(0);
    expect(result.created).toEqual([]);
    // 父任务未被改动（仍无 split_status）
    expect((await loadTaskState(root, parentId))?.split_status).toBeUndefined();
  });

  it('父任务 state 读不到 → exit 2', async () => {
    const root = await tmpRepo();
    const result = await createChildTasks(root, 'nonexistent');
    expect(result.exitCode).toBe(2);
  });
});
