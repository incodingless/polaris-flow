/**
 * task-state 读写与 patch 单测。
 *
 * 覆盖：
 * 1. createDefaultTaskState 输出新结构骨架（对齐 state.example.yaml 默认值）
 * 2. patch 不丢未改字段
 * 3. saveTaskState 可回读
 */
import { mkdtemp, mkdir, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import {
  createDefaultTaskState,
  loadTaskState,
  patchTaskState,
  saveTaskState,
} from '../../src/core/runtime/tasks/task-state.js';
import { getTaskStatePath } from '../../src/core/config/polaris-paths.js';

describe('task-state', () => {
  it('createDefaultTaskState 含新结构骨架', () => {
    const state = createDefaultTaskState({ change_id: 'draft-1', phase: 'specify' });
    expect(state.change_id).toBe('draft-1');
    expect(state.language).toBe('zh');
    expect(state.workflow?.phase).toBe('specify');
    expect(state.runtime).toBeDefined();
    expect(state.runtime?.specify?.status).toBe('');
    expect(state.runtime?.specify?.intention_path).toBe('');
    expect(state.runtime?.deepread?.action).toBe('halt_and_wait');
    expect(state.runtime?.ship).toBeDefined();
    expect(state.runtime?.ship?.backfill).toBe('');
    expect(state.runtime?.design).not.toHaveProperty('draft_dir');
    expect(state.runtime?.verify?.constitution_compliance).toBe('');
    expect(state.runtime?.verify?.constitution_valid).toBe('none');
    expect(state.runtime?.verify?.build_command).toBe('');
    expect(state.runtime?.verify?.test_command).toBe('');
    expect(state.runtime?.verify?.test_source).toBe('');
    expect(state.runtime?.verify?.test_result).toBe('none');
    expect(state.runtime?.verify?.test_slots).toBe('');
    expect(state.runtime?.verify?.semantics_review).toBe('none');
    expect(state.runtime?.verify?.codereview_status).toBe('');
    expect(state.runtime?.verify?.risk_escalation_reason).toBe('');
    expect(state.runtime?.verify?.score_level).toBe('none');
    expect(state.runtime?.verify?.status).toBe('none');
    expect(state.runtime?.verify?.verify_mode).toBe('none');
    expect(state.runtime?.build?.build_mode).toBe('none');
    expect(state.runtime?.build?.review_mode).toBe('none');
    expect(state.runtime?.build?.final_review).toBe('none');
    expect(state.runtime?.build?.status).toBe('none');
    expect(state.runtime?.tasks?.plan_review_status).toBe('none');
    expect(state.runtime?.tasks?.status).toBe('none');
    expect(state.runtime?.tasks?.tdd_policy).toBe('none');
    expect(state.runtime?.design?.status).toBe('none');
    expect(state.runtime?.design?.outside_voice).toBe('none');
    expect(state.runtime?.ship?.status).toBe('none');
    expect(state.runtime?.ship?.harness_sync_result).toBe('none');
    expect(state.runtime?.ship?.openspec_archive_result).toBe('none');
    expect(state.runtime?.plan?.worktree_decision).toBe('');
    expect(state.runtime?.plan?.opsx_propose_status).toBe('');
    expect(state.runtime?.plan?.review_round).toBe(0);
    expect(state.runtime?.plan?.review_log_file).toBe('');
    expect(state.requirement?.requirement_type).toBe('none');
    expect(state.requirement?.complexity_level).toBe('none');
    expect(state.requirement?.risk_level).toBe('none');
    expect(state.requirement?.current_tier).toBe('none');
    expect(state.task_kind).toBe('none');
    const wf = state.workflow;
    expect(wf?.mode).toBe('none');
    expect(wf?.status).toBe('none');
    expect(wf?.tdd_mode).toBe('auto_by_task_type');
    expect(wf?.build_mode).toBe('none');
    expect(wf?.signals).toEqual([]);
    expect(wf?.mode_change).toEqual({ before: '', after: '', reason: '' });
    expect(wf?.started_at).toBe('');
    expect(wf?.enable_deep_design).toBe(false);
    expect(wf?.auto_transition).toBe(false);
    expect(wf?.artifact_review_mode).toBe('');
    expect(wf?.artifact_max_round).toBe(5);
    expect(wf?.verify_mode).toBe('none');
    const gitState = state.git;
    expect(gitState?.isolation).toBe('worktree');
    expect(gitState?.branch_mode).toBe('');
    expect(gitState?.branch).toBe('');
    expect(gitState?.worktree).toEqual({
      created_by_polaris_flow: false,
      path: '',
      origin_repo: '',
      created_at: '',
      status: '',
    });
    expect(state.work_dir).toBe('');
    expect(state).not.toHaveProperty('workflow_state');
    expect(state).not.toHaveProperty('context_compression');
    expect(state).not.toHaveProperty('review_mode');
    expect(state).not.toHaveProperty('build_mode');
  });

  it('patch 不丢未改字段', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-state-'));
    const taskId = 'feat-x';
    const statePath = getTaskStatePath(root, taskId);
    await mkdir(path.dirname(statePath), { recursive: true });
    await writeFile(
      statePath,
      [
        'change_id: "feat-x"',
        'workflow:',
        '  phase: design',
        'runtime:',
        '  specify:',
        '    intention_path: "openspec/changes/feat-x/intention.md"',
        '  build:',
        '    total_tasks: 3',
        '    completed_tasks: 1',
        '',
      ].join('\n'),
      'utf-8',
    );

    const loaded = await loadTaskState(root, taskId);
    expect(loaded?.runtime?.specify?.intention_path).toContain('intention.md');
    expect(loaded?.runtime?.build?.total_tasks).toBe(3);

    const patched = await patchTaskState(root, taskId, {
      workflow: { phase: 'build' },
      runtime: { build: { completed_tasks: 2 } },
    });
    expect(patched.workflow?.phase).toBe('build');
    expect(patched.runtime?.build?.completed_tasks).toBe(2);
    expect(patched.runtime?.build?.total_tasks).toBe(3);
    expect(patched.runtime?.specify?.intention_path).toContain('intention.md');
  });

  it('saveTaskState 可回读', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-save-'));
    const state = createDefaultTaskState({ change_id: 'c1', phase: 'plan' });
    await saveTaskState(root, 'c1', state);
    const loaded = await loadTaskState(root, 'c1');
    expect(loaded?.change_id).toBe('c1');
    expect(loaded?.workflow?.phase).toBe('plan');
    expect(loaded?.runtime?.plan).toBeDefined();
  });

  it('patch 写入 runtime.specify 不丢其他 runtime 块', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-patch-'));
    const taskId = 'patch-1';
    const initial = createDefaultTaskState({ change_id: taskId, phase: 'plan' });
    initial.runtime!.plan!.status = 'in_progress';
    initial.runtime!.plan!.review_round = 1;
    await saveTaskState(root, taskId, initial);

    const patched = await patchTaskState(root, taskId, {
      runtime: { specify: { intention_path: 'openspec/changes/patch-1/intention.md' } },
    });
    expect(patched.runtime?.specify?.intention_path).toContain('intention.md');
    expect(patched.runtime?.plan?.status).toBe('in_progress');
    expect(patched.runtime?.plan?.review_round).toBe(1);
  });

  it('requirement_type 缺省 none（未落盘），可覆盖为 technical 并回读', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-reqtype-'));
    const taskId = 'reqtype-1';
    const state = createDefaultTaskState({ change_id: taskId, phase: 'specify' });
    expect(state.requirement?.requirement_type).toBe('none');
    await saveTaskState(root, taskId, state);

    // 覆盖为 technical 后回读
    const patched = await patchTaskState(root, taskId, {
      requirement: { requirement_type: 'technical' },
    });
    expect(patched.requirement?.requirement_type).toBe('technical');
    const loaded = await loadTaskState(root, taskId);
    expect(loaded?.requirement?.requirement_type).toBe('technical');

    // 存量无该字段的文件加载后为 undefined（不补齐默认值），不崩
    const statePath = getTaskStatePath(root, 'legacy-nofield');
    await mkdir(path.dirname(statePath), { recursive: true });
    await writeFile(statePath, 'change_id: "legacy-nofield"\nworkflow:\n  phase: build\n', 'utf-8');
    const legacy = await loadTaskState(root, 'legacy-nofield');
    expect(legacy?.requirement?.requirement_type).toBeUndefined();
  });

  it('parent_task_id / split_status / pending_children 读写，存量无字段不崩', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-split-'));

    // 骨架默认值：parent_task_id=''（无父），split_status 空，pending_children 空
    const taskId = 'split-child-1';
    const state = createDefaultTaskState({ change_id: taskId, phase: 'specify' });
    expect(state.task_splitting?.parent_task_id).toBe('');
    expect(state.task_splitting?.split_status).toBe('');
    expect(state.task_splitting?.pending_children).toEqual([]);
    await saveTaskState(root, taskId, state);

    // 子任务：写 parent_task_id 并回读
    const child = await patchTaskState(root, taskId, {
      task_splitting: { parent_task_id: 'split-parent' },
    });
    expect(child.task_splitting?.parent_task_id).toBe('split-parent');
    expect((await loadTaskState(root, taskId))?.task_splitting?.parent_task_id).toBe(
      'split-parent',
    );

    // 父任务：写 split_status + pending_children 并回读
    const parentId = 'split-parent';
    const parentState = createDefaultTaskState({ change_id: parentId, phase: 'specify' });
    await saveTaskState(root, parentId, parentState);
    const pending = [
      {
        task_id: 'child-a',
        requirement_type: 'business',
        mode: 'normal',
        goal: 'g',
        acceptance: 'a',
      },
      {
        task_id: 'child-b',
        requirement_type: 'technical',
        mode: 'strict',
        depends_on: ['child-a'],
      },
    ];
    const parent = await patchTaskState(root, parentId, {
      task_splitting: { split_status: 'completed', pending_children: pending },
    });
    expect(parent.task_splitting?.split_status).toBe('completed');
    expect(parent.task_splitting?.pending_children).toHaveLength(2);
    expect(parent.task_splitting?.pending_children?.[1].depends_on).toEqual(['child-a']);
    const loadedParent = await loadTaskState(root, parentId);
    expect(loadedParent?.task_splitting?.split_status).toBe('completed');
    expect(loadedParent?.task_splitting?.pending_children?.[0].task_id).toBe('child-a');

    // 消费后清空
    const cleared = await patchTaskState(root, parentId, {
      task_splitting: { pending_children: [] },
    });
    expect(cleared.task_splitting?.pending_children).toEqual([]);

    // 存量无字段文件加载后为 undefined，不崩
    const legacyPath = getTaskStatePath(root, 'legacy-nofield-split');
    await mkdir(path.dirname(legacyPath), { recursive: true });
    await writeFile(
      legacyPath,
      'change_id: "legacy-nofield-split"\nworkflow:\n  phase: build\n',
      'utf-8',
    );
    const legacy = await loadTaskState(root, 'legacy-nofield-split');
    expect(legacy?.task_splitting?.parent_task_id).toBeUndefined();
    expect(legacy?.task_splitting?.split_status).toBeUndefined();
    expect(legacy?.task_splitting?.pending_children).toBeUndefined();
  });
});
