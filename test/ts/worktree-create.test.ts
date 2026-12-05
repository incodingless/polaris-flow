/**
 * worktree-create：worktree 检出**已存在**的 git-flow 功能分支；
 * 容器是项目同级目录 `<项目名>-worktree`，其下子目录名就是 task_id。
 */
import { execFileSync } from 'child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { create } from '../../src/core/hooks/worktree.js';
import { createFeatureBranch } from '../../src/core/hooks/git-branch.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** worktree 容器：项目同级 `<项目名>-worktree` */
function containerOf(main: string): string {
  return `${main}-worktree`;
}

/** 建一个 git-flow 已初始化的临时主仓：主目录停在 develop，带初始提交与任务目录 */
async function setupRepo(taskId: string): Promise<string> {
  const main = await mkdtemp(path.join(os.tmpdir(), 'polaris-wt-create-'));
  git(main, ['init', '-q', '-b', 'develop']);
  git(main, ['config', 'user.email', 'test@example.com']);
  git(main, ['config', 'user.name', 'test']);
  git(main, ['config', 'gitflow.branch.master', 'main']);
  git(main, ['config', 'gitflow.branch.develop', 'develop']);
  git(main, ['config', 'gitflow.prefix.feature', 'feature/']);
  await writeFile(path.join(main, 'seed.txt'), 'seed\n', 'utf-8');
  git(main, ['add', 'seed.txt']);
  git(main, ['commit', '-q', '-m', 'init']);
  const taskDir = path.join(main, '.polaris', 'tasks', taskId);
  await mkdir(taskDir, { recursive: true });
  await writeFile(path.join(taskDir, 'state.yaml'), `kind: coding\ntask_id: ${taskId}\n`, 'utf-8');
  return main;
}

const repos: string[] = [];

/** 清理临时主仓与它的同级 worktree 容器 */
afterEach(async () => {
  for (const repo of repos.splice(0)) {
    await rm(containerOf(repo), { recursive: true, force: true });
    await rm(repo, { recursive: true, force: true });
  }
});

describe('worktree create', () => {
  it('检出已存在的功能分支，worktree 落在同级容器下，任务目录搬进 worktree', async () => {
    const main = await setupRepo('fix-login-bug');
    repos.push(main);
    expect(createFeatureBranch('fix-login-bug', main, false).exitCode).toBe(0);

    const result = await create('fix-login-bug', main);
    expect(result.exitCode).toBe(0);
    const payload = result.payload!;
    expect(payload.target_path).toBe(path.join(containerOf(main), 'fix-login-bug'));
    expect(payload.target_branch).toBe('feature/fix-login-bug');

    // worktree 确实检出在该分支上，且与 develop 同一个提交
    expect(git(payload.target_path, ['branch', '--show-current']).trim()).toBe(
      'feature/fix-login-bug',
    );
    expect(git(payload.target_path, ['rev-parse', 'HEAD'])).toBe(
      git(main, ['rev-parse', 'develop']),
    );
    // 主目录没被切走
    expect(git(main, ['branch', '--show-current']).trim()).toBe('develop');

    // 调用方按 task_id 经 worktree_path 定位 state.yaml
    const state = await readFile(
      path.join(payload.target_path, '.polaris', 'tasks', 'fix-login-bug', 'state.yaml'),
      'utf-8',
    );
    expect(state).toContain(`branch: "feature/fix-login-bug"`);
    await expect(
      access(path.join(main, '.polaris', 'tasks', 'fix-login-bug.snapshot')),
    ).resolves.toBeUndefined();
  });

  it('功能分支前缀取自 git-flow 配置，不写死 feature/', async () => {
    const main = await setupRepo('feat-abc123');
    repos.push(main);
    git(main, ['config', 'gitflow.prefix.feature', 'feat/']);
    expect(createFeatureBranch('feat-abc123', main, false).exitCode).toBe(0);

    const result = await create('feat-abc123', main);
    expect(result.exitCode).toBe(0);
    expect(result.payload?.target_path).toBe(path.join(containerOf(main), 'feat-abc123'));
    expect(result.payload?.target_branch).toBe('feat/feat-abc123');
  });

  it('容器在项目之外，不再往仓库写 .gitignore 或产生提交', async () => {
    const main = await setupRepo('no-gitignore');
    repos.push(main);
    createFeatureBranch('no-gitignore', main, false);
    const developHead = git(main, ['rev-parse', 'develop']).trim();

    const result = await create('no-gitignore', main);
    expect(result.exitCode).toBe(0);

    expect(git(main, ['rev-parse', 'develop']).trim()).toBe(developHead);
    await expect(access(path.join(main, '.gitignore'))).rejects.toThrow();
  });

  it('功能分支不存在 → 阻断并指向 feature-branch-create，不建容器', async () => {
    const main = await setupRepo('missing-branch');
    repos.push(main);

    const result = await create('missing-branch', main);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('feature/missing-branch');
    expect(result.message).toContain('feature-branch-create');
    await expect(access(containerOf(main))).rejects.toThrow();
  });

  it('主目录还停在目标分支上 → 阻断并提示先切回 develop', async () => {
    const main = await setupRepo('stuck-on-feature');
    repos.push(main);
    // 工作目录模式建出的分支：主目录就停在它上面
    expect(createFeatureBranch('stuck-on-feature', main, true).exitCode).toBe(0);

    const result = await create('stuck-on-feature', main);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('切回 develop');
    await expect(access(containerOf(main))).rejects.toThrow();
  });

  it('未做 git flow 初始化 → 阻断', async () => {
    const main = await setupRepo('no-gitflow');
    repos.push(main);
    git(main, ['config', '--unset', 'gitflow.branch.develop']);

    const result = await create('no-gitflow', main);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('git flow init');
  });

  it('非法 task_id 仍阻断，不创建 worktree 容器', async () => {
    const main = await setupRepo('placeholder');
    repos.push(main);

    const result = await create('../escape', main);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('格式不合规');
    await expect(access(containerOf(main))).rejects.toThrow();
  });
});
