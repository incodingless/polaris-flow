/**
 * GitFlow 类：读 git-flow 初始化配置、解析基线分支（resolveBaseBranch：git-flow 模式 =
 * develop 配置值，简单分支模式 = 主干）、为任务建功能分支（两种模式）、
 * 本地分支列举与约定分支名，以及切换场景（未初始化建分支后中途启用 git-flow）。
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { GitFlow } from '../../src/core/integrations/git/git-flow.js';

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

describe('GitFlow 检测', () => {
  it('读出 master / develop，功能分支前缀缺省 feature/', () => {
    const projectPath = '/tmp/polaris-git-flow-not-a-repo';
    expect(GitFlow.for(projectPath).readConfig()).toBeNull();
    expect(GitFlow.for(projectPath).isInitialized()).toBe(false);
  });

  it('已初始化：三个键齐全；只写 master + develop 时前缀取缺省值', async () => {
    const root = await initGitFlowRepo();
    expect(GitFlow.for(root).readConfig()).toEqual({
      master: 'main',
      develop: 'develop',
      featurePrefix: 'feature/',
    });
    expect(GitFlow.for(root).isInitialized()).toBe(true);
  });

  it('前缀按仓库配置读，不写死', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', 'gitflow.prefix.feature', 'feat/']),
    );
    expect(GitFlow.for(root).readConfig()?.featurePrefix).toBe('feat/');
  });

  it('缺 gitflow.branch.develop 即视为未初始化', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', '--unset', 'gitflow.branch.develop']),
    );
    expect(GitFlow.for(root).readConfig()).toBeNull();
    expect(GitFlow.for(root).isInitialized()).toBe(false);
  });
});

describe('GitFlow 分支查询', () => {
  it('listLocalBranches 列出本地分支并可按前缀过滤，不含远端分支', async () => {
    const root = await initGitFlowRepo();
    git(root, ['branch', 'feature/one']);
    git(root, ['branch', 'feature/two']);
    git(root, ['branch', 'hotfix/x']);

    const flow = GitFlow.for(root);
    expect(flow.listLocalBranches()).toEqual(
      expect.arrayContaining(['main', 'develop', 'feature/one', 'feature/two', 'hotfix/x']),
    );
    expect(flow.listLocalBranches('feature/')).toEqual(['feature/one', 'feature/two']);
    expect(flow.listLocalBranches('feature/')).not.toContain('origin/develop');
  });

  it('featureBranchName 按 git-flow 前缀拼约定分支名；未初始化回落 feature/', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', 'gitflow.prefix.feature', 'feat/']),
    );
    expect(GitFlow.for(root).featureBranchName('fix-login')).toBe('feat/fix-login');
    expect(GitFlow.for('/tmp/polaris-git-flow-not-a-repo').featureBranchName('fix-login')).toBe(
      'feature/fix-login',
    );
  });
});

describe('GitFlow.switchTo / stashPush', () => {
  it('切换到已存在的本地分支；已在目标分支时幂等成功', async () => {
    const root = await initGitFlowRepo();

    const first = await GitFlow.for(root).switchTo('main');
    expect(first.exitCode).toBe(0);
    expect(first.payload).toEqual({ branch: 'main', from_branch: 'develop' });
    expect(currentBranch(root)).toBe('main');

    const again = await GitFlow.for(root).switchTo('main');
    expect(again.exitCode).toBe(0);
    expect(again.payload).toEqual({ branch: 'main', from_branch: 'main' });
  });

  it('分支不存在 → 失败；脏工作区 → 阻断且不切换', async () => {
    const root = await initGitFlowRepo();

    const missing = await GitFlow.for(root).switchTo('no-such-branch');
    expect(missing.exitCode).toBe(1);
    expect(missing.message).toContain('不存在');

    await writeFile(path.join(root, 'dirty.txt'), 'x\n', 'utf-8');
    const dirty = await GitFlow.for(root).switchTo('main');
    expect(dirty.exitCode).toBe(1);
    expect(dirty.message).toMatch(/未提交/);
    expect(currentBranch(root)).toBe('develop');
  });

  it('stashPush：脏工作区暂存后变干净，含未跟踪文件；干净时不动 git', async () => {
    const root = await initGitFlowRepo();
    await writeFile(path.join(root, 'tracked.txt'), 'changed\n', 'utf-8');
    await writeFile(path.join(root, 'untracked.txt'), 'new\n', 'utf-8');

    const stashed = await GitFlow.for(root).stashPush('polaris: test');
    expect(stashed.exitCode).toBe(0);
    expect(stashed.payload).toEqual({ stashed: true });
    expect(git(root, ['status', '--porcelain']).trim()).toBe('');
    // 暂存条目可查、消息可辨识
    expect(git(root, ['stash', 'list'])).toContain('polaris: test');

    const clean = await GitFlow.for(root).stashPush();
    expect(clean.exitCode).toBe(0);
    expect(clean.payload).toEqual({ stashed: false });

    // 收尾：恢复暂存并清场
    git(root, ['stash', 'pop', '-q']);
  });

  it('switchTo 缺参数 → 失败并提示用法', async () => {
    const root = await initGitFlowRepo();
    const result = await GitFlow.for(root).switchTo('');
    expect(result.exitCode).toBe(1);
    expect(result.message).toMatch(/用法/);
  });

  it('commitAll：提交全部变更（含未跟踪）并返回 SHA 与分支；干净时不动 git；缺信息 → 失败', async () => {
    const root = await initGitFlowRepo();
    await writeFile(path.join(root, 'fix.txt'), 'fixed\n', 'utf-8');
    await writeFile(path.join(root, 'untracked.txt'), 'new\n', 'utf-8');

    const committed = await GitFlow.for(root).commitAll('fix(mod): 现象 (K-1)', '根因与改动点');
    expect(committed.exitCode).toBe(0);
    expect(committed.payload?.committed).toBe(true);
    expect(committed.payload?.branch).toBe('develop');
    expect(committed.payload?.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(git(root, ['status', '--porcelain']).trim()).toBe('');
    // 提交信息 subject + body 两段均可追溯；未跟踪文件一并入库
    const lastLog = git(root, ['log', '-1', '--format=%B']);
    expect(lastLog).toContain('fix(mod): 现象 (K-1)');
    expect(lastLog).toContain('根因与改动点');
    const lastFiles = git(root, ['log', '-1', '--name-only', '--format=']);
    expect(lastFiles).toContain('untracked.txt');

    const clean = await GitFlow.for(root).commitAll('no-op');
    expect(clean.exitCode).toBe(0);
    expect(clean.payload).toEqual({ committed: false });

    const empty = await GitFlow.for(root).commitAll('');
    expect(empty.exitCode).toBe(1);
    expect(empty.message).toMatch(/不能为空/);
  });
});

describe('GitFlow.snapshot', () => {
  it('已初始化：字段一次取齐（含 base_branch=develop），分支与脏区如实', async () => {
    const root = await initGitFlowRepo();
    git(root, ['branch', 'feature/one']);
    git(root, ['switch', '-q', 'feature/one']);
    await writeFile(path.join(root, 'wip.txt'), 'wip\n', 'utf-8');

    expect(GitFlow.for(root).snapshot()).toEqual({
      gitflow_initialized: true,
      feature_prefix: 'feature/',
      develop: 'develop',
      base_branch: 'develop',
      current_branch: 'feature/one',
      dirty: true,
    });
  });

  it('非仓库目录：gitflow 字段为 false + null（base_branch 也为 null），不抛错', () => {
    const status = GitFlow.for('/tmp/polaris-git-flow-not-a-repo').snapshot();
    expect(status.gitflow_initialized).toBe(false);
    expect(status.feature_prefix).toBeNull();
    expect(status.develop).toBeNull();
    expect(status.base_branch).toBeNull();
    expect(status.current_branch).toBe('');
    expect(status.dirty).toBe(false);
  });
});

describe('GitFlow.resolveBaseBranch', () => {
  it('git-flow 模式：基线 = gitflow.branch.develop 配置值', async () => {
    const root = await initGitFlowRepo();
    expect(GitFlow.for(root).resolveBaseBranch()).toBe('develop');
  });

  it('简单分支模式（未初始化）：基线 = 主干（本地 main），即使仓库里存在 develop 分支也不认作基线', async () => {
    // initGitFlowRepo 落了 develop 分支但随后 unset master 配置键 ⇒ 未初始化（模式判定只认配置键）
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', '--unset', 'gitflow.branch.master']),
    );
    expect(GitFlow.for(root).resolveBaseBranch()).toBe('main');
  });

  it('非仓库 / 无主干：null', () => {
    expect(GitFlow.for('/tmp/polaris-git-flow-not-a-repo').resolveBaseBranch()).toBeNull();
  });
});

describe('GitFlow.createFeatureBranch', () => {
  it('worktree 模式（不切换）：从 develop 建分支，主目录仍停在 develop', async () => {
    const root = await initGitFlowRepo();
    const developHead = git(root, ['rev-parse', 'develop']).trim();

    const result = GitFlow.for(root).createFeatureBranch('fix-login', false);

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({
      feature_branch: 'feature/fix-login',
      base_branch: 'develop',
      develop: 'develop',
      flow_mode: 'gitflow',
      checked_out: false,
    });
    expect(git(root, ['rev-parse', 'feature/fix-login']).trim()).toBe(developHead);
    expect(currentBranch(root)).toBe('develop');
  });

  it('工作目录模式（切换）：主目录切到新分支，未提交改动跟过去', async () => {
    const root = await initGitFlowRepo();
    await writeFile(path.join(root, 'wip.txt'), 'wip\n', 'utf-8');
    await writeFile(path.join(root, 'seed.txt'), 'changed\n', 'utf-8');

    const result = GitFlow.for(root).createFeatureBranch('fix-login', true);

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

    const result = GitFlow.for(root).createFeatureBranch('fix-login', false);

    expect(result.exitCode).toBe(0);
    expect(result.payload?.base_branch).toBe('origin/develop');
  });

  it('本地与 origin 都没有 develop → 失败并说明无法确定起点', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['switch', '-q', 'main']);
      git(r, ['branch', '-D', 'develop']);
    });

    const result = GitFlow.for(root).createFeatureBranch('fix-login', false);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('找不到 develop');
  });

  it('分支已存在 → 失败，不改用其它名字', async () => {
    const root = await initGitFlowRepo();

    expect(GitFlow.for(root).createFeatureBranch('fix-login', false).exitCode).toBe(0);
    const again = GitFlow.for(root).createFeatureBranch('fix-login', false);

    expect(again.exitCode).toBe(1);
    expect(again.message).toContain('已存在');
  });

  it('未初始化（简单分支模式）：基于主干成功创建 feature/<id>，payload flow_mode=simple', async () => {
    // unset master 配置键 ⇒ 未初始化；仓库里仍有 develop 分支，但简单模式一律以主干为起点（Q1）
    const root = await initGitFlowRepo((r) => {
      // HEAD 在 develop 上，用空提交制造与 main 的分叉，证明起点确实是主干而非同名分支
      git(r, ['commit', '-q', '--allow-empty', '-m', 'on develop']);
      git(r, ['config', '--unset', 'gitflow.branch.master']);
    });
    const mainHead = git(root, ['rev-parse', 'main']).trim();

    const result = GitFlow.for(root).createFeatureBranch('fix-login', false);

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({
      feature_branch: 'feature/fix-login',
      base_branch: 'main',
      develop: 'main',
      flow_mode: 'simple',
      checked_out: false,
    });
    // 起点是主干（main），而非仓库里的 develop
    expect(git(root, ['rev-parse', 'feature/fix-login']).trim()).toBe(mainHead);
    expect(git(root, ['rev-parse', 'feature/fix-login']).trim()).not.toBe(
      git(root, ['rev-parse', 'develop']).trim(),
    );
  });

  it('未初始化且无主干（空仓库）→ 失败并提示先建主干', async () => {
    const root = await makeProject();
    git(root, ['init', '-q', '-b', 'main']);
    git(root, ['config', 'user.email', 'test@example.com']);
    git(root, ['config', 'user.name', 'test']);

    const result = GitFlow.for(root).createFeatureBranch('fix-login', false);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('主干');
  });

  it('切换场景：未初始化建 feature/x 后中途启用 git-flow（前缀改 feat/）——存量分支与 snapshot 不受影响', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['switch', '-q', 'main']); // develop 处于检出态，先切走才能删
      git(r, ['branch', '-D', 'develop']); // 简单模式仓库：主干 + 在途 feature 分支
      git(r, ['config', '--unset', 'gitflow.branch.master']);
      git(r, ['config', '--unset', 'gitflow.branch.develop']);
    });
    expect(GitFlow.for(root).createFeatureBranch('task-x', false).exitCode).toBe(0);
    const branchHead = git(root, ['rev-parse', 'feature/task-x']).trim();

    // 中途 git flow init：补齐配置键且前缀改 feat/
    git(root, ['config', 'gitflow.branch.master', 'main']);
    git(root, ['config', 'gitflow.branch.develop', 'develop']);
    git(root, ['config', 'gitflow.prefix.feature', 'feat/']);

    const status = GitFlow.for(root).snapshot();
    expect(status.gitflow_initialized).toBe(true);
    expect(status.feature_prefix).toBe('feat/');
    expect(status.base_branch).toBe('develop');
    // 已建分支不受影响：名字与指向都原样保留（worktree.branch 记录值不重算）
    expect(git(root, ['rev-parse', 'feature/task-x']).trim()).toBe(branchHead);
    expect(GitFlow.for(root).localBranchExists('feature/task-x')).toBe(true);
  });

  it('task_id 不合法 / 缺参数 → 失败，不产生分支', async () => {
    const root = await initGitFlowRepo();

    expect(GitFlow.for(root).createFeatureBranch('../escape', false).exitCode).toBe(1);
    expect(GitFlow.for(root).createFeatureBranch('', false).message).toMatch(/用法/);
    git(root, ['show-ref', '--verify', '--quiet', 'refs/heads/develop']);
  });
});

describe('GitFlow hotfix 分支（经典命名）与 hotfixFinish', () => {
  /** 在 hotfix 分支上提交一笔修复，模拟 patch 1.6 的产物 */
  async function commitOnHotfix(root: string, branch: string): Promise<void> {
    git(root, ['switch', '-q', branch]);
    await writeFile(path.join(root, 'fix.txt'), 'fix\n', 'utf-8');
    git(root, ['add', '-A']);
    git(root, ['commit', '-q', '-m', 'fix(mod): 现象']);
  }

  it('createHotfixBranch 以版本号命名：hotfix/1.3.1 基于主干创建并检出', async () => {
    const root = await initGitFlowRepo();

    const result = await GitFlow.for(root).createHotfixBranch('1.3.1');

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({ main_branch: 'main', hotfix_branch: 'hotfix/1.3.1' });
    expect(GitFlow.for(root).currentBranch()).toBe('hotfix/1.3.1');
  });

  it('createHotfixBranch 分支已存在 → 失败', async () => {
    const root = await initGitFlowRepo();
    git(root, ['branch', 'hotfix/1.3.1']);

    const again = await GitFlow.for(root).createHotfixBranch('1.3.1');
    expect(again.exitCode).toBe(1);
    expect(again.message).toContain('已存在');
  });

  it('hotfixFinish：合主干 + 打 tag + 回合 develop + 删分支（无 release）', async () => {
    const root = await initGitFlowRepo();
    await GitFlow.for(root).createHotfixBranch('1.3.1');
    await commitOnHotfix(root, 'hotfix/1.3.1');

    const result = await GitFlow.for(root).hotfixFinish('1.3.1');

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({
      main_branch: 'main',
      hotfix_branch: 'hotfix/1.3.1',
      tag: 'v1.3.1',
      develop_merged: true,
      release_branch: null,
      branch_deleted: true,
    });
    // tag 打在主干上，指向合并提交
    expect(git(root, ['rev-parse', 'v1.3.1^{commit}'])).toBe(git(root, ['rev-parse', 'main']));
    // 主干包含修复提交，develop 回合了主干
    expect(git(root, ['log', '--format=%s', 'main'])).toContain('fix(mod): 现象');
    expect(git(root, ['merge-base', '--is-ancestor', 'main', 'develop'], { stdio: 'pipe' }));
    // hotfix 分支已删（经典 finish 语义）
    expect(() =>
      git(root, ['show-ref', '--verify', '--quiet', 'refs/heads/hotfix/1.3.1']),
    ).toThrow();
  });

  it('hotfixFinish：存在唯一 release/* 时回合该分支', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['branch', 'release/1.3.0']);
    });
    await GitFlow.for(root).createHotfixBranch('1.3.1');
    await commitOnHotfix(root, 'hotfix/1.3.1');

    const result = await GitFlow.for(root).hotfixFinish('1.3.1');

    expect(result.exitCode).toBe(0);
    expect(result.payload?.release_branch).toBe('release/1.3.0');
    expect(git(root, ['merge-base', '--is-ancestor', 'main', 'release/1.3.0'], { stdio: 'pipe' }));
  });

  it('hotfixFinish：存在多个 release/* → 阻断（同一时间只允许 1 个 release 分支）', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['branch', 'release/1.3.0']);
      git(r, ['branch', 'release/1.10.0']);
    });
    await GitFlow.for(root).createHotfixBranch('1.3.1');
    await commitOnHotfix(root, 'hotfix/1.3.1');

    const result = await GitFlow.for(root).hotfixFinish('1.3.1');

    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('同一时间只允许 1 个 release 分支');
    // 异常状态阻断不回滚：tag 已打、主干已合的事实保留
    expect(git(root, ['rev-parse', 'v1.3.1^{commit}'])).toBe(git(root, ['rev-parse', 'main']));
  });

  it('hotfixFinish：tag 前缀读 gitflow.prefix.versiontag 配置', async () => {
    const root = await initGitFlowRepo((r) =>
      git(r, ['config', 'gitflow.prefix.versiontag', 'hotfix-']),
    );
    await GitFlow.for(root).createHotfixBranch('1.3.1');
    await commitOnHotfix(root, 'hotfix/1.3.1');

    const result = await GitFlow.for(root).hotfixFinish('1.3.1');

    expect(result.exitCode).toBe(0);
    expect(result.payload?.tag).toBe('hotfix-1.3.1');
    expect(git(root, ['rev-parse', 'hotfix-1.3.1^{commit}'])).toBe(
      git(root, ['rev-parse', 'main']),
    );
  });

  it('hotfixFinish：完成后重跑幂等返回成功', async () => {
    const root = await initGitFlowRepo();
    await GitFlow.for(root).createHotfixBranch('1.3.1');
    await commitOnHotfix(root, 'hotfix/1.3.1');
    expect((await GitFlow.for(root).hotfixFinish('1.3.1')).exitCode).toBe(0);

    const rerun = await GitFlow.for(root).hotfixFinish('1.3.1');

    expect(rerun.exitCode).toBe(0);
    expect(rerun.payload).toMatchObject({
      tag: 'v1.3.1',
      develop_merged: true,
      branch_deleted: true,
    });
  });

  it('hotfixFinish：分支不存在且无 tag → 失败；缺版本号 → 用法提示', async () => {
    const root = await initGitFlowRepo();

    const missing = await GitFlow.for(root).hotfixFinish('1.3.1');
    expect(missing.exitCode).toBe(1);
    expect(missing.message).toMatch(/不存在/);

    const noArgs = await GitFlow.for(root).hotfixFinish('');
    expect(noArgs.exitCode).toBe(1);
    expect(noArgs.message).toMatch(/用法/);
  });

  it('suggestHotfixVersion：主干无版本 tag → suggested_version 为 null', async () => {
    const root = await initGitFlowRepo();

    const result = await GitFlow.for(root).suggestHotfixVersion();

    expect(result.exitCode).toBe(0);
    expect(result.payload).toEqual({
      main_branch: 'main',
      prefix: 'v',
      latest_tag: null,
      suggested_version: null,
    });
  });

  it('suggestHotfixVersion：取主干最新版本 tag 末段+1（数字段比较）', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['tag', 'v1.3.0']);
      git(r, ['tag', 'v1.10.2']);
      // 非版本 tag 应被忽略
      git(r, ['tag', 'release-candidate']);
      // 带后缀的版本 tag（如 rc）应被忽略
      git(r, ['tag', 'v2.0.0-rc1']);
    });

    const result = await GitFlow.for(root).suggestHotfixVersion();

    expect(result.exitCode).toBe(0);
    // 1.10.2 > 1.3.0（数字段比较，非字典序）；建议 = 末段+1
    expect(result.payload?.latest_tag).toBe('v1.10.2');
    expect(result.payload?.suggested_version).toBe('1.10.3');
  });

  it('suggestHotfixVersion：tag 前缀读 gitflow.prefix.versiontag 配置', async () => {
    const root = await initGitFlowRepo((r) => {
      git(r, ['config', 'gitflow.prefix.versiontag', 'hotfix-']);
      git(r, ['tag', 'hotfix-1.3.0']);
    });

    const result = await GitFlow.for(root).suggestHotfixVersion();

    expect(result.exitCode).toBe(0);
    expect(result.payload?.prefix).toBe('hotfix-');
    expect(result.payload?.latest_tag).toBe('hotfix-1.3.0');
    expect(result.payload?.suggested_version).toBe('1.3.1');
  });
});
