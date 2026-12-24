/**
 * `task-entry` 单测 —— 入口技能「进入任务」原语的七个出口。
 *
 * 覆盖：
 *   1. 零个 → `create`（建目录 + 写 `workflow.mode` + 注册游标，一次调用完成）
 *   2. `create` 之后立刻再调 → `resume`（链路闭合：mode 已落盘，所以判定回本技能）
 *   3. 唯一 + `skill == --as` → `resume`
 *   4. 唯一 + `skill` 是别的技能 → `handover`（**不得**由本技能接手）
 *   5. 多个 → `select`（只列候选，不替用户选）
 *   6. 磁盘有未注册 draft 残留 → `resolve-drafts`
 *   7. state 读不到 / `phase` 为空 → `block`
 *   8. `skill == null`（旁路阶段）→ `block`（**不得**落进 handover）
 *   9. 参数与顺序：缺 `--as`、缺 `--mode`、非法 `--mode`、`--task-id` 不存在 → exit 3
 *  10. `--create` 并行新建：正式任务在途放行、draft 态在途拦成 `draft-in-flight`、与 `--task-id` 互斥
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, utimes, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { getTaskKindStatePath } from '../../src/core/config/polaris-paths.js';
import { loadTaskStateFromFile } from '../../src/core/runtime/tasks/task-state.js';
import type { WorkflowTaskKind } from '../../src/core/config/workflow-yaml-config.js';
import { loadWorkflowState } from '../../src/core/config/workflow-yaml-config.js';
import { runTaskEntry } from '../../src/core/runtime/tasks/task-entry.js';
import { init } from '../../src/core/runtime/tasks/task-init.js';
import { runWorkflowEntry } from '../../src/core/hooks/workflow-entry.js';

async function tmpRepo(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-entry-'));
  await mkdir(path.join(dir, '.polaris'), { recursive: true });
  // task-init 依赖 .polaris/config.yaml（缺则 exit 2）
  await writeFile(
    path.join(dir, '.polaris', 'config.yaml'),
    "lang: zh\nplatform: claude\nplugin_root: '.claude/skills/polaris'\n",
    'utf-8',
  );
  // createTask 会校验项目已纳入 git（未 git 化则 exit 3）；gitflow 配置代表已启用 git-flow 的项目
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'gitflow.branch.master', 'main'], { cwd: dir });
  execFileSync('git', ['config', 'gitflow.branch.develop', 'develop'], { cwd: dir });
  return dir;
}

/** 与 tmpRepo 相同，但**不** git init —— 专测「未纳入 git 版本管理」的阻断路径 */
async function tmpRepoNoGit(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-task-entry-nogit-'));
  await mkdir(path.join(dir, '.polaris'), { recursive: true });
  await writeFile(
    path.join(dir, '.polaris', 'config.yaml'),
    "lang: zh\nplatform: claude\nplugin_root: '.claude/skills/polaris'\n",
    'utf-8',
  );
  return dir;
}

