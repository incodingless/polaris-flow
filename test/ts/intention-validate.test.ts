/**
 * intention-validate 测试：intention.md 必需节校验（core/hooks/intention-validate.ts）。
 */
import { writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import {
  INTENTION_REQUIRED_SECTIONS,
  runIntentionValidate,
} from '../../src/core/hooks/intention-validate.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

describe('intention-validate', () => {
  function fullIntention(): string {
    return INTENTION_REQUIRED_SECTIONS.map((h) => `${h}\n- content\n`).join('\n');
  }

  it('缺文件 → exit 1 且返回 message', async () => {
    const root = await tmpDir('polaris-iv-');
    const missingPath = path.join(root, 'missing.md');
    const r = await runIntentionValidate(missingPath);
    expect(r.exitCode).toBe(1);
    expect(r.missing).toEqual([]);
    expect(r.payload).toBeUndefined();
    expect(r.message).toContain('intention.md 不存在');
    expect(r.message).toContain(missingPath);
  });

  it('缺节 → exit 2 且 missing / payload / message 齐备', async () => {
    const root = await tmpDir('polaris-iv-miss-');
    const file = path.join(root, 'intention.md');
    await writeFile(file, '## Reframe 历程\n- x\n\n## 目标\n- y\n', 'utf-8');
    const r = await runIntentionValidate(file);
    expect(r.exitCode).toBe(2);
    expect(r.missing.length).toBeGreaterThan(0);
    expect(r.missing).toContain('## 宪法对齐');
    expect(r.payload).toEqual({ missing: r.missing });
    expect(r.message).toContain('intention.md 不完整');
    expect(r.message).toContain('## 宪法对齐');
  });

  it('仅有注释的空节 → exit 2', async () => {
    const root = await tmpDir('polaris-iv-empty-');
    const file = path.join(root, 'intention.md');
    const parts = INTENTION_REQUIRED_SECTIONS.map((h) => {
      if (h === '## 前提') return `${h}\n<!-- 注释 only -->\n`;
      return `${h}\n- ok\n`;
    });
    await writeFile(file, parts.join('\n'), 'utf-8');
    const r = await runIntentionValidate(file);
    expect(r.exitCode).toBe(2);
    expect(r.missing).toContain('## 前提');
    expect(r.payload).toEqual({ missing: r.missing });
    expect(r.message).toContain('## 前提');
  });

  it('齐全非空 → exit 0', async () => {
    const root = await tmpDir('polaris-iv-ok-');
    const file = path.join(root, 'intention.md');
    await writeFile(file, fullIntention(), 'utf-8');
    const r = await runIntentionValidate(file);
    expect(r.exitCode).toBe(0);
    expect(r.missing).toEqual([]);
    expect(r.payload).toBeUndefined();
    expect(r.message).toBeUndefined();
  });
});
