/**
 * phase-entry-check 测试：执行层 Step 1 入口校验（前一阶段完成 / 本档产物 / worktree 根）。
 */
import { mkdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runPhaseEntryCheck } from '../../src/core/hooks/phase-entry-check.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function tmpRoot(): Promise<string> {
  const fs = await import('fs/promises');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'polaris-pec-'));
  roots.push(root);
  return root;
}

/** 写 state.yaml：顶层 workflow.mode + 指定的 runtime.<phase>.status */
async function writeState(
  root: string,
  taskId: string,
  mode: string | null,
  statuses: Record<string, string>,
  worktreePath?: string,
): Promise<string> {
  const dir = path.join(root, '.polaris', 'tasks', taskId);
  await mkdir(dir, { recursive: true });
  const lines = ['task_id: ' + taskId, 'phase: tasks'];
  if (mode !== null) lines.push('workflow:', '  mode: ' + mode);
  if (worktreePath) lines.push('worktree:', '  path: ' + worktreePath);
  lines.push('runtime:');
  for (const [phase, status] of Object.entries(statuses)) {
    lines.push(`  ${phase}:`, `    status: ${status}`);
  }
  const statePath = path.join(dir, 'state.yaml');
  await writeFile(statePath, lines.join('\n') + '\n', 'utf-8');
  return statePath;
}

/** 四件套齐全的 change 目录 */
async function writeFourArtifacts(root: string, taskId: string): Promise<void> {
  const dir = path.join(root, 'openspec', 'changes', taskId);
  await mkdir(path.join(dir, 'specs', 'cap-a'), { recursive: true });
  await writeFile(path.join(dir, 'proposal.md'), '# proposal\n', 'utf-8');
  await writeFile(path.join(dir, 'design.md'), '# design\n', 'utf-8');
  await writeFile(path.join(dir, 'tasks.md'), '## 1. 实施\n- [ ] 1.1 x\n', 'utf-8');
  await writeFile(path.join(dir, 'specs', 'cap-a', 'spec.md'), '# spec\n', 'utf-8');
}

/** 带 frontmatter（role: technical-design）的 detailed-design.md */
async function writeDetailedDesign(root: string, taskId: string, withRole = true): Promise<void> {
  const dir = path.join(root, 'openspec', 'changes', taskId);
  await mkdir(dir, { recursive: true });
  const fm = withRole
    ? '---\nchange: x\nrole: technical-design\ncanonical_spec: openspec\n---\n'
    : '---\nchange: x\ncanonical_spec: openspec\n---\n';
  await writeFile(path.join(dir, 'detailed-design.md'), fm + '# 设计\n正文\n', 'utf-8');
}

