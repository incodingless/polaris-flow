/**
 * verify-signals 测试：verify Step 9 规模启发式三项计数。
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

import { runVerifySignals } from '../../src/core/hooks/verify-signals.js';

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function tmpGitRepo(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-sig-'));
  roots.push(root);
  const g = (args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  g(['init', '-q']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'user.name', 't']);
  return root;
}

async function writeTasks(root: string, rel: string, topTasks: number): Promise<string> {
  const abs = path.join(root, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  const lines = ['## 1. 实施'];
  for (let i = 1; i <= topTasks; i += 1) lines.push(`- [ ] 1.${i} 任务${i}`);
  lines.push('', '## 2. Documentation Sync', '- [ ] 2.1 sync', '');
  await writeFile(abs, lines.join('\n'), 'utf-8');
  return abs;
}

describe('runVerifySignals', () => {
  it('三项计数：tasks 条数 / capability 目录数 / 工作区口径变更文件数', async () => {
    const root = await tmpGitRepo();
    const tasksRel = 'openspec/changes/demo/tasks.md';
    const tasksAbs = await writeTasks(root, tasksRel, 5);

    // specs：两个 capability 目录（其一含非空 spec.md，另一含嵌套空文件 → 只计有非空文件的）
    const specsDir = path.join(root, 'openspec/changes/demo/specs');
    await mkdir(path.join(specsDir, 'cap-a'), { recursive: true });
    await writeFile(path.join(specsDir, 'cap-a', 'spec.md'), '# requirement\n', 'utf-8');
    await mkdir(path.join(specsDir, 'cap-b', 'sub'), { recursive: true });
    await writeFile(path.join(specsDir, 'cap-b', 'sub', 'x.md'), 'content\n', 'utf-8');
    await mkdir(path.join(specsDir, 'cap-empty'), { recursive: true });

    await writeFile(path.join(root, 'base.txt'), 'v1\n', 'utf-8');
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', ['-C', root, 'commit', '-qm', 'init']);

    // 工作区改动：1 个已跟踪修改 + 1 个未跟踪（.polaris 由 exclude-standard 忽略与否不影响断言）
    await writeFile(tasksAbs + '.bak', 'x\n', 'utf-8'); // 未跟踪
    await writeFile(path.join(root, 'base.txt'), 'v2\n', 'utf-8'); // 已跟踪修改

    const r = await runVerifySignals({ repoRoot: root, tasksPath: tasksRel });
    expect(r.exitCode).toBe(0);
    const p = r.payload!;
    expect(p.tasks_count).toBe(6); // 5 + Documentation Sync 1（顶层合计口径）
    expect(p.tasks_unchecked).toBe(5); // 实施组口径（排除 Documentation Sync）
    expect(p.spec_capabilities).toBe(2);
    expect(p.changed_files_source).toBe('working_tree');
    expect(p.changed_files).toBe(2);
    expect(p.base_ref).toBeNull();
  });

  it('--base 走提交区间口径（区间 + 工作区并集）', async () => {
    const root = await tmpGitRepo();
    const tasksRel = 'openspec/changes/demo/tasks.md';
    const tasksAbs = await writeTasks(root, tasksRel, 2);
    await writeFile(path.join(root, 'a.txt'), 'v1\n', 'utf-8');
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', ['-C', root, 'commit', '-qm', 'init']);
    const base = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();

    await writeFile(path.join(root, 'b.txt'), 'new\n', 'utf-8');
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', ['-C', root, 'commit', '-qm', 'second']);
    await writeFile(tasksAbs, tasksAbs ? '## 1. 改\n- [x] 1.1 done\n' : '', 'utf-8'); // 工作区再改

    const r = await runVerifySignals({ repoRoot: root, tasksPath: tasksRel, baseRef: base });
    expect(r.exitCode).toBe(0);
    const p = r.payload!;
    expect(p.changed_files_source).toBe('base_range');
    expect(p.base_ref).toBe(base);
    // base...HEAD = b.txt；工作区再改 tasks.md → 并集 2
    expect(p.changed_files).toBe(2);
  });

  it('tasks.md 缺失 → exit 1；specs 目录缺失 → capability 0', async () => {
    const root = await tmpGitRepo();
    const miss = await runVerifySignals({ repoRoot: root, tasksPath: 'nope/tasks.md' });
    expect(miss.exitCode).toBe(1);

    const tasksAbs = await writeTasks(root, 'openspec/changes/demo/tasks.md', 1);
    const r = await runVerifySignals({ repoRoot: root, tasksPath: tasksAbs });
    expect(r.exitCode).toBe(0);
    expect(r.payload!.spec_capabilities).toBe(0);
  });
});
