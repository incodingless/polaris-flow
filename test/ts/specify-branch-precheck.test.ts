/**
 * specify-branch-precheck 单元测试：幂等分类（recorded-exists / recorded-missing /
 * recorded-other / first-run）、分支模型推导（bare 快照 / flow 失效 H12）、主目录占用扫描。
 */
import { execFileSync } from 'child_process';
import { mkdtemp, mkdir, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runSpecifyBranchPrecheck } from '../../src/core/hooks/specify-branch-precheck.js';
import { runWorkflowEntry } from '../../src/core/hooks/workflow-entry.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在临时目录初始化仅含 main 的 git 仓库 */
async function initRepo(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-spec-precheck-'));
  execFileSync('git', ['init', '-b', 'main'], { cwd: root, stdio: 'pipe', env: gitEnv });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], {
    cwd: root,
    stdio: 'pipe',
    env: gitEnv,
  });
  execFileSync('git', ['config', 'user.name', 'test'], { cwd: root, stdio: 'pipe', env: gitEnv });
  await writeFile(path.join(root, 'seed.txt'), 'seed\n', 'utf-8');
  execFileSync('git', ['add', 'seed.txt'], { cwd: root, stdio: 'pipe', env: gitEnv });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: root, stdio: 'pipe', env: gitEnv });
  return root;
}

/** 建 draft 任务：游标条目 + draft 目录 state.yaml，返回 state.yaml 绝对路径 */
async function seedDraftTask(
  repo: string,
  draftName: string,
  stateGitYaml: string,
): Promise<string> {
  const appended = await runWorkflowEntry({
    op: 'append-active',
    skill: 'specify',
    kind: 'coding',
    repoRoot: repo,
    taskId: draftName,
    startedAt: '2026-12-24T00:00:00Z',
  });
  expect(appended.exitCode).toBe(0);
  const dir = path.join(repo, '.polaris', 'tasks', draftName);
  await mkdir(dir, { recursive: true });
  const statePath = path.join(dir, 'state.yaml');
  await writeFile(
    statePath,
    `change_id: ${draftName}\ntask_id: ${draftName}\nworkflow:\n  phase: specify\n  mode: normal\n${stateGitYaml}`,
    'utf-8',
  );
  return statePath;
}

/** 建在途任务的 state（可只写工作分支 git.branch），供占用扫描读取 */
async function seedOtherTaskState(
  repo: string,
  taskId: string,
  branch: string | null,
): Promise<void> {
  const dir = path.join(repo, '.polaris', 'tasks', taskId);
  await mkdir(dir, { recursive: true });
  const branchLine = branch === null ? '' : `  branch: ${branch}\n`;
  await writeFile(
    path.join(dir, 'state.yaml'),
    `change_id: ${taskId}\ntask_id: ${taskId}\nworkflow:\n  phase: specify\n  mode: normal\ngit:\n${branchLine}`,
    'utf-8',
  );
}

/** 游标追加一条在途任务（不建目录 → 占用扫描读到 state_readable=false） */
async function appendCursorOnly(repo: string, taskId: string): Promise<void> {
  const result = await runWorkflowEntry({
    op: 'append-active',
    skill: 'test',
    kind: 'coding',
    repoRoot: repo,
    taskId,
    startedAt: '2026-12-24T00:00:00Z',
  });
  expect(result.exitCode).toBe(0);
}

describe('specify-branch-precheck 幂等分类', () => {
  it('first-run：未记录分支，bare 模式按快照推导基线', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-a1',
      'git:\n  branch_mode: bare\n  main_branch: main\n',
    );

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'first-run',
      recorded_branch: '',
      branch_exists: false,
      cur: 'main',
      mode: 'bare',
      mode_frozen: true,
      base: 'main',
      prefix: 'feature/',
      owner: '',
      // 本地只有基线分支 main（被剔除）⇒ 清单为空 ⇒ 技能静默默认新建
      adoptable_branches: [],
      recommended_checkout: null,
    });
  });

  it('recorded-exists：本任务分支已建成则短路（不校验 git-flow 环境）', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-b1',
      'git:\n  branch_mode: flow\n  branch: feature/demo-task\n',
    );
    execFileSync('git', ['branch', 'feature/demo-task'], { cwd: repo, stdio: 'pipe', env: gitEnv });

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'recorded-exists',
      recorded_branch: 'feature/demo-task',
      branch_exists: true,
    });
  });

  it('recorded-missing：分支未建，未占用时建议带 --checkout', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-c1',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/demo-task\n',
    );

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'recorded-missing',
      branch_exists: false,
      owner: '',
      recommended_checkout: true,
    });
  });

  it('recorded-missing：5.3 已定 worktree ⇒ 只建不切（覆盖未占用缺省）', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-c2',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/demo-task\n  isolation: worktree\n',
    );

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'recorded-missing',
      owner: '',
      recommended_checkout: false,
    });
  });

  it('recorded-other：记录的是其它分支，走用户决策', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-d1',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/old-task\n',
    );

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'recorded-other',
      recorded_branch: 'feature/old-task',
      recommended_checkout: null,
    });
  });
});

