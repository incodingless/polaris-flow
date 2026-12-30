/**
 * worktree-remove：清理已提交完成的 worktree（脏区阻断防丢代码；幂等）。
 * 提交已前移到 patch 修复收尾，本命令只做移除。
 */
import { execFileSync } from 'child_process';
import { access, mkdtemp, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { removeWorktree } from '../../src/core/integrations/git/git-worktree.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** git 辅助 */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** 主仓 + worktree（可选带未提交改动） */
async function setupWorktree(
  dirty: boolean,
): Promise<{ main: string; wt: string; branch: string }> {
  const main = await mkdtemp(path.join(os.tmpdir(), 'polaris-wtr-main-'));
  git(main, ['init', '-b', 'main']);
  git(main, ['config', 'user.email', 'test@example.com']);
  git(main, ['config', 'user.name', 'test']);
  await writeFile(path.join(main, 'seed.txt'), 'seed\n', 'utf-8');
  git(main, ['add', 'seed.txt']);
  git(main, ['commit', '-m', 'init']);

  const wtRoot = await mkdtemp(path.join(os.tmpdir(), 'polaris-wtr-list-'));
  const wt = path.join(wtRoot, 'fix-wt');
  const branch = 'feature/test-fix';
  git(main, ['worktree', 'add', '-b', branch, wt]);
  if (dirty) {
    await writeFile(path.join(wt, 'fix.txt'), 'fix\n', 'utf-8');
  } else {
    await writeFile(path.join(wt, 'fix.txt'), 'fix\n', 'utf-8');
    git(wt, ['add', '-A']);
    git(wt, ['commit', '-m', 'fix: done in patch']);
  }
  return { main, wt, branch };
}

describe('worktree removeWorktree', () => {
  it('已提交的 worktree 被移除，分支保留', async () => {
    const { main, wt, branch } = await setupWorktree(false);
    const result = await removeWorktree(wt);
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({ branch, removed: true });

    await expect(access(wt)).rejects.toThrow();
    // 分支仍在主仓，提交历史可追溯
    git(main, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]);
    expect(git(main, ['log', '--format=%s', branch])).toContain('fix: done in patch');
  });

  it('脏区（含未跟踪文件）阻断，不删除', async () => {
    const { wt } = await setupWorktree(true);
    const result = await removeWorktree(wt);
    expect(result.exitCode).toBe(1);
    expect(result.message).toMatch(/未提交/);
    // worktree 还在
    await expect(access(path.join(wt, 'seed.txt'))).resolves.toBeUndefined();
  });

  it('路径不存在时幂等跳过（removed=false）', async () => {
    const result = await removeWorktree('/tmp/polaris-wtr-not-exist-xyz');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.removed).toBe(false);
  });

  it('缺少路径时失败', async () => {
    const result = await removeWorktree('  ');
    expect(result.exitCode).toBe(1);
    expect(result.message).toMatch(/用法/);
  });
});
