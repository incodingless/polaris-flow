/**
 * `split-children` 单测 —— 拆分父任务的 pending_children 建成正式子任务。
 *
 * 覆盖：
 *   1. 父拆 3 → 建 3 个正式任务，各自 parent_task_id / mode / requirement_type 正确，
 *      父 pending_children 保留作追踪清单 + split_status=completed，游标注册 3 个子任务
 *   2. pending_children 为空 → exit 0，无副作用
 *   3. 父任务 state 读不到 → exit 2
 *   4. 拆分项 requirement_type 缺失 → exit 2，且**未建任何子任务**（整批打回）
 *   5. 拆分项 requirement_type 非法（如 NFR）→ exit 2，且未建任何子任务
 *   6. depends_on 落子任务 state（无依赖写 `[]`）
 *   7. depends_on 引用批次外 / 自身 / 成环 / task_id 重复 → exit 2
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
  type PendingChild,
} from '../../src/core/runtime/tasks/task-state.js';
import { loadWorkflowState } from '../../src/core/config/workflow-yaml-config.js';
import { createChildTasks } from '../../src/core/runtime/tasks/task-lifecycle.js';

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
    parent.task_splitting!.pending_children = [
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
    expect(api?.task_splitting?.parent_task_id).toBe(parentId);
    expect(api?.workflow?.mode).toBe('normal');
    expect(api?.requirement?.requirement_type).toBe('business');
    const audit = await loadTaskState(root, 'order-export-audit');
    expect(audit?.task_splitting?.parent_task_id).toBe(parentId);
    expect(audit?.workflow?.mode).toBe('strict');
    expect(audit?.requirement?.requirement_type).toBe('technical');

    // 父任务 pending_children 保留作追踪清单 + split_status=completed
    const reloadedParent = await loadTaskState(root, parentId);
    expect(reloadedParent?.task_splitting?.pending_children).toHaveLength(3);
    expect(reloadedParent?.task_splitting?.split_status).toBe('completed');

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
    // 父任务未被改动（split_status 仍为空）
    expect((await loadTaskState(root, parentId))?.task_splitting?.split_status).toBe('');
  });

  it('父任务 state 读不到 → exit 2', async () => {
    const root = await tmpRepo();
    const result = await createChildTasks(root, 'nonexistent');
    expect(result.exitCode).toBe(2);
  });

  // 下面两例模拟「手写 state.yaml 的拆分清单写错」：类型层已必填，运行时仍须拦住落盘数据
  it('拆分项缺 requirement_type → exit 2，一个子任务都不建', async () => {
    const root = await tmpRepo();
    const parentId = 'missing-type';
    const parent = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    parent.task_splitting!.pending_children = [
      { task_id: 'child-a', requirement_type: 'business', mode: 'normal' },
      { task_id: 'child-b', mode: 'normal' } as unknown as PendingChild,
    ];
    await saveTaskState(root, parentId, parent);

    const result = await createChildTasks(root, parentId);
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain('child-b');
    expect(result.message).toContain('business 或 technical');
    // 整批打回：前一项也没建
    expect(await loadTaskState(root, 'child-a')).toBeNull();
    expect(await loadTaskState(root, 'child-b')).toBeNull();
    // 父任务未被标记完成
    expect((await loadTaskState(root, parentId))?.task_splitting?.split_status).toBe('');
  });

  it('拆分项 requirement_type 非法（NFR）→ exit 2，一个子任务都不建', async () => {
    const root = await tmpRepo();
    const parentId = 'illegal-type';
    const parent = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    parent.task_splitting!.pending_children = [
      { task_id: 'child-c', requirement_type: 'NFR', mode: 'strict' },
    ];
    await saveTaskState(root, parentId, parent);

    const result = await createChildTasks(root, parentId);
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain('child-c');
    expect(await loadTaskState(root, 'child-c')).toBeNull();
  });

  it('depends_on 写入子任务 state；无依赖写空数组', async () => {
    const root = await tmpRepo();
    const parentId = 'deps-parent';
    const parent = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    parent.task_splitting!.pending_children = [
      { task_id: 'c-comp', requirement_type: 'technical', mode: 'normal' },
      {
        task_id: 'c-feature',
        requirement_type: 'business',
        mode: 'normal',
        depends_on: ['c-comp'],
      },
    ];
    await saveTaskState(root, parentId, parent);

    const result = await createChildTasks(root, parentId);
    expect(result.exitCode).toBe(0);

    expect((await loadTaskState(root, 'c-comp'))?.task_splitting?.depends_on).toEqual([]);
    expect((await loadTaskState(root, 'c-feature'))?.task_splitting?.depends_on).toEqual([
      'c-comp',
    ]);
  });

  const badDeps: Array<[string, string, string]> = [
    ['引用批次外任务', 'dep-outside', '依赖「ghost-task」，它不在本批拆分项内'],
    ['引用自身', 'dep-self', '的 depends_on 含自身'],
    ['成环', 'dep-cycle', 'depends_on 成环'],
    ['task_id 重复', 'dep-dup', '含重复 task_id'],
  ];

  for (const [name, label, expectedMessage] of badDeps) {
    it(`depends_on 非法（${name}）→ exit 2，一个子任务都不建`, async () => {
      const root = await tmpRepo();
      const parent = createDefaultTaskState({ change_id: label, phase: 'specify' });
      const base = { requirement_type: 'business', mode: 'normal' as const };
      parent.task_splitting!.pending_children =
        label === 'dep-dup'
          ? [
              { task_id: 'c-same', ...base, depends_on: [] },
              { task_id: 'c-same', ...base, depends_on: [] },
            ]
          : label === 'dep-cycle'
            ? [
                { task_id: 'c-x', ...base, depends_on: ['c-y'] },
                { task_id: 'c-y', ...base, depends_on: ['c-x'] },
              ]
            : label === 'dep-self'
              ? [{ task_id: 'c-self', ...base, depends_on: ['c-self'] }]
              : [{ task_id: 'c-out', ...base, depends_on: ['ghost-task'] }];
      await saveTaskState(root, label, parent);

      const result = await createChildTasks(root, label);
      expect(result.exitCode).toBe(2);
      expect(result.message).toContain(expectedMessage);
      expect((await loadTaskState(root, label))?.task_splitting?.split_status).toBe('');
    });
  }
});