/** 已 git 化但未做 git flow 初始化 —— 专测简单分支模式（git-flow 可选后不再阻断） */
async function tmpRepoNoGitFlow(): Promise<string> {
  const dir = await tmpRepoNoGit();
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

/** 在任务目录写入文件并钉死 mtime，避免依赖写盘先后 */
async function seedTaskFiles(
  repo: string,
  kind: WorkflowTaskKind,
  taskId: string,
  files: Record<string, string>,
  mtimeMs: number,
): Promise<void> {
  const segment = kind === 'testcase' ? 'testcases' : 'tasks';
  const dir = path.join(repo, '.polaris', segment, taskId);
  await mkdir(dir, { recursive: true });
  const stamp = new Date(mtimeMs);
  for (const [name, content] of Object.entries(files)) {
    const filePath = path.join(dir, name);
    await writeFile(filePath, content, 'utf-8');
    await utimes(filePath, stamp, stamp);
  }
}

/** 追加游标 + 写 state.yaml（phase / mode 都在 state 里） */
async function seedTask(
  repo: string,
  taskId: string,
  phase: string,
  mode: string,
  mtimeMs = 0,
): Promise<void> {
  const appended = await runWorkflowEntry({
    op: 'append-active',
    skill: 'test',
    kind: 'coding',
    repoRoot: repo,
    taskId,
    startedAt: '2026-07-21T00:00:00Z',
  });
  expect(appended.exitCode).toBe(0);
  await seedTaskFiles(
    repo,
    'coding',
    taskId,
    { 'state.yaml': `workflow:\n  phase: ${phase}\n  mode: ${mode}\n` },
    mtimeMs,
  );
}

describe('task-entry · create', () => {
  it('零个在途任务 → 建目录 + 写 workflow.mode + 注册游标，一次调用完成', async () => {
    const repo = await tmpRepo();
    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'tweak',
      requirementType: 'business',
      repoRoot: repo,
      startedAt: '2026-07-21T00:00:00Z',
    });

    expect(result.exitCode).toBe(0);
    const payload = result.payload;
    expect(payload?.action).toBe('create');
    expect(payload?.mode).toBe('tweak');
    expect(payload?.mode_label).toBe('简单');
    expect(payload?.requirement_type).toBe('business');

    const taskId = payload?.task_id ?? '';
    expect(taskId).toMatch(/^draft-/);

    // 游标已注册
    const state = await loadWorkflowState(repo);
    expect(state.coding_tasks.map((e) => e.task_id)).toEqual([taskId]);

    // workflow.mode 已落到该任务自己的 state.yaml
    const taskState = await loadTaskStateFromFile(getTaskKindStatePath(repo, 'coding', taskId));
    expect(taskState?.workflow?.mode).toBe('tweak');
    // 模板默认阶段仍是 specify（phase 游标已收编进 workflow 节点）
    expect(taskState?.workflow?.phase).toBe('specify');
    // 需求性质随建任务落盘（--requirement-type，business 为成分扫描结论）
    expect(taskState?.requirement?.requirement_type).toBe('business');
    // git 分支模型快照：tmpRepo 配了 gitflow.* 键 ⇒ flow，主干取生产分支配置值
    // 模板 git: 节点自带 isolation 默认值与空 worktree 块（draft 阶段未创建，created_by_polaris_flow=false）
    expect(taskState?.git).toEqual({
      isolation: 'worktree',
      branch_mode: 'flow',
      main_branch: 'main',
      worktree: {
        created_by_polaris_flow: false,
        path: '',
        branch: '',
        origin_repo: '',
        status: '',
        created_at: '',
      },
    });
  });

  it('create 之后立刻再调 → resume（新任务停在 specify，该由 specify 技能接手）', async () => {
    const repo = await tmpRepo();
    const first = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'tweak',
      requirementType: 'business',
      repoRoot: repo,
      startedAt: '2026-07-21T00:00:00Z',
    });
    const taskId = first.payload?.task_id ?? '';

    const second = await runTaskEntry({ kind: 'coding', as: 'specify', repoRoot: repo });
    expect(second.payload?.action).toBe('resume');
    expect(second.payload?.task_id).toBe(taskId);
    expect(second.payload?.skill).toBe('specify');
    expect(second.payload?.skill_label).toBe('澄清');
  });

  it('零个时缺 --mode → exit 3；非法 --mode → exit 3', async () => {
    const repo = await tmpRepo();
    const noMode = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(noMode.exitCode).toBe(3);
    expect(noMode.message).toContain('--mode');

    // 退役名 `full` 不得再被写入：白名单仍是 WORKFLOW_MODE_LABELS（归一只在读取侧做）
    const badMode = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'full',
      repoRoot: repo,
    });
    expect(badMode.exitCode).toBe(3);
    expect(badMode.message).toContain('未知工作流');

    // 失败的调用不得留下游标条目
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(0);
  });

  it('项目未纳入 git 版本管理（无 .git）→ exit 3，提示先 git init，且不建目录', async () => {
    const repo = await tmpRepoNoGit();
    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'tweak',
      requirementType: 'business',
      repoRoot: repo,
    });

    expect(result.exitCode).toBe(3);
    expect(result.message).toContain('git init');
    expect(result.payload).toBeUndefined();
    // 未建任务目录、未注册游标
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(0);
  });

  it('已 git 化但未做 git flow 初始化 → 照常建任务（简单分支模式，不阻断）', async () => {
    const repo = await tmpRepoNoGitFlow();
    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'tweak',
      requirementType: 'technical',
      repoRoot: repo,
    });

    expect(result.exitCode).toBe(0);
    expect(result.payload?.action).toBe('create');
    expect(result.payload?.task_id).toMatch(/^draft-/);
    // 任务目录已建、游标已注册
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);

    // 成分扫描判 technical ⇒ requirement_type=technical（不再是模板缺省 business）
    const taskState = await loadTaskStateFromFile(
      getTaskKindStatePath(repo, 'coding', result.payload?.task_id ?? ''),
    );
    expect(taskState?.requirement?.requirement_type).toBe('technical');
    expect(taskState?.git).toEqual({
      isolation: 'worktree',
      branch_mode: 'bare',
      main_branch: '',
      worktree: {
        created_by_polaris_flow: false,
        path: '',
        branch: '',
        origin_repo: '',
        status: '',
        created_at: '',
      },
    });
  });

  it('磁盘有未注册的 draft 残留 → resolve-drafts（不替用户裁决）', async () => {
    const repo = await tmpRepo();
    // 造孤儿：建 draft 目录与 state，但**不** append 游标
    const created = await init(repo, 'coding', {});
    expect(created.exitCode).toBe(0);
    const orphan = String(created.payload?.draft_name ?? '');
    expect(orphan).toMatch(/^draft-/);

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      mode: 'tweak',
      requirementType: 'business',
      repoRoot: repo,
    });
    expect(result.exitCode).toBe(0);
    expect(result.payload?.action).toBe('resolve-drafts');
    expect(result.payload?.drafts).toEqual([orphan]);
    expect(result.payload?.reason).toBeTruthy();

    // 仍未注册
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(0);
  });
});

