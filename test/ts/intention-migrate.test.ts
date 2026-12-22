/**
 * intention-migrate 测试：迁入 + state 同步原子完成（plan 4.5 / tasks 2.0 共用）。
 */
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runIntentionMigrate } from '../../src/core/hooks/intention-migrate.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function tmpRoot(): Promise<string> {
  const root = await import('fs/promises').then((fs) =>
    fs.mkdtemp(path.join(os.tmpdir(), 'polaris-mig-')),
  );
  roots.push(root);
  return root;
}

async function setupState(root: string, taskId: string): Promise<string> {
  const dir = path.join(root, '.polaris', 'tasks', taskId);
  await mkdir(dir, { recursive: true });
  const statePath = path.join(dir, 'state.yaml');
  await writeFile(statePath, 'task_id: x\nphase: plan\n', 'utf-8');
  return statePath;
}

async function readStateField(statePath: string): Promise<unknown> {
  const text = await readFile(statePath, 'utf-8');
  return /intention_path:\s*(\S+)/.exec(text)?.[1] ?? null;
}

describe('runIntentionMigrate', () => {
  it('moved：迁入 + 写 state + 删源 + 建 reviews 目录', async () => {
    const root = await tmpRoot();
    const statePath = await setupState(root, 't1');
    const src = path.join(root, '.polaris', 'tasks', 't1', 'intention.md');
    await writeFile(src, '# intention: t1\n', 'utf-8');

    const r = await runIntentionMigrate({ repoRoot: root, taskId: 't1' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.action).toBe('moved');
    const dest = path.join(root, 'openspec', 'changes', 't1', 'intention.md');
    expect(r.payload!.intention_path).toBe(dest);
    await expect(readFile(dest, 'utf-8')).resolves.toBe('# intention: t1\n');
    // 源已删、reviews 已建、state 字段已指向新路径
    await expect(readFile(src, 'utf-8')).rejects.toThrow();
    await expect(
      import('fs/promises').then((fs) =>
        fs.stat(path.join(root, 'openspec', 'changes', 't1', 'reviews')),
      ),
    ).resolves.toBeTruthy();
    await expect(readStateField(statePath)).resolves.toBe('openspec/changes/t1/intention.md');
  });

  it('already_migrated：目标已在、源已无 → 补齐 state 字段', async () => {
    const root = await tmpRoot();
    const statePath = await setupState(root, 't2');
    const dest = path.join(root, 'openspec', 'changes', 't2', 'intention.md');
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, '# intention: t2\n', 'utf-8');

    const r = await runIntentionMigrate({ repoRoot: root, taskId: 't2' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.action).toBe('already_migrated');
    expect(r.payload!.state_set).toBe(true);
    await expect(readStateField(statePath)).resolves.toBe('openspec/changes/t2/intention.md');
  });

  it('skipped_no_source：两侧都没有 → 不动 state（fallback 场景）', async () => {
    const root = await tmpRoot();
    const statePath = await setupState(root, 't3');

    const r = await runIntentionMigrate({ repoRoot: root, taskId: 't3' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.action).toBe('skipped_no_source');
    expect(r.payload!.state_set).toBe(false);
    await expect(readStateField(statePath)).resolves.toBeNull();
  });

  it('缺 task-id 或 repo_root 不存在 → exit 2', async () => {
    const root = await tmpRoot();
    expect((await runIntentionMigrate({ repoRoot: root, taskId: '' })).exitCode).toBe(2);
    expect(
      (await runIntentionMigrate({ repoRoot: path.join(root, 'nope'), taskId: 't' })).exitCode,
    ).toBe(2);
  });
});
