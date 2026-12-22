/**
 * workspace-fingerprint 测试：verify 证据链 SHA 记法的算法唯一出处。
 */
import { execFileSync } from 'child_process';
import { mkdir, writeFile, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runWorkspaceFingerprint } from '../../src/core/hooks/workspace-fingerprint.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function tmpGitRepo(prefix: string): Promise<string> {
  const root = await import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
  roots.push(root);
  const g = (args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  g(['init', '-q']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'user.name', 't']);
  return root;
}

describe('runWorkspaceFingerprint', () => {
  it('干净工作区 → evidence_sha = HEAD', async () => {
    const root = await tmpGitRepo('polaris-fp-clean-');
    await writeFile(path.join(root, 'a.txt'), 'hello\n', 'utf-8');
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', ['-C', root, 'commit', '-qm', 'init']);
    const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();

    const r = await runWorkspaceFingerprint(root);
    expect(r.exitCode).toBe(0);
    expect(r.payload!.head_sha).toBe(head);
    expect(r.payload!.dirty_count).toBe(0);
    expect(r.payload!.worktree_fingerprint).toBeNull();
    expect(r.payload!.evidence_sha).toBe(head);
  });

  it('脏工作区 → <HEAD>+dirty:<fp>；.polaris 不计入', async () => {
    const root = await tmpGitRepo('polaris-fp-dirty-');
    await writeFile(path.join(root, 'a.txt'), 'hello\n', 'utf-8');
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', ['-C', root, 'commit', '-qm', 'init']);

    await writeFile(path.join(root, 'a.txt'), 'changed\n', 'utf-8');
    await mkdir(path.join(root, '.polaris', 'tasks'), { recursive: true });
    await writeFile(path.join(root, '.polaris', 'tasks', 'x.yaml'), 'phase: verify\n', 'utf-8');

    const r = await runWorkspaceFingerprint(root);
    expect(r.exitCode).toBe(0);
    const p = r.payload!;
    expect(p.dirty_count).toBe(1); // 仅 a.txt；.polaris 排除
    expect(p.evidence_sha).toBe(`${p.head_sha}+dirty:${p.worktree_fingerprint}`);
    expect(p.worktree_fingerprint).toMatch(/^[0-9a-f]{12}$/);

    // 内容再变 → 指纹跟着变
    await writeFile(path.join(root, 'a.txt'), 'changed again\n', 'utf-8');
    const r2 = await runWorkspaceFingerprint(root);
    expect(r2.payload!.worktree_fingerprint).not.toBe(p.worktree_fingerprint);
  });

  it('无提交记录 → no-commit', async () => {
    const root = await tmpGitRepo('polaris-fp-nocommit-');
    await writeFile(path.join(root, 'a.txt'), 'x\n', 'utf-8');
    const r = await runWorkspaceFingerprint(root);
    expect(r.exitCode).toBe(0);
    expect(r.payload!.head_sha).toBe('no-commit');
    expect(r.payload!.evidence_sha).toBe('no-commit');
    expect(r.payload!.worktree_fingerprint).toBeNull();
  });

  it('非 git 目录 → exit 1', async () => {
    const root = await import('fs/promises').then((fs) =>
      fs.mkdtemp(path.join(os.tmpdir(), 'polaris-fp-nogit-')),
    );
    roots.push(root);
    const r = await runWorkspaceFingerprint(root);
    expect(r.exitCode).toBe(1);
  });
});
