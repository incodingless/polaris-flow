/**
 * update 的执行位置门禁（resolveLinkedWorktreeMainRepo）：
 * 链接 worktree → 返回主仓根；主仓或非 git 目录 → null。
 * update 据此拒绝在 worktree 内执行，技能与配置只维护主仓一份。
 */
import { execFileSync } from 'child_process';
import { mkdtemp, realpath, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { resolveLinkedWorktreeMainRepo } from '../../src/core/config/workflow-state.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** 建一个带初始提交的临时主仓 */
async function setupRepo(prefix: string): Promise<string> {
  const main = await mkdtemp(path.join(os.tmpdir(), prefix));
  git(main, ['init', '-q', '-b', 'develop']);
  git(main, ['config', 'user.email', 'test@example.com']);
  git(main, ['config', 'user.name', 'test']);
  await writeFile(path.join(main, 'seed.txt'), 'seed\n', 'utf-8');
  git(main, ['add', 'seed.txt']);
  git(main, ['commit', '-q', '-m', 'init']);
  return main;
}

const dirs: string[] = [];

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe('resolveLinkedWorktreeMainRepo', () => {
  it('非 git 目录返回 null', async () => {
    const plain = await mkdtemp(path.join(os.tmpdir(), 'polaris-wt-guard-plain-'));
    dirs.push(plain);
    expect(resolveLinkedWorktreeMainRepo(plain)).toBeNull();
  });

  it('主仓本身返回 null', async () => {
    const main = await setupRepo('polaris-wt-guard-main-');
    dirs.push(main);
    expect(resolveLinkedWorktreeMainRepo(main)).toBeNull();
  });

  it('链接 worktree 返回主仓根路径', async () => {
    const main = await setupRepo('polaris-wt-guard-wt-');
    dirs.push(main);
    git(main, ['branch', 'feature/x']);
    const wt = path.join(main, '.worktree', 'x');
    git(main, ['worktree', 'add', wt, 'feature/x']);
    dirs.push(wt);

    // macOS 的 /var 是 /private/var 的符号链接，git 输出的是解析后的真实路径
    expect(resolveLinkedWorktreeMainRepo(wt)).toBe(await realpath(main));
  });
});
