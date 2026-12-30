/**
 * worktree-create：worktree 检出**指定**的本地分支（不预设分支名）；
 * 容器是项目内目录 `.worktree`，其下子目录名就是 task_id。
 * 建树收尾在 worktree 内重建 CodeGraph 索引（`--local-only`，索引整体隔离出 git），
 * 失败 / 跳过不阻断建树，状态随 payload 透出 —— 本文件把该步骤 mock 成默认 skipped，
 * 索引执行语义（门控 / 命令形态）在 codegraph.test.ts 覆盖。
 */
import { execFileSync } from 'child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { create } from '../../src/core/integrations/git/git-worktree.js';
import { GitFlow } from '../../src/core/integrations/git/git-flow.js';

const { indexWorktreeCodegraphMock } = vi.hoisted(() => ({
  indexWorktreeCodegraphMock: vi.fn(),
}));

vi.mock('../../src/core/integrations/codegraph.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/integrations/codegraph.js')>();
  return { ...actual, indexWorktreeCodegraph: indexWorktreeCodegraphMock };
});

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

/** worktree 容器：项目内 `.worktree` */
function containerOf(main: string): string {
  return path.join(main, '.worktree');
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

beforeEach(() => {
  // 默认跳过：既有用例只关心建树本身，codegraph 步骤不参与断言
  indexWorktreeCodegraphMock.mockReset().mockReturnValue({ status: 'skipped' });
});

/** 清理临时主仓（worktree 容器在项目内，随主仓一起清） */
afterEach(async () => {
  for (const repo of repos.splice(0)) {
    await rm(repo, { recursive: true, force: true });
  }
});

describe('worktree create', () => {
  it('检出已存在的功能分支，worktree 落在项目内容器下，任务目录搬进 worktree', async () => {
    const main = await setupRepo('fix-login-bug');
    repos.push(main);
    expect(GitFlow.for(main).createFeatureBranch('fix-login-bug', false).exitCode).toBe(0);

    const result = await create('fix-login-bug', main, 'feature/fix-login-bug');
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
    // 断言走 YAML 解析而非字符串包含：`git.worktree` 块现在由 `task-state-entry` 整文件 RMW 写回，
    // 序列化格式（是否给值加引号）不该被测试钉死。
    const state = parseYaml(
      await readFile(
        path.join(payload.target_path, '.polaris', 'tasks', 'fix-login-bug', 'state.yaml'),
        'utf-8',
      ),
    ) as {
      git?: { isolation?: string; branch?: string; worktree?: Record<string, unknown> };
      work_dir?: string;
      runtime?: { plan?: { worktree_decision?: string } };
    };
    expect(state.git?.worktree).toMatchObject({
      created_by_polaris_flow: true,
      path: payload.target_path,
      origin_repo: main,
      status: 'active',
    });
    expect(state.git?.branch).toBe('feature/fix-login-bug');
    expect(typeof state.git?.worktree?.created_at).toBe('string');
    // 隔离决策随建树一次落全：worktree 模式下 isolation / work_dir / 决策三项都由本命令单点写入
    expect(state.git?.isolation).toBe('worktree');
    expect(state.work_dir).toBe(payload.target_path);
    expect(state.runtime?.plan?.worktree_decision).toBe('created');
    await expect(
      access(path.join(main, '.polaris', 'tasks', 'fix-login-bug.snapshot')),
    ).resolves.toBeUndefined();
  });

  it('不预设分支：检出用户指定的任意本地分支（如手工挑的非约定名分支）', async () => {
    const main = await setupRepo('feat-abc123');
    repos.push(main);
    git(main, ['branch', 'experiment/line']);

    const result = await create('feat-abc123', main, 'experiment/line');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.target_path).toBe(path.join(containerOf(main), 'feat-abc123'));
    expect(result.payload?.target_branch).toBe('experiment/line');
    expect(
      git(path.join(containerOf(main), 'feat-abc123'), ['branch', '--show-current']).trim(),
    ).toBe('experiment/line');
  });

  it('切换场景：存量简单模式分支 + 新前缀——显式传 state 记录的分支名（specify 5.5.2 新契约）仍建成功', async () => {
    // 简单模式仓库（无 gitflow 配置）：主干改名为 main，先建存量分支 feature/task-x
    const main = await setupRepo('task-x');
    repos.push(main);
    git(main, ['branch', '-m', 'develop', 'main']);
    git(main, ['config', '--unset', 'gitflow.branch.master']);
    git(main, ['config', '--unset', 'gitflow.branch.develop']);
    git(main, ['config', '--unset', 'gitflow.prefix.feature']);
    expect(GitFlow.for(main).createFeatureBranch('task-x', false).exitCode).toBe(0);

    // 中途启用 git-flow 且前缀改 feat/：此时按当前配置现算的缺省名是 feat/task-x（不存在）
    git(main, ['config', 'gitflow.branch.master', 'main']);
    git(main, ['config', 'gitflow.branch.develop', 'develop']);
    git(main, ['config', 'gitflow.prefix.feature', 'feat/']);
    expect(GitFlow.for(main).featureBranchName('task-x')).toBe('feat/task-x');

    // specify 5.5.2 显式传 --branch（state 记录的 git.branch 字面量）⇒ 与存量分支对上
    const result = await create('task-x', main, 'feature/task-x');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.target_branch).toBe('feature/task-x');
    expect(git(path.join(containerOf(main), 'task-x'), ['branch', '--show-current']).trim()).toBe(
      'feature/task-x',
    );
  });

  it('容器在项目内：登记进 .git/info/exclude，不写 .gitignore、不产生提交', async () => {
    const main = await setupRepo('no-gitignore');
    repos.push(main);
    GitFlow.for(main).createFeatureBranch('no-gitignore', false);
    const developHead = git(main, ['rev-parse', 'develop']).trim();

    const result = await create('no-gitignore', main, 'feature/no-gitignore');
    expect(result.exitCode).toBe(0);

    expect(git(main, ['rev-parse', 'develop']).trim()).toBe(developHead);
    await expect(access(path.join(main, '.gitignore'))).rejects.toThrow();
    // 容器在项目内，但被本地忽略清单挡住，不出现在 git status 里
    const exclude = await readFile(path.join(main, '.git', 'info', 'exclude'), 'utf-8');
    expect(exclude.split(/\r?\n/)).toContain('/.worktree/');
    expect(git(main, ['status', '--porcelain', '--', '.worktree']).trim()).toBe('');
  });

  it('分支不存在 → 阻断并说明分支名，不建容器', async () => {
    const main = await setupRepo('missing-branch');
    repos.push(main);

    const result = await create('missing-branch', main, 'feature/missing-branch');
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('feature/missing-branch');
    expect(result.message).toContain('不存在');
    await expect(access(containerOf(main))).rejects.toThrow();
  });

  it('主目录还停在目标分支上 → 阻断并提示先切走', async () => {
    const main = await setupRepo('stuck-on-feature');
    repos.push(main);
    // 工作目录模式建出的分支：主目录就停在它上面
    expect(GitFlow.for(main).createFeatureBranch('stuck-on-feature', true).exitCode).toBe(0);

    const result = await create('stuck-on-feature', main, 'feature/stuck-on-feature');
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain('切回 develop');
    await expect(access(containerOf(main))).rejects.toThrow();
  });

  it('未做 git flow 初始化：指定已存在的本地分支仍可建 worktree', async () => {
    const main = await setupRepo('no-gitflow');
    repos.push(main);
    git(main, ['config', '--unset', 'gitflow.branch.develop']);
    git(main, ['branch', 'feature/no-gitflow']);

    const result = await create('no-gitflow', main, 'feature/no-gitflow');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.target_branch).toBe('feature/no-gitflow');
  });

  it('非法 task_id / 缺分支参数仍阻断，不创建 worktree 容器', async () => {
    const main = await setupRepo('placeholder');
    repos.push(main);

    const badId = await create('../escape', main, 'feature/x');
    expect(badId.exitCode).toBe(1);
    expect(badId.message).toContain('格式不合规');
    await expect(access(containerOf(main))).rejects.toThrow();

    const noBranch = await create('placeholder', main, '  ');
    expect(noBranch.exitCode).toBe(1);
    expect(noBranch.message).toMatch(/用法/);
  });

  it('建树后在 worktree 内建 CodeGraph 索引：入参与状态随结果透出', async () => {
    const main = await setupRepo('cg-index');
    repos.push(main);
    expect(GitFlow.for(main).createFeatureBranch('cg-index', false).exitCode).toBe(0);
    indexWorktreeCodegraphMock.mockReturnValue({ status: 'created' });

    const result = await create('cg-index', main, 'feature/cg-index');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.codegraph_index).toBe('created');
    expect(indexWorktreeCodegraphMock).toHaveBeenCalledWith(
      path.join(containerOf(main), 'cg-index'),
      main,
    );
    // 正常建成不给 stderr 提示
    expect(result.lines).toBeUndefined();
  });

  it('CodeGraph 索引失败不阻断建树：exitCode 仍 0，stderr 给手动补建提示', async () => {
    const main = await setupRepo('cg-fail');
    repos.push(main);
    expect(GitFlow.for(main).createFeatureBranch('cg-fail', false).exitCode).toBe(0);
    indexWorktreeCodegraphMock.mockReturnValue({ status: 'failed', detail: 'boom' });

    const result = await create('cg-fail', main, 'feature/cg-fail');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.codegraph_index).toBe('failed');
    expect(result.lines?.join('\n')).toContain('boom');
    expect(result.lines?.join('\n')).toContain('codegraph init --local-only -y');
    // worktree 本体已建成可用
    expect(
      git(path.join(containerOf(main), 'cg-fail'), ['branch', '--show-current']).trim(),
    ).toBe('feature/cg-fail');
  });

  it('主仓未启用 CodeGraph：索引静默跳过，不产生 stderr 提示', async () => {
    const main = await setupRepo('cg-skip');
    repos.push(main);
    expect(GitFlow.for(main).createFeatureBranch('cg-skip', false).exitCode).toBe(0);

    const result = await create('cg-skip', main, 'feature/cg-skip');
    expect(result.exitCode).toBe(0);
    expect(result.payload?.codegraph_index).toBe('skipped');
    expect(result.lines).toBeUndefined();
  });
});