describe('task-entry · 判定（resume / handover / block）', () => {
  it('唯一 + skill == --as → resume，并带出 phase 的中英文', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-1', 'plan', 'tweak');

    const result = await runTaskEntry({ kind: 'coding', as: 'plan', repoRoot: repo });
    expect(result.payload?.action).toBe('resume');
    expect(result.payload?.phase).toBe('plan');
    expect(result.payload?.phase_label).toBe('规划');
    expect(result.payload?.state_path).toContain(
      path.join('.polaris', 'tasks', 't-1', 'state.yaml'),
    );
  });

  it('唯一 + skill 是别的技能 → handover（不带 --create 时不得接手，也不得新建）', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-2', 'plan', 'strict');

    const result = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(result.payload?.action).toBe('handover');
    expect(result.payload?.skill).toBe('plan');
    expect(result.payload?.skill_label).toBe('规划');
    // 不带 --create：不得因「不是本技能」而新建第二个任务（并行新建须显式 --create）
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('state.yaml 读不到 → block（不得当成「零个」去新建）', async () => {
    const repo = await tmpRepo();
    await runWorkflowEntry({
      op: 'append-active',
      skill: 'test',
      kind: 'coding',
      repoRoot: repo,
      taskId: 't-ghost',
      startedAt: '2026-07-21T00:00:00Z',
    });

    const result = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(result.payload?.action).toBe('block');
    expect(result.payload?.reason).toContain('state.yaml');
    expect(result.payload?.state_path).toContain('t-ghost');
    // 没有新建
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('phase 为空 → block', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-3', '', 'tweak');

    const result = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(result.payload?.action).toBe('block');
  });

  it('skill == null（旁路阶段 retro）→ block，不得落进 handover', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-retro', 'retro', 'strict');

    const result = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(result.payload?.action).toBe('block');
    expect(result.payload?.skill).toBeNull();
    expect(result.payload?.reason).toContain('无可路由技能');
  });

  it('--task-id 直接判定，跳过 select', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 'a-1', 'plan', 'tweak', 0);
    await seedTask(repo, 'b-2', 'specify', 'strict', 1000);

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      taskId: 'b-2',
      repoRoot: repo,
    });
    expect(result.payload?.action).toBe('handover');
    expect(result.payload?.task_id).toBe('b-2');
    expect(result.payload?.skill).toBe('specify');
  });

  it('--task-id 不在游标里 → exit 3（拼错的 id 不得静默当成新建）', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 'a-1', 'plan', 'tweak');

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'tweak',
      taskId: 'nope',
      repoRoot: repo,
    });
    expect(result.exitCode).toBe(3);
    expect(result.message).toContain('nope');
  });
});

