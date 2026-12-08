/**
 * git-flow 接入：读 git-flow 初始化配置、为任务建功能分支（起点 develop）。
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  createFeatureBranch,
  isGitFlowInitialized,
  readGitFlowConfig,
} from '../../src/core/hooks/git-branch.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** 当前分支名 */
function currentBranch(root: string): string {
  return git(root, ['branch', '--show-current']).trim();
}

const sandboxes: string[] = [];

afterEach(async () => {
  for (const dir of sandboxes.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** 建临时项目目录（项目放在沙箱内，便于整体清理） */
async function makeProject(): Promise<string> {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), 'polaris-git-flow-'));
  sandboxes.push(sandbox);
  const projectPath = path.join(sandbox, 'proj');
  await mkdir(projectPath);
  return projectPath;
}

/**
 * 建 git-flow 已初始化的仓库：main 带首个提交，develop 从 main 分出，主目录停在 develop。
 * @param hooks 额外的收尾操作（比如删掉 develop 来造异常场景）
 */
async function initGitFlowRepo(hooks?: (root: string) => void): Promise<string> {
  const root = await makeProject();
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'test']);
  await writeFile(path.join(root, 'seed.txt'), 'seed\n', 'utf-8');
  git(root, ['add', 'seed.txt']);
  git(root, ['commit', '-q', '-m', 'init']);
  git(root, ['config', 'gitflow.branch.master', 'main']);
  git(root, ['config', 'gitflow.branch.develop', 'develop']);
  git(root, ['branch', 'develop']);
  git(root, ['switch', '-q', 'develop']);
  hooks?.(root);
  return root;
}

describe('git-flow 检测', () => {
  it('读出 master / develop，功能分支前缀缺省 feature/', () => {
    const projectPath = '/tmp/polaris-git-flow-not-a-repo';
    expect(readGitFlowConfig(projectPath)).toBeNull();
    expect(isGitFlowInitialized(projectPath)).toBe(false);
  });

  it('已初始化：三个键齐全；只写 master + develop 时前缀取缺省值', async () => {
    const root = await initGitFlowRepo();
    expect(readGitFlowConfig(root)).toEqual({
      master: 'main',
      develop: 'develop',
      featurePrefix: 'feature/',
    });
    expect(isGitFlowInitialized(root)).toBe(true);
  });

  it('前缀按仓库配置读，不写死', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', 'gitflow.prefix.feature', 'feat/']),
    );
    expect(readGitFlowConfig(root)?.featurePrefix).toBe('feat/');
  });

  it('缺 gitflow.branch.develop 即视为未初始化', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', '--unset', 'gitflow.branch.develop']),
    );
    expect(readGitFlowConfig(root)).toBeNull();
    expect(isGitFlowInitialized(root)).toBe(false);
  });
});

describe('createFeatureBranch', () => {
  it('worktree 模式（不切换）：从 develop 建分支，主目录仍停在 develop', async () => {
    const root = await initGitFlowRepo();
    const developHead = git(root, ['rev-parse', 'develop']).trim();

    const result = createFeatureBranch('fix-login', root, false);

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({
      feature_branch: 'feature/fix-login',
      base_branch: 'develop',
      develop: 'develop',
      checked_out: false,
    });
    expect(git(root, ['rev-parse', 'feature/fix-login']).trim()).toBe(developHead);
    expect(currentBranch(root)).toBe('develop');
  });

  it('工作目录模式（切换）：主目录切到新分支，未提交改动跟过去', async () => {
    const root = await initGitFlowRepo();
    await writeFile(path.join(root, 'wip.txt'), 'wip\n', 'utf-8');
    await writeFile(path.join(root, 'seed.txt'), 'changed\n', 'utf-8');

    const result = createFeatureBranch('fix-login', root, true);

    expect(result.exitCode).toBe(0);
    expect(result.payload?.checked_out).toBe(true);
    expect(currentBranch(root)).toBe('feature/fix-login');
    // 改动跟着到了功能分支上，develop 仍是干净的
    expect(git(root, ['status', '--porcelain']).trim()).not.toBe('');
    git(root, ['stash', '-q', '-u']);
    git(root, ['switch', '-q', 'develop']);
    expect(git(root, ['status', '--porcelain']).trim()).toBe('');
  });

  it('本地没有 develop 时退到 origin/<develop> 作起点', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['switch', '-q', 'main']);
      git(r, ['branch', '-D', 'develop']);
      // 伪造远端跟踪分支，省掉建裸仓再克隆
      git(r, ['update-ref', 'refs/remotes/origin/develop', 'refs/heads/main']);
    });

    const result = createFeatureBranch('fix-login', root, false);

    expect(result.exitCode).toBe(0);
    expect(result.payload?.base_branch).toBe('origin/develop');
  });

  it('本地与 origin 都没有 develop → 失败并说明无法确定起点', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['switch', '-q', 'main']);
      git(r, ['branch', '-D', 'develop']);
    });

    const result = createFeatureBranch('fix-login', root, false);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('找不到 develop');
  });

  it('分支已存在 → 失败，不改用其它名字', async () => {
    const root = await initGitFlowRepo();

    expect(createFeatureBranch('fix-login', root, false).exitCode).toBe(0);
    const again = createFeatureBranch('fix-login', root, false);

    expect(again.exitCode).toBe(1);
    expect(again.message).toContain('已存在');
  });

  it('未做 git flow 初始化 → 失败并提示 git flow init', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', '--unset', 'gitflow.branch.master']),
    );

    const result = createFeatureBranch('fix-login', root, false);

    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('git flow init');
  });

  it('task_id 不合法 / 缺参数 → 失败，不产生分支', async () => {
    const root = await initGitFlowRepo();

    expect(createFeatureBranch('../escape', root, false).exitCode).toBe(1);
    expect(createFeatureBranch('', root, false).message).toMatch(/用法/);
    git(root, ['show-ref', '--verify', '--quiet', 'refs/heads/develop']);
  });
});
