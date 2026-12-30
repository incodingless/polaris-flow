/**
 * draft-create / task-init / task-finalize 测试：草稿目录创建、按 kind 初始化任务与
 * specify finalize 改名（core/runtime/tasks/draft-create.ts、core/runtime/tasks/task-init.ts）。
 */
import { mkdir, writeFile, readFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runDraftCreate } from '../../src/core/runtime/tasks/draft-create.js';
import {
  init as runTaskInit,
  finalize as runTaskFinalize,
} from '../../src/core/runtime/tasks/task-init.js';
import { runWorkflowEntry } from '../../src/core/hooks/workflow-entry.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

describe('draft-create / task-init / task-finalize', () => {
  it('新建 draft；同 kind 重复则 existing', async () => {
    const root = await tmpDir('polaris-draft-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    const r1 = await runDraftCreate(root, 'coding');
    expect(r1.exitCode).toBe(0);
    if (r1.exitCode !== 0) return;
    const r2 = await runDraftCreate(root, 'coding');
    expect(r2.exitCode).toBe(1);
    if (r2.exitCode === 1) expect(r2.existing.length).toBeGreaterThan(0);
  });

  it('task-init coding 写 state；finalize 重命名并 rename-active', async () => {
    const root = await tmpDir('polaris-task-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      "lang: zh\nplatform: claude\nplugin_root: '.claude/skills/polaris'\n",
      'utf-8',
    );

    const init = await runTaskInit(root, 'coding');
    expect(init.exitCode).toBe(0);
    const draftName = String(init.payload?.draft_name);
    expect(draftName.startsWith('draft-')).toBe(true);
    expect(init.payload?.kind).toBe('coding');

    await runWorkflowEntry({
      op: 'append-active',
      skill: 'specify',
      kind: 'coding',
      repoRoot: root,
      taskId: draftName,
      phase: 'specify',
      worktreePath: '',
      startedAt: '2026-07-21T00:00:00Z',
    });

    await writeFile(
      path.join(root, '.polaris', 'tasks', draftName, 'intention.md'),
      '# intention: <TBD>\n',
      'utf-8',
    );

    const fin = await runTaskFinalize(root, draftName, 'feat-abc123');
    expect(fin.exitCode).toBe(0);
    const intention = await readFile(
      path.join(root, '.polaris', 'tasks', 'feat-abc123', 'intention.md'),
      'utf-8',
    );
    expect(intention).toContain('# intention: feat-abc123');

    const stateRaw = await readFile(
      path.join(root, '.polaris', 'tasks', 'feat-abc123', 'state.yaml'),
      'utf-8',
    );
    expect(stateRaw).toMatch(/change_id:\s*"?feat-abc123"?/);
    expect(stateRaw).toMatch(/phase:\s*specify/);
  });

  it('task-init requirement 须 --task-id，直建正式目录（无 draft）', async () => {
    const root = await tmpDir('polaris-req-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      'language: zh\nplatform: claude\n',
      'utf-8',
    );

    const missing = await runTaskInit(root, 'requirement');
    expect(missing.exitCode).toBe(2);

    const init = await runTaskInit(root, 'requirement', { taskId: 'refine-user-priv' });
    expect(init.exitCode).toBe(0);
    expect(init.payload?.kind).toBe('requirement');
    expect(init.payload?.task_id).toBe('refine-user-priv');
    expect(init.payload?.draft_name).toBeUndefined();

    const stateRaw = await readFile(
      path.join(root, '.polaris', 'tasks', 'refine-user-priv', 'state.yaml'),
      'utf-8',
    );
    expect(stateRaw).toMatch(/kind:\s*requirement/);
    expect(stateRaw).toMatch(/phase:\s*discovery/);
    expect(stateRaw).toMatch(/status:\s*"?in_progress"?/);

    const again = await runTaskInit(root, 'requirement', { taskId: 'refine-user-priv' });
    expect(again.exitCode).toBe(1);
  });

  it('task-init prototype 须 --task-id，直建正式目录（无 draft）', async () => {
    const root = await tmpDir('polaris-proto-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      'language: zh\nplatform: claude\n',
      'utf-8',
    );

    const missing = await runTaskInit(root, 'prototype');
    expect(missing.exitCode).toBe(2);

    const init = await runTaskInit(root, 'prototype', { taskId: 'contract-review-proto' });
    expect(init.exitCode).toBe(0);
    expect(init.payload?.kind).toBe('prototype');
    expect(init.payload?.task_id).toBe('contract-review-proto');
    expect(init.payload?.draft_name).toBeUndefined();

    const stateRaw = await readFile(
      path.join(root, '.polaris', 'tasks', 'contract-review-proto', 'state.yaml'),
      'utf-8',
    );
    expect(stateRaw).toMatch(/kind:\s*prototype/);
    expect(stateRaw).toMatch(/phase:\s*blueprint/);
    expect(stateRaw).toMatch(/status:\s*"?in_progress"?/);

    const again = await runTaskInit(root, 'prototype', { taskId: 'contract-review-proto' });
    expect(again.exitCode).toBe(1);
  });

  it('task-init testcase 落 testcases/ 并写 testcase_plan.md', async () => {
    const root = await tmpDir('polaris-tc-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      'language: zh\nplatform: claude\n',
      'utf-8',
    );

    const init = await runTaskInit(root, 'testcase');
    expect(init.exitCode).toBe(0);
    const draftName = String(init.payload?.draft_name);
    expect(init.payload?.kind).toBe('testcase');

    const plan = await readFile(
      path.join(root, '.polaris', 'testcases', draftName, 'testcase_plan.md'),
      'utf-8',
    );
    expect(plan).toContain('# testcase plan:');

    const stateRaw = await readFile(
      path.join(root, '.polaris', 'testcases', draftName, 'state.yaml'),
      'utf-8',
    );
    expect(stateRaw).toMatch(/kind:\s*testcase/);
    expect(stateRaw).toMatch(/phase:\s*discovery/);
  });

  it('跨 kind 不互阻：coding draft 存在时仍可 init requirement', async () => {
    const root = await tmpDir('polaris-cross-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      'language: zh\nplatform: claude\n',
      'utf-8',
    );

    const changeInit = await runTaskInit(root, 'coding');
    expect(changeInit.exitCode).toBe(0);

    const reqInit = await runTaskInit(root, 'requirement', { taskId: 'req-feature-x' });
    expect(reqInit.exitCode).toBe(0);
    expect(reqInit.payload?.kind).toBe('requirement');
    expect(reqInit.payload?.task_id).toBe('req-feature-x');

    const changeAgain = await runTaskInit(root, 'coding');
    expect(changeAgain.exitCode).toBe(1);
  });

  it('draft-create 拒绝 requirement / prototype（不使用 draft）', async () => {
    const root = await tmpDir('polaris-nodraft-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    const req = await runDraftCreate(root, 'requirement');
    expect(req.exitCode).toBe(2);
    const proto = await runDraftCreate(root, 'prototype');
    expect(proto.exitCode).toBe(2);
  });
});