describe('task-entry · --create 并行新建', () => {
  it('正式任务在途 + --create → create（并行开第二个任务）', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-formal', 'plan', 'normal');

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      requirementType: 'business',
      create: true,
      repoRoot: repo,
      startedAt: '2026-07-21T00:00:00Z',
    });

    expect(result.exitCode).toBe(0);
    expect(result.payload?.action).toBe('create');
    expect(result.payload?.mode).toBe('tweak');
    const newId = result.payload?.task_id ?? '';
    expect(newId).toMatch(/^draft-/);

    // 游标里现在有两个：原正式任务 + 新建的 draft
    const ids = (await loadWorkflowState(repo)).coding_tasks.map((e) => e.task_id);
    expect(ids).toEqual(['t-formal', newId]);
    // 新任务的 mode 落在它自己的 state.yaml
    const taskState = await loadTaskStateFromFile(getTaskKindStatePath(repo, 'coding', newId));
    expect(taskState?.workflow?.mode).toBe('tweak');
  });

  it('多个正式任务在途 + --create → create（跳过 select）', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 'a-1', 'plan', 'tweak', 0);
    await seedTask(repo, 'b-2', 'build', 'strict', 1000);

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'normal',
      requirementType: 'business',
      create: true,
      repoRoot: repo,
    });

    expect(result.payload?.action).toBe('create');
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(3);
  });

  it('已注册的 draft 态任务在途 + --create → draft-in-flight（禁止新建，不写盘）', async () => {
    const repo = await tmpRepo();
    // draft- 前缀 = 尚未 finalize（需求仍在澄清中）
    await seedTask(repo, 'draft-123456', 'specify', 'normal');

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      requirementType: 'business',
      create: true,
      repoRoot: repo,
    });

    expect(result.exitCode).toBe(0);
    expect(result.payload?.action).toBe('draft-in-flight');
    expect(result.payload?.drafts).toEqual(['draft-123456']);
    expect(result.payload?.reason).toContain('draft');
    // 纯读：不得建目录、不得注册游标
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('判据只看 task_id 前缀：已 finalize 的任务（phase 仍是 specify）不触发 draft-in-flight', async () => {
    const repo = await tmpRepo();
    // finalize 之后 phase 仍为 specify，要等 complete-phase 才推进 —— 不得因此误判成 draft
    await seedTask(repo, 'finalized-task', 'specify', 'normal');

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      requirementType: 'business',
      create: true,
      repoRoot: repo,
    });

    expect(result.payload?.action).toBe('create');
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(2);
  });

  it('零个在途 + --create → create（与不带开关等价）', async () => {
    const repo = await tmpRepo();

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'strict',
      requirementType: 'technical',
      create: true,
      repoRoot: repo,
    });

    expect(result.payload?.action).toBe('create');
    expect(result.payload?.mode_label).toBe('严格');
    expect(result.payload?.requirement_type).toBe('technical');
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('coding 建任务缺 --requirement-type → exit 3；非法值 → exit 3；均不写盘', async () => {
    const repo = await tmpRepo();

    const noType = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      create: true,
      repoRoot: repo,
    });
    expect(noType.exitCode).toBe(3);
    expect(noType.message).toContain('--requirement-type');

    const badType = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      requirementType: 'refactor',
      create: true,
      repoRoot: repo,
    });
    expect(badType.exitCode).toBe(3);
    expect(badType.message).toContain('business | technical');

    // 失败的调用不得留下目录与游标条目
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(0);
  });

  it('--create 缺 --mode → exit 3；非法 --mode → exit 3；均不写盘', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-formal', 'plan', 'normal');

    const noMode = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      create: true,
      repoRoot: repo,
    });
    expect(noMode.exitCode).toBe(3);
    expect(noMode.message).toContain('--mode');

    const badMode = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'full',
      create: true,
      repoRoot: repo,
    });
    expect(badMode.exitCode).toBe(3);
    expect(badMode.message).toContain('未知工作流');

    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('--create 与 --task-id 互斥 → exit 3', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 't-formal', 'plan', 'normal');

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      create: true,
      taskId: 't-formal',
      repoRoot: repo,
    });
    expect(result.exitCode).toBe(3);
    expect(result.message).toContain('互斥');
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(1);
  });

  it('draft 态在途时，零个在途的判定不受影响（守卫只在 create 内）', async () => {
    const repo = await tmpRepo();
    // 造一个**未注册**的孤儿 draft（磁盘有、游标无）—— 走 resolve-drafts，不是 draft-in-flight
    const created = await init(repo, 'coding', {});
    expect(created.exitCode).toBe(0);

    const result = await runTaskEntry({
      kind: 'coding',
      as: 'intake',
      mode: 'tweak',
      requirementType: 'business',
      create: true,
      repoRoot: repo,
    });
    expect(result.payload?.action).toBe('resolve-drafts');
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(0);
  });
});

describe('task-entry · select 与参数', () => {
  it('多个在途任务 → select，候选带中文显示名，且不替用户选', async () => {
    const repo = await tmpRepo();
    await seedTask(repo, 'a-1', 'plan', 'tweak', 0);
    await seedTask(repo, 'b-2', 'specify', 'strict', 1000);

    const result = await runTaskEntry({ kind: 'coding', as: 'tweak', repoRoot: repo });
    expect(result.payload?.action).toBe('select');
    expect(result.payload?.task_id).toBeUndefined();

    const byId = new Map((result.payload?.candidates ?? []).map((c) => [c.task_id, c]));
    expect([...byId.keys()].sort()).toEqual(['a-1', 'b-2']);
    expect(byId.get('a-1')?.skill_label).toBe('规划');
    expect(byId.get('a-1')?.mode_label).toBe('简单');
    expect(byId.get('b-2')?.phase_label).toBe('澄清');
    expect(byId.get('b-2')?.skill_label).toBe('澄清');
    // 纯读：候选列表不产生任何写入
    expect((await loadWorkflowState(repo)).coding_tasks).toHaveLength(2);
  });

  it('缺 --as → exit 3；缺 --kind → exit 3', async () => {
    const repo = await tmpRepo();
    const noAs = await runTaskEntry({ kind: 'coding', repoRoot: repo });
    expect(noAs.exitCode).toBe(3);
    expect(noAs.message).toContain('--as');

    const noKind = await runTaskEntry({ as: 'tweak', mode: 'tweak', repoRoot: repo });
    expect(noKind.exitCode).toBe(3);
  });
});
