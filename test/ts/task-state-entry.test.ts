/**
 * task-state-entry 单元测试：路径 get/set、阶段进出、身份字段、worktree。
 */
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { getByPath, setByPath } from '../../src/utils/dotted-path.js';
import {
  applyCompletePhase,
  applyEnterPhase,
  applyIdentity,
  resolveBlockStyle,
} from '../../src/core/runtime/tasks/phase-block.js';
import { parseSetValue } from '../../src/core/runtime/tasks/parse-set-value.js';
import { runTaskStateEntry } from '../../src/core/runtime/tasks/task-state-entry.js';

async function tmpRepo(): Promise<string> {
  const dir = await import('fs/promises').then((fs) =>
    fs.mkdtemp(path.join(os.tmpdir(), 'polaris-tse-')),
  );
  await mkdir(path.join(dir, '.polaris', 'tasks', 't1'), { recursive: true });
  return dir;
}

describe('path helpers', () => {
  it('getByPath / setByPath 嵌套读写', () => {
    const o: Record<string, unknown> = {};
    setByPath(o, 'draft.gate.passed', true);
    expect(getByPath(o, 'draft.gate.passed')).toBe(true);
    expect(getByPath(o, 'draft.gate.missing')).toBeUndefined();
  });

  it('parseSetValue 解析标量', () => {
    expect(parseSetValue('true')).toBe(true);
    expect(parseSetValue('false')).toBe(false);
    expect(parseSetValue('42')).toBe(42);
    expect(parseSetValue('hello')).toBe('hello');
    expect(parseSetValue('"x=y"')).toBe('x=y');
  });

  it('parseSetValue：@now 解析为当前 UTC ISO 时间戳', () => {
    const before = Date.now() - 1000;
    const value = parseSetValue('@now');
    expect(typeof value).toBe('string');
    expect(Number.isNaN(Date.parse(value as string))).toBe(false);
    const ts = Date.parse(value as string);
    expect(ts).toBeGreaterThanOrEqual(before);
    expect(ts).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('resolveBlockStyle：kind 与 runtime 启发式', () => {
    expect(resolveBlockStyle({}, 'coding', 'auto')).toBe('runtime');
    expect(resolveBlockStyle({}, 'requirement', 'auto')).toBe('top-level');
    expect(resolveBlockStyle({ runtime: {} }, null, 'auto')).toBe('runtime');
    expect(resolveBlockStyle({}, null, 'auto')).toBe('top-level');
    expect(resolveBlockStyle({}, 'coding', 'top-level')).toBe('top-level');
  });
});

describe('applyEnter / complete / identity', () => {
  it('change 走 runtime 块；requirement 走顶层块', () => {
    const entered = applyEnterPhase({}, 'draft', 'top-level');
    expect(getByPath(entered, 'workflow.phase')).toBe('draft');
    expect(getByPath(entered, 'draft.status')).toBe('in_progress');
    expect(getByPath(entered, 'draft.started_at')).toBeTruthy();

    const rt = applyEnterPhase({}, 'verify', 'runtime');
    expect(getByPath(rt, 'runtime.verify.status')).toBe('in_progress');

    const done = applyCompletePhase(entered, 'draft', 'top-level', 'refine');
    expect(getByPath(done, 'draft.status')).toBe('completed');
    expect(getByPath(done, 'workflow.phase')).toBe('refine');
  });

  it('set-identity 只写传入顶层键', () => {
    const s = applyIdentity({ workflow: { phase: 'discovery' } } as Record<string, unknown>, {
      reqNameCn: '权限',
      reqPrefix: 'UAP',
    });
    expect(s.req_name_cn).toBe('权限');
    expect(s.req_prefix).toBe('UAP');
    expect(getByPath(s, 'workflow.phase')).toBe('discovery');
    expect(() => applyIdentity({}, {})).toThrow(/至少需要一个/);
  });
});

describe('runTaskStateEntry', () => {
  it('get / set / enter-phase / complete-phase / get-identity 端到端', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(statePath, 'task_kind: requirement\nworkflow:\n  phase: idle\n', 'utf-8');

    const setR = await runTaskStateEntry({
      op: 'set',
      repoRoot: repo,
      taskId: 't1',
      kind: 'requirement',
      sets: ['draft.gate.passed=true'],
    });
    expect(setR.exitCode).toBe(0);

    const getR = await runTaskStateEntry({
      op: 'get',
      repoRoot: repo,
      taskId: 't1',
      paths: ['draft.gate.passed'],
    });
    expect(getR.exitCode).toBe(0);
    expect(getR.value).toBe(true);

    const enter = await runTaskStateEntry({
      op: 'enter-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'requirement',
      phase: 'draft',
    });
    expect(enter.exitCode).toBe(0);

    const complete = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'requirement',
      phase: 'draft',
      nextPhase: 'refine',
    });
    expect(complete.exitCode).toBe(0);

    const raw = await readFile(statePath, 'utf-8');
    expect(raw).toMatch(/phase:\s*refine/);
    expect(raw).toMatch(/status:\s*completed/);

    const id = await runTaskStateEntry({
      op: 'set-identity',
      repoRoot: repo,
      taskId: 't1',
      reqNameCn: '用户权限',
      reqPrefix: 'UAP',
    });
    expect(id.exitCode).toBe(0);

    const gotId = await runTaskStateEntry({
      op: 'get-identity',
      repoRoot: repo,
      taskId: 't1',
    });
    expect(gotId.exitCode).toBe(0);
    expect((gotId.value as Record<string, unknown>).req_prefix).toBe('UAP');
    expect((gotId.value as Record<string, unknown>).req_name_cn).toBe('用户权限');
  });

  it('complete-phase 缺省 --next-phase → 按 workflow.mode 从阶段表派生（tweak 跳过 plan）', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');

    await writeFile(
      statePath,
      [
        'task_kind: coding',
        'workflow:',
        '  phase: specify',
        '  mode: tweak',
        'requirement:',
        '  complexity_level: trivial',
        '  risk_level: trivial',
        '  current_tier: trivial',
        'runtime: {}',
      ].join('\n'),
      'utf-8',
    );
    const tweak = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'specify',
    });
    expect(tweak.exitCode).toBe(0);
    expect(await readFile(statePath, 'utf-8')).toMatch(/phase:\s*tasks/);

    await writeFile(
      statePath,
      [
        'task_kind: coding',
        'workflow:',
        '  phase: specify',
        '  mode: strict',
        'requirement:',
        '  complexity_level: standard',
        '  risk_level: trivial',
        '  current_tier: standard',
        'runtime: {}',
      ].join('\n'),
      'utf-8',
    );
    const strict = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'specify',
    });
    expect(strict.exitCode).toBe(0);
    expect(await readFile(statePath, 'utf-8')).toMatch(/phase:\s*plan/);
  });

  it('complete-phase 显式 --next-phase 优先于派生值（plan 的二分支依赖它）', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: plan\n  mode: strict\n  artifact_review_mode: per_batch\nruntime: {}\n',
      'utf-8',
    );
    const r = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'plan',
      nextPhase: 'tasks', // 派生值本是 design，显式传入必须覆盖它
    });
    expect(r.exitCode).toBe(0);
    const raw = await readFile(statePath, 'utf-8');
    expect(raw).toMatch(/phase:\s*tasks/);
    expect(raw).not.toMatch(/phase:\s*design/);
  });

  it('complete-phase specify：分级三字段缺失 → exit 3 阻断并列出缺失字段', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: specify\n  mode: normal\nrequirement:\n  complexity_level: standard\nruntime: {}\n',
      'utf-8',
    );
    const r = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'specify',
    });
    expect(r.exitCode).toBe(3);
    expect(r.message).toContain('requirement.risk_level');
    expect(r.message).toContain('requirement.current_tier');
    // 阻断时不得推进 phase
    expect(await readFile(statePath, 'utf-8')).toMatch(/phase:\s*specify/);
  });

  it('complete-phase specify：三字段为模板缺省 none 同样视为未落盘 → exit 3', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: specify\n  mode: normal\nrequirement:\n  complexity_level: none\n  risk_level: none\n  current_tier: none\nruntime: {}\n',
      'utf-8',
    );
    const r = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'specify',
    });
    expect(r.exitCode).toBe(3);
    expect(r.message).toContain('complexity_level');
  });

  it('complete-phase plan：artifact_review_mode 为空 / 非法 → exit 3 阻断', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: plan\n  mode: normal\nruntime: {}\n',
      'utf-8',
    );
    const empty = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'plan',
      nextPhase: 'tasks',
    });
    expect(empty.exitCode).toBe(3);
    expect(empty.message).toContain('artifact_review_mode');

    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: plan\n  mode: normal\n  artifact_review_mode: bogus\nruntime: {}\n',
      'utf-8',
    );
    const bogus = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'plan',
      nextPhase: 'tasks',
    });
    expect(bogus.exitCode).toBe(3);
    expect(bogus.message).toContain('per_batch | after_all');
    expect(await readFile(statePath, 'utf-8')).toMatch(/phase:\s*plan/);
  });

  it('出口校验只对登记了规则的 kind/phase 生效（requirement 的 complete-phase 不受影响）', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(statePath, 'task_kind: requirement\nworkflow:\n  phase: draft\n', 'utf-8');
    const r = await runTaskStateEntry({
      op: 'complete-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'requirement',
      phase: 'draft',
      nextPhase: 'refine',
    });
    expect(r.exitCode).toBe(0);
  });

  it('change enter-phase 写入 runtime.<phase>', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      statePath,
      'task_kind: coding\nworkflow:\n  phase: tasks\nruntime: {}\n',
      'utf-8',
    );

    const r = await runTaskStateEntry({
      op: 'enter-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'build',
    });
    expect(r.exitCode).toBe(0);
    const raw = await readFile(statePath, 'utf-8');
    expect(raw).toMatch(/phase:\s*build/);
    expect(raw).toContain('runtime:');
    expect(raw).toMatch(/status:\s*in_progress/);
  });

  it('prototype set-identity 写 name/page_prefix', async () => {
    const repo = await tmpRepo();
    const statePath = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(statePath, 'task_kind: prototype\nworkflow:\n  phase: blueprint\n', 'utf-8');

    const r = await runTaskStateEntry({
      op: 'set-identity',
      repoRoot: repo,
      taskId: 't1',
      name: '合同审查',
      pagePrefix: 'CR',
      workDir: path.join(repo, '.polaris', 'tasks', 't1'),
    });
    expect(r.exitCode).toBe(0);
    const got = await runTaskStateEntry({
      op: 'get',
      repoRoot: repo,
      taskId: 't1',
      paths: ['name', 'page_prefix'],
    });
    expect(got.value).toEqual({ name: '合同审查', page_prefix: 'CR' });
  });

  it('缺 task-id → exit 3；缺文件 get → exit 2', async () => {
    const noId = await runTaskStateEntry({ op: 'get', paths: ['phase'] });
    expect(noId.exitCode).toBe(3);

    const repo = await tmpRepo();
    const missing = await runTaskStateEntry({
      op: 'get',
      repoRoot: repo,
      taskId: 'no-such',
      paths: ['phase'],
    });
    expect(missing.exitCode).toBe(2);
  });

  it('worktree.path 存在时优先读写 worktree 内 state', async () => {
    const repo = await tmpRepo();
    const wt = path.join(repo, '.worktree', 't1');
    await mkdir(path.join(wt, '.polaris', 'tasks', 't1'), { recursive: true });
    const mainState = path.join(repo, '.polaris', 'tasks', 't1', 'state.yaml');
    const wtState = path.join(wt, '.polaris', 'tasks', 't1', 'state.yaml');
    await writeFile(
      mainState,
      `task_kind: coding\nworkflow:\n  phase: plan\ngit:\n  worktree:\n    path: ${JSON.stringify(wt)}\n`,
      'utf-8',
    );
    await writeFile(wtState, 'task_kind: coding\nworkflow:\n  phase: plan\nruntime: {}\n', 'utf-8');

    const r = await runTaskStateEntry({
      op: 'enter-phase',
      repoRoot: repo,
      taskId: 't1',
      kind: 'coding',
      phase: 'design',
    });
    expect(r.exitCode).toBe(0);
    const wtRaw = await readFile(wtState, 'utf-8');
    expect(wtRaw).toMatch(/phase:\s*design/);
    const mainRaw = await readFile(mainState, 'utf-8');
    expect(mainRaw).toMatch(/phase:\s*plan/);
  });
});