describe('runPhaseEntryCheck', () => {
  it('normal 档进 tasks：plan completed + 四件套齐全 → 通过，detailed-design 标不适用', async () => {
    const root = await tmpRoot();
    await writeState(root, 't1', 'normal', { plan: 'completed' });
    await writeFourArtifacts(root, 't1');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't1', phase: 'tasks' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.prev_phase).toBe('plan');
    expect(r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!.ok).toBe(true);
    expect(r.payload!.checks.find((c) => c.name === 'four_artifacts')!.ok).toBe(true);
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(true);
    expect(dd.skipped).toBe('design 不在本档序列');
    // 评审 Verdict 与覆写询问留给技能
    expect(r.payload!.needs_review).toEqual(['design_review_verdict', 'existing_plan_overwrite']);
  });

  it('tweak 档进 tasks：前一阶段是 specify（不是 plan），四件套不要求', async () => {
    const root = await tmpRoot();
    await writeState(root, 't2', 'tweak', { specify: 'completed' });

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't2', phase: 'tasks' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.prev_phase).toBe('specify');
    const four = r.payload!.checks.find((c) => c.name === 'four_artifacts')!;
    expect(four.ok).toBe(true);
    expect(four.skipped).toBe('tweak 档不要求四件套');
  });

  it('前一阶段未完成 → exit 1，message 指出字段与实际值', async () => {
    const root = await tmpRoot();
    await writeState(root, 't3', 'normal', { plan: 'in_progress' });
    await writeFourArtifacts(root, 't3');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't3', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const prev = r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!;
    expect(prev.ok).toBe(false);
    expect(prev.message).toContain('runtime.plan.status=in_progress');
  });

  it('前一阶段字段缺失 → exit 1（不把缺失当完成）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't4', 'normal', {});
    await writeFourArtifacts(root, 't4');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't4', phase: 'build' });
    expect(r.exitCode).toBe(1);
    const prev = r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!;
    expect(prev.message).toContain('(缺失)');
  });

  it('前一阶段为 design 且 skipped（plan 决定不深化）→ 算已了结，通过', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-skipped', 'strict', { design: 'skipped' });
    await writeFourArtifacts(root, 't-skipped');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-skipped', phase: 'tasks' });
    expect(r.exitCode).toBe(0);
    const prev = r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!;
    expect(prev.ok).toBe(true);
  });

  it('前一阶段为 tasks 且 skipped → 不放行进 build（skipped 只对 design 合法）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-ts-skipped', 'normal', { tasks: 'skipped' });
    await writeFourArtifacts(root, 't-ts-skipped');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-ts-skipped', phase: 'build' });
    expect(r.exitCode).toBe(1);
    const prev = r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!;
    expect(prev.ok).toBe(false);
    expect(prev.message).toContain('应为 completed');
    expect(prev.message).not.toContain('或 skipped');
  });

  it('前一阶段为 failed → exit 1（非 completed 状态不放行）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-failed', 'normal', { plan: 'failed' });
    await writeFourArtifacts(root, 't-failed');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-failed', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const prev = r.payload!.checks.find((c) => c.name === 'prev_phase_completed')!;
    expect(prev.ok).toBe(false);
    expect(prev.message).toContain('应为 completed');
  });

  it('四件套缺失（specs 目录为空）→ exit 1，message 列出缺失项', async () => {
    const root = await tmpRoot();
    await writeState(root, 't5', 'normal', { plan: 'completed' });
    const dir = path.join(root, 'openspec', 'changes', 't5');
    await mkdir(path.join(dir, 'specs'), { recursive: true });
    await writeFile(path.join(dir, 'proposal.md'), '# proposal\n', 'utf-8');
    await writeFile(path.join(dir, 'design.md'), '# design\n', 'utf-8');
    await writeFile(path.join(dir, 'tasks.md'), '## 1. x\n', 'utf-8');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't5', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const four = r.payload!.checks.find((c) => c.name === 'four_artifacts')!;
    expect(four.ok).toBe(false);
    expect(four.message).toContain('specs/');
  });

  it('strict 档进入 design 阶段：不检查 detailed-design 产出（它是本阶段的产出）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-enter-design', 'strict', { plan: 'completed' });
    await writeFourArtifacts(root, 't-enter-design');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-enter-design', phase: 'design' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.prev_phase).toBe('plan');
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(true);
    expect(dd.skipped).toBe('进入 design 阶段时不检查其产出');
    expect(r.payload!.needs_review).toEqual(['plan_review_verdict', 'existing_design_overwrite']);
  });

  it('strict 档：design=completed 且 detailed-design 合规 → 通过', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-ok', 'strict', { design: 'completed' });
    await writeFourArtifacts(root, 't-ok');
    await writeDetailedDesign(root, 't-ok');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-ok', phase: 'tasks' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.checks.find((c) => c.name === 'detailed_design')!.ok).toBe(true);
  });

  it('strict 档：design=completed 但 detailed-design.md 缺失 → exit 1', async () => {
    const root = await tmpRoot();
    await writeState(root, 't6', 'strict', { design: 'completed' });
    await writeFourArtifacts(root, 't6');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't6', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(false);
    expect(dd.message).toContain('detailed-design.md 缺失');
  });

  it('strict 档：detailed-design.md frontmatter 缺 role: technical-design → exit 1', async () => {
    const root = await tmpRoot();
    await writeState(root, 't-fm', 'strict', { design: 'completed' });
    await writeFourArtifacts(root, 't-fm');
    await writeDetailedDesign(root, 't-fm', false);

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't-fm', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(false);
    expect(dd.message).toContain('role: technical-design');
  });

  it('strict 档：design=skipped → detailed-design 缺失合法', async () => {
    const root = await tmpRoot();
    await writeState(root, 't7', 'strict', { design: 'skipped' });
    await writeFourArtifacts(root, 't7');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't7', phase: 'tasks' });
    expect(r.exitCode).toBe(0);
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(true);
    expect(dd.skipped).toBe('design 已确认跳过');
  });

  it('strict 档：design=in_progress → detailed_design 不通过（不是 completed 也不是 skipped）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't8', 'strict', { design: 'in_progress' });
    await writeFourArtifacts(root, 't8');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't8', phase: 'tasks' });
    expect(r.exitCode).toBe(1);
    const dd = r.payload!.checks.find((c) => c.name === 'detailed_design')!;
    expect(dd.ok).toBe(false);
    expect(dd.message).toContain('runtime.design.status=in_progress');
  });

  it('verify 入口：tweak 档无四件套也通过（原 SKILL.md 漂移点），前一阶段是 build', async () => {
    const root = await tmpRoot();
    await writeState(root, 't9', 'tweak', { build: 'completed' });
    // tweak 档只有 tasks.md（没有 proposal / design / specs）
    const dir = path.join(root, 'openspec', 'changes', 't9');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'tasks.md'), '## 1. 实施\n- [x] 1.1 done\n', 'utf-8');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't9', phase: 'verify' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.prev_phase).toBe('build');
    expect(r.payload!.checks.find((c) => c.name === 'four_artifacts')!.skipped).toBe(
      'tweak 档不要求四件套',
    );
  });

  it('verify 入口：tasks.md 有未勾选项 → exit 1，message 带编号与数量', async () => {
    const root = await tmpRoot();
    await writeState(root, 'tv', 'normal', { build: 'completed' });
    await writeFourArtifacts(root, 'tv');
    const tasksFile = path.join(root, 'openspec', 'changes', 'tv', 'tasks.md');
    await writeFile(
      tasksFile,
      ['## 1. 实施', '- [x] 1.1 done', '- [ ] 1.2 pending', '  - [ ] 1.2.1 sub', ''].join('\n'),
      'utf-8',
    );

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 'tv', phase: 'verify' });
    expect(r.exitCode).toBe(1);
    const t = r.payload!.checks.find((c) => c.name === 'tasks_all_checked')!;
    expect(t.ok).toBe(false);
    expect(t.message).toContain('2 项未勾选');
    expect(t.message).toContain('1.2');
    expect(t.message).toContain('1.2.1');
  });

  it('verify 入口：tasks.md 全部勾选（含子步骤）→ 通过', async () => {
    const root = await tmpRoot();
    await writeState(root, 'tv2', 'normal', { build: 'completed' });
    await writeFourArtifacts(root, 'tv2');
    const tasksFile = path.join(root, 'openspec', 'changes', 'tv2', 'tasks.md');
    await writeFile(
      tasksFile,
      ['## 1. 实施', '- [x] 1.1 done', '  - [x] 1.1.1 sub', '- [X] 1.2 done too', ''].join('\n'),
      'utf-8',
    );

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 'tv2', phase: 'verify' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.checks.find((c) => c.name === 'tasks_all_checked')!.ok).toBe(true);
  });

  it('非 verify 阶段不检查 tasks 勾选（build 入口 tasks 本就该有未勾项）', async () => {
    const root = await tmpRoot();
    await writeState(root, 'tb', 'normal', { tasks: 'completed' });
    await writeFourArtifacts(root, 'tb');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 'tb', phase: 'build' });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.checks.find((c) => c.name === 'tasks_all_checked')).toBeUndefined();
  });

  it('worktree_path 非空 → 以 worktree 为仓库根读 state 与产物', async () => {
    const root = await tmpRoot();
    // 主仓 state 带 worktree.path，指向 worktree 根
    await writeState(root, 't10', 'normal', { plan: 'completed' }, root);
    await writeFourArtifacts(root, 't10');

    const r = await runPhaseEntryCheck({
      repoRoot: '/nonexistent/main',
      taskId: 't10',
      phase: 'tasks',
      worktreePath: root,
    });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.repo_root).toBe(root);
  });

  it('workflow.mode 缺失 → exit 2（不按全序列/strict 猜档位）', async () => {
    const root = await tmpRoot();
    await writeState(root, 't11', null, { plan: 'completed' });
    await writeFourArtifacts(root, 't11');

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't11', phase: 'tasks' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('workflow.mode');
  });

  it('阶段不在本档序列（tweak 进 design）→ exit 1', async () => {
    const root = await tmpRoot();
    await writeState(root, 't12', 'tweak', { plan: 'completed' });

    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 't12', phase: 'design' });
    expect(r.exitCode).toBe(1);
    expect(r.message).toContain('不在');
  });

  it('state 文件不存在 → exit 2', async () => {
    const root = await tmpRoot();
    const r = await runPhaseEntryCheck({ repoRoot: root, taskId: 'nope', phase: 'tasks' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('state 文件不存在');
  });

  it('缺少 task_id → exit 2（须经 intake 进入）', async () => {
    const r = await runPhaseEntryCheck({ repoRoot: '/tmp', taskId: '', phase: 'tasks' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('intake');
  });

  it('kind 非 coding → exit 2（不按 coding 的阶段表猜其它族）', async () => {
    const r = await runPhaseEntryCheck({ repoRoot: '/tmp', taskId: 'x', phase: 'draft', kind: 'prd' });
    expect(r.exitCode).toBe(2);
    expect(r.message).toContain('仅支持 kind=coding');
  });
});