describe('specify-branch-precheck 占用扫描', () => {
  it('在途任务分支 == 主目录当前分支 ⇒ owner 命中，recorded-missing 建议只建不切', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-e1',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/demo-task\n',
    );
    await seedOtherTaskState(repo, 'task-owner', 'feature/owner-task');
    await appendCursorOnly(repo, 'task-owner');
    execFileSync('git', ['branch', 'feature/owner-task'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });
    execFileSync('git', ['switch', 'feature/owner-task'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload).toMatchObject({
      phase: 'recorded-missing',
      cur: 'feature/owner-task',
      owner: 'task-owner',
      // 占用分支与基线都被剔除 ⇒ 清单为空
      adoptable_branches: [],
      recommended_checkout: false,
    });
  });

  it('state 读不到的行不断言占用，标入 ambiguous', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-f1',
      'git:\n  branch_mode: bare\n  main_branch: main\n',
    );
    await appendCursorOnly(repo, 'task-broken');

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.owner).toBe('');
    expect(result.payload?.ambiguous).toHaveLength(1);
    expect(result.payload?.ambiguous[0].task_id).toBe('task-broken');
    expect(result.payload?.ambiguous[0].state_path).toContain('task-broken');
  });

  it('本任务（draft 名或正式名）不参与占用扫描', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-g1',
      'git:\n  branch_mode: bare\n  main_branch: main\n',
    );

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.owner).toBe('');
    expect(result.payload?.ambiguous).toHaveLength(0);
  });

  it('游标 branch 字段可断言占用：state 读不到但条目 branch == cur ⇒ owner 命中、不再 ambiguous', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-f2',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/demo-task\n',
    );
    await appendCursorOnly(repo, 'task-ghost');
    const setBranch = await runWorkflowEntry({
      op: 'update-active',
      skill: 'test',
      kind: 'coding',
      repoRoot: repo,
      whereTaskId: 'task-ghost',
      setBranch: 'feature/owner-task',
    });
    expect(setBranch.exitCode).toBe(0);
    execFileSync('git', ['branch', 'feature/owner-task'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    execFileSync('git', ['switch', 'feature/owner-task'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.owner).toBe('task-ghost');
    expect(result.payload?.ambiguous).toHaveLength(0);
  });
});

describe('specify-branch-precheck 可采用分支清单', () => {
  it('清单 = 本地分支 − 基线 − 被占用 − 已挂 worktree；合格分支保留', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(
      repo,
      'draft-k1',
      'git:\n  branch_mode: bare\n  main_branch: main\n  branch: feature/demo-task\n',
    );
    // 自由分支（无任务、无 worktree）→ 保留
    execFileSync('git', ['branch', 'feature/free-branch'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    // 被占用分支（state.git.branch）→ 剔除
    await seedOtherTaskState(repo, 'task-owner', 'feature/owner-task');
    await appendCursorOnly(repo, 'task-owner');
    execFileSync('git', ['branch', 'feature/owner-task'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    // 已挂链接 worktree 的分支 → 剔除
    execFileSync('git', ['branch', 'feature/wt-branch'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    const wtPath = path.join(path.dirname(repo), `${path.basename(repo)}-wt`);
    execFileSync('git', ['worktree', 'add', wtPath, 'feature/wt-branch'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.adoptable_branches).toEqual(['feature/free-branch']);
  });

  it('flow 模式：基线 develop 与生产 master 都不进清单', async () => {
    const repo = await initRepo();
    execFileSync('git', ['config', 'gitflow.branch.master', 'master'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });
    execFileSync('git', ['config', 'gitflow.branch.develop', 'develop'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });
    execFileSync('git', ['config', 'gitflow.prefix.feature', 'feature/'], {
      cwd: repo,
      stdio: 'pipe',
      env: gitEnv,
    });
    execFileSync('git', ['branch', 'develop'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    execFileSync('git', ['branch', 'master'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    execFileSync('git', ['branch', 'feature/free-branch'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    execFileSync('git', ['switch', 'develop'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    // initRepo 以 main 起仓；真实 git-flow 仓库生产分支由 gitflow.branch.master 指定，
    // 不存在游离 main —— 删除以对齐真实拓扑
    execFileSync('git', ['branch', '-d', 'main'], { cwd: repo, stdio: 'pipe', env: gitEnv });
    const statePath = await seedDraftTask(repo, 'draft-l1', 'git:\n  branch_mode: flow\n');

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.base).toBe('develop');
    expect(result.payload?.adoptable_branches).toEqual(['feature/free-branch']);
  });
});

describe('specify-branch-precheck 阻断与参数', () => {
  it('flow 快照但 git-flow 环境失效 ⇒ exit 2（H12）', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(repo, 'draft-h1', 'git:\n  branch_mode: flow\n');

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(2);
    expect(result.message).toContain('git-flow');
  });

  it('分支模型非法值 ⇒ exit 3', async () => {
    const repo = await initRepo();
    const statePath = await seedDraftTask(repo, 'draft-i1', 'git:\n  branch_mode: weird\n');

    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath,
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(3);
  });

  it('state.yaml 不存在 ⇒ exit 3', async () => {
    const repo = await initRepo();
    const result = await runSpecifyBranchPrecheck({
      repoRoot: repo,
      statePath: path.join(repo, '.polaris', 'tasks', 'draft-x', 'state.yaml'),
      taskId: 'demo-task',
    });
    expect(result.exitCode).toBe(3);
  });

  it('缺少 --task-id / --state-path ⇒ exit 3', async () => {
    const repo = await initRepo();
    const noTask = await runSpecifyBranchPrecheck({ repoRoot: repo, statePath: '/tmp/x.yaml' });
    expect(noTask.exitCode).toBe(3);
    const noState = await runSpecifyBranchPrecheck({ repoRoot: repo, taskId: 'demo-task' });
    expect(noState.exitCode).toBe(3);
  });
});
