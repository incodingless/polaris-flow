/**
 * feature-branch-check 测试：ship Step 3 只读核对当前分支 = state.yaml 的 worktree.branch。
 */
import { execFileSync } from 'child_process';
import { mkdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runFeatureBranchCheck } from '../../src/core/hooks/feature-branch-check.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

function git(root: string, args: string[]): string {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
}

/** 建 git 仓：main 一个提交；`feature` 非空时再建该分支并切过去 */
async function tmpGitRepo(feature: string, checkout = true): Promise<string> {
  const root = await (await import('fs/promises')).mkdtemp(path.join(os.tmpdir(), 'polaris-fbc-'));
  roots.push(root);
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.email', 't@example.com']);
  git(root, ['config', 'user.name', 't']);
  await writeFile(path.join(root, 'a.txt'), 'a\n', 'utf-8');
  git(root, ['add', '.']);
  git(root, ['commit', '-qm', 'init']);
  if (feature) {
    git(root, ['branch', feature]);
    if (checkout) git(root, ['checkout', '-q', feature]);
  }
  return root;
}

async function writeState(
  root: string,
  taskId: string,
  branch: string,
  extra: string[] = [],
): Promise<void> {
  const dir = path.join(root, '.polaris', 'tasks', taskId);
  await mkdir(dir, { recursive: true });
  const lines = [
    'task_id: ' + taskId,
    'phase: ship',
    'worktree:',
    '  created_by_polaris_flow: false',
    '  path: ""',
    '  branch: ' + branch,
    ...extra,
  ];
  await writeFile(path.join(dir, 'state.yaml'), lines.join('\n') + '\n', 'utf-8');
}

describe('runFeatureBranchCheck', () => {
  it('工作目录模式：当前分支 = worktree.branch → matched，exit 0', async () => {
    const root = await tmpGitRepo('feature/t1');
    await writeState(root, 't1', 'feature/t1');

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't1' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.matched).toBe(true);
    expect(r.payload!.actual_branch).toBe('feature/t1');
    expect(r.payload!.detached).toBe(false);
    expect(r.payload!.check_dir).toBe(root);
  });

  it('被切到别的分支 → exit 1，message 指出实际与期望', async () => {
    const root = await tmpGitRepo('feature/t2');
    git(root, ['checkout', '-q', 'main']);
    await writeState(root, 't2', 'feature/t2');

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't2' });
    expect(r.exitCode).toBe(1);
    expect(r.payload!.matched).toBe(false);
    expect(r.payload!.actual_branch).toBe('main');
    expect(r.message).toContain('main');
    expect(r.message).toContain('feature/t2');
  });

  it('detached HEAD → exit 1，detached=true 且 message 说明', async () => {
    const root = await tmpGitRepo('feature/t3');
    git(root, ['checkout', '-q', '--detach', 'HEAD']);
    await writeState(root, 't3', 'feature/t3');

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't3' });
    expect(r.exitCode).toBe(1);
    expect(r.payload!.detached).toBe(true);
    expect(r.payload!.actual_branch).toBe('');
    expect(r.message).toContain('detached');
  });

  it('worktree 模式：核对 worktree 目录而非主仓（主仓在别的分支也不影响）', async () => {
    const root = await tmpGitRepo(''); // 不预建分支，由 worktree add -b 建
    const wt = path.join(root, '.worktree', 't4');
    git(root, ['worktree', 'add', '-q', '-b', 'feature/t4', wt, 'main']);
    await writeState(root, 't4', 'feature/t4');
    // 主仓的 state.yaml 会被 .gitignore 之外的东西干扰吗？不会——它在主仓根下，worktree 里没有
    git(root, ['checkout', '-q', 'main']);

    const r = await runFeatureBranchCheck({
      repoRoot: root,
      taskId: 't4',
      worktreePath: wt,
    });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.matched).toBe(true);
    expect(r.payload!.check_dir).toBe(wt);
    expect(r.payload!.actual_branch).toBe('feature/t4');
    // 清理 worktree 注册，避免影响后续 rm
    git(root, ['worktree', 'remove', '--force', wt]);
  });

  it('worktree 模式但 worktree 里分支不对 → exit 1', async () => {
    const root = await tmpGitRepo('');
    const wt = path.join(root, '.worktree', 't5');
    git(root, ['worktree', 'add', '-q', '-b', 'feature/t5', wt, 'main']);
    git(wt, ['checkout', '-q', '-b', 'other']);
    await writeState(root, 't5', 'feature/t5');

    const r = await runFeatureBranchCheck({
      repoRoot: root,
      taskId: 't5',
      worktreePath: wt,
    });
    expect(r.exitCode).toBe(1);
    expect(r.payload!.actual_branch).toBe('other');
    git(root, ['worktree', 'remove', '--force', wt]);
  });

  it('分支模式：state 冻结为 bare → branch_mode=bare（即使仓库有 git-flow 配置也不翻）', async () => {
    const root = await tmpGitRepo('feature/t6');
    await writeState(root, 't6', 'feature/t6', ['git:', '  branch_mode: bare']);
    // 仓库实际启用了 git-flow
    git(root, ['config', 'gitflow.branch.master', 'main']);
    git(root, ['config', 'gitflow.branch.develop', 'develop']);

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't6' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.branch_mode).toBe('bare');
  });

  it('分支模式：state 无 git 块（存量任务）→ 回落 live 探测', async () => {
    const root = await tmpGitRepo('feature/t7');
    await writeState(root, 't7', 'feature/t7');
    git(root, ['config', 'gitflow.branch.master', 'main']);
    git(root, ['config', 'gitflow.branch.develop', 'develop']);

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't7' });
    expect(r.payload!.branch_mode).toBe('flow');
  });

  it('worktree.branch 为空 → exit 2（不猜分支）', async () => {
    const root = await tmpGitRepo('feature/t8');
    await writeState(root, 't8', '');

    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 't8' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('worktree.branch 为空');
  });

  it('state 文件不存在 → exit 2', async () => {
    const root = await tmpGitRepo('feature/t9');
    const r = await runFeatureBranchCheck({ repoRoot: root, taskId: 'nope' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('state 文件不存在');
  });

  it('只读：核对不匹配后不改变 git 状态（不代为 checkout）', async () => {
    const root = await tmpGitRepo('feature/t10');
    git(root, ['checkout', '-q', 'main']);
    await writeState(root, 't10', 'feature/t10');

    await runFeatureBranchCheck({ repoRoot: root, taskId: 't10' });
    expect(git(root, ['branch', '--show-current'])).toBe('main');
  });
});
