/**
 * worktree-create：change_id 缺少 hash 后缀时自动补齐，任务目录名保持不变。
 */
import { execFileSync } from 'child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { create } from '../../src/core/hooks/worktree.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** 建带初始提交与任务目录的临时主仓 */
async function setupRepo(taskId: string): Promise<string> {
  const main = await mkdtemp(path.join(os.tmpdir(), 'polaris-wt-create-'));
  git(main, ['init', '-b', 'main']);
  git(main, ['config', 'user.email', 'test@example.com']);
  git(main, ['config', 'user.name', 'test']);
  await writeFile(path.join(main, 'seed.txt'), 'seed\n', 'utf-8');
  git(main, ['add', 'seed.txt']);
  git(main, ['commit', '-m', 'init']);
  const taskDir = path.join(main, '.polaris', 'tasks', taskId);
  await mkdir(taskDir, { recursive: true });
  await writeFile(path.join(taskDir, 'state.yaml'), `kind: coding\ntask_id: ${taskId}\n`, 'utf-8');
  return main;
}

const repos: string[] = [];

/** 清理临时主仓（worktree 位于其中，随主仓一并删除） */
afterEach(async () => {
  for (const repo of repos.splice(0)) {
    await rm(repo, { recursive: true, force: true });
  }
});

describe('worktree create', () => {
  it('无 hash 后缀时补 6 位随机 hex，任务目录仍用原 change_id', async () => {
    const main = await setupRepo('fix-login-bug');
    repos.push(main);

    const result = await create('fix-login-bug', main);
    expect(result.exitCode).toBe(0);
    const payload = result.payload!;
    const suffix = /fix-login-bug-([0-9a-f]{6})$/.exec(payload.target_path)?.[1];
    expect(suffix).toMatch(/^[0-9a-f]{6}$/);
    expect(payload.target_path).toBe(path.join(main, '.worktrees', `fix-login-bug-${suffix}`));
    expect(payload.target_branch).toBe(`feature/fix-login-bug-${suffix}`);

    // 调用方按原 task_id 经 worktree_path 定位 state.yaml，目录名不能被改成带 hash 的新 id
    const state = await readFile(
      path.join(payload.target_path, '.polaris', 'tasks', 'fix-login-bug', 'state.yaml'),
      'utf-8',
    );
    expect(state).toContain(`branch: "${payload.target_branch}"`);
    await expect(
      access(path.join(main, '.polaris', 'tasks', 'fix-login-bug.snapshot')),
    ).resolves.toBeUndefined();
  });

  it('已有 hash 后缀时原样使用 worktree 目录与分支', async () => {
    const main = await setupRepo('feat-abc123');
    repos.push(main);

    const result = await create('feat-abc123', main);
    expect(result.exitCode).toBe(0);
    expect(result.payload?.target_path).toBe(path.join(main, '.worktrees', 'feat-abc123'));
    expect(result.payload?.target_branch).toBe('feature/feat-abc123');
  });

  it('非法 change_id 仍阻断，不创建 worktree 目录', async () => {
    const main = await setupRepo('placeholder');
    repos.push(main);

    const result = await create('../escape', main);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('格式不合规');
    await expect(access(path.join(main, '.worktrees'))).rejects.toThrow();
  });
});
