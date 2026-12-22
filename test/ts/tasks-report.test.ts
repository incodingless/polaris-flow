/**
 * tasks-lint --report 结构查询测试（build Step 2 / 4 / 6 的计数口径）。
 */
import { writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runTasksReport } from '../../src/core/hooks/tasks-lint.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

async function writeTasks(root: string, content: string): Promise<string> {
  const file = path.join(root, 'tasks.md');
  await writeFile(file, content, 'utf-8');
  return file;
}

describe('runTasksReport', () => {
  it('文件缺失 → exit 1', async () => {
    const root = await tmpDir('polaris-report-');
    const r = await runTasksReport(path.join(root, 'nope.md'));
    expect(r.exitCode).toBe(1);
    expect(r.report).toBeUndefined();
  });

  it('批次 / 顶层任务 / 子步骤 / Documentation Sync 口径', async () => {
    const root = await tmpDir('polaris-report-');
    const file = await writeTasks(
      root,
      [
        '## 1. 数据层',
        '- [x] 1.1 建表 <!-- TDD 任务 -->',
        '- [ ] 1.2 仓储',
        '  - [ ] 1.2.1 RED',
        '  - [x] 1.2.2 GREEN',
        '',
        '## 2. 接口层',
        '- [x] 2.1 路由',
        '',
        '## 3. Documentation Sync',
        '- [ ] 3.1 同步文档',
        '',
      ].join('\n'),
    );
    const r = await runTasksReport(file);
    expect(r.exitCode).toBe(0);
    const report = r.report!;
    expect(report.batches.map((b) => b.num)).toEqual([1, 2, 3]);
    expect(report.batches[0]!.done).toBe(false);
    expect(report.batches[1]!.done).toBe(true);
    // 实施口径排除 Documentation Sync
    expect(report.impl.total_tasks).toBe(3);
    expect(report.impl.unchecked_tasks).toBe(1);
    expect(report.impl.unchecked_top_ids).toEqual(['1.2']);
    // 顶层合计（含 Documentation Sync）
    expect(report.top).toEqual({ total: 4, checked: 2, unchecked: 2 });
    expect(report.doc_sync?.num).toBe(3);
    expect(report.doc_sync?.done).toBe(false);
    // 全文档复选框：含子步骤
    expect(report.checkbox.total).toBe(6);
    expect(report.checkbox.unchecked).toBe(3);
    expect(report.checkbox.unchecked_top).toBe(2);
    expect(report.checkbox.unchecked_subtasks).toBe(1);
    expect(report.checkbox.unchecked_items.map((i) => i.id)).toEqual(['1.2', '1.2.1', '3.1']);
    expect(report.checkbox.unchecked_items.find((i) => i.id === '1.2')?.kind).toBe('task');
    expect(report.checkbox.unchecked_items.find((i) => i.id === '1.2.1')?.kind).toBe('subtask');
    expect(report.all_done).toBe(false);
  });

  it('全部勾选 → all_done=true', async () => {
    const root = await tmpDir('polaris-report-');
    const file = await writeTasks(
      root,
      [
        '## 1. 全勾',
        '- [x] 1.1 a',
        '- [X] 1.2 b',
        '',
        '## 2. Documentation Sync',
        '- [x] 2.1 s',
        '',
      ].join('\n'),
    );
    const r = await runTasksReport(file);
    const report = r.report!;
    expect(report.all_done).toBe(true);
    expect(report.impl.unchecked_tasks).toBe(0);
    expect(report.batches[0]!.done).toBe(true);
    // 大写 X 也算勾选
    expect(report.batches[0]!.top_tasks[1]!.checked).toBe(true);
  });

  it('无批次结构的文档不崩（batches 为空）', async () => {
    const root = await tmpDir('polaris-report-');
    const file = await writeTasks(root, '- [ ] 散装任务\n');
    const r = await runTasksReport(file);
    expect(r.exitCode).toBe(0);
    expect(r.report!.batches).toEqual([]);
    expect(r.report!.impl.total_tasks).toBe(0);
  });
});
