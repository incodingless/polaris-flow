/**
 * tasks-lint 测试：tasks.md 批次结构 / Documentation Sync 校验（core/runtime/tasks/tasks-lint.ts）。
 */
import { writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runTasksLint } from '../../src/core/runtime/tasks/tasks-lint.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

describe('tasks-lint', () => {
  it('缺 Documentation Sync → fail', async () => {
    const root = await tmpDir('polaris-lint-');
    const file = path.join(root, 'tasks.md');
    await writeFile(file, '## Tasks\n- [ ] do stuff\n', 'utf-8');
    const r = await runTasksLint(file);
    expect(r.pass).toBe(false);
    expect(r.violations.some((v) => v.includes('Documentation Sync'))).toBe(true);
  });

  it('合规文件通过', async () => {
    const root = await tmpDir('polaris-lint-ok-');
    const file = path.join(root, 'tasks.md');
    await writeFile(
      file,
      '## Tasks\n- [ ] implement\n\n## Documentation Sync\n- [ ] sync docs\n',
      'utf-8',
    );
    const r = await runTasksLint(file);
    expect(r.pass).toBe(true);
  });

  it('无 ## N. 批次结构 → 不触发批次校验', async () => {
    const root = await tmpDir('polaris-lint-nobatch-');
    const file = path.join(root, 'tasks.md');
    await writeFile(
      file,
      '## Tasks\n- [ ] implement\n\n## Documentation Sync\n- [ ] sync docs\n',
      'utf-8',
    );
    const r = await runTasksLint(file);
    expect(r.violations.some((v) => v.includes('批次'))).toBe(false);
  });

  it('批次编号不连续 → fail', async () => {
    const root = await tmpDir('polaris-lint-gap-');
    const file = path.join(root, 'tasks.md');
    await writeFile(
      file,
      [
        '## 1. 首批',
        '- [ ] 1.1 do',
        '',
        '## 3. 跳批',
        '- [ ] 3.1 do',
        '',
        '## 4. Documentation Sync',
        '- [ ] 4.1 sync',
        '',
      ].join('\n'),
      'utf-8',
    );
    const r = await runTasksLint(file);
    expect(r.pass).toBe(false);
    expect(r.violations.some((v) => v.includes('批次编号不连续'))).toBe(true);
  });

  it('单批顶层任务 9 个 → fail；8 个 → pass', async () => {
    const root = await tmpDir('polaris-lint-cap-');
    const file = path.join(root, 'tasks.md');
    const group = (n: number) =>
      ['## 1. 批次']
        .concat(Array.from({ length: n }, (_, i) => `- [ ] 1.${i + 1} task`))
        .join('\n');
    await writeFile(
      file,
      [group(9), '', '## 2. Documentation Sync', '- [ ] 2.1 sync', ''].join('\n'),
      'utf-8',
    );
    const over = await runTasksLint(file);
    expect(over.pass).toBe(false);
    expect(over.violations.some((v) => v.includes('超过单批上限 8'))).toBe(true);

    await writeFile(
      file,
      [group(8), '', '## 2. Documentation Sync', '- [ ] 2.1 sync', ''].join('\n'),
      'utf-8',
    );
    const ok = await runTasksLint(file);
    expect(ok.pass).toBe(true);
  });

  it('plan 粗骨架样例（## N. 连续 + TDD 五步）→ 无批次违规', async () => {
    const root = await tmpDir('polaris-lint-coarse-');
    const file = path.join(root, 'tasks.md');
    await writeFile(
      file,
      [
        '# change — 实施任务计划',
        '## 1. 首批',
        '- [ ] 1.1 实现功能 <!-- TDD 任务 -->',
        '  - [ ] 1.1.1 写失败测试',
        '  - [ ] 1.1.2 验证 RED',
        '  - [ ] 1.1.3 写最小实现',
        '  - [ ] 1.1.4 验证 GREEN',
        '  - [ ] 1.1.5 重构',
        '## 2. Documentation Sync',
        '- [ ] 2.1 同步 design.md',
        '',
      ].join('\n'),
      'utf-8',
    );
    const r = await runTasksLint(file);
    expect(r.violations.some((v) => v.includes('批次'))).toBe(false);
  });
});
