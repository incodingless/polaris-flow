/**
 * constitution-validity 测试：constitution.md 有效性校验与 config.constitution.path
 * 优先级（core/hooks/constitution-validity.ts）。
 */
import { mkdir, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runConstitutionValidity } from '../../src/core/hooks/constitution-validity.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

describe('constitution-validity', () => {
  it('不存在 → 2；占位符 → 1；完整 → 0', async () => {
    const root = await tmpDir('polaris-const-');
    expect((await runConstitutionValidity(root)).exitCode).toBe(2);

    const p = path.join(root, 'openspec', 'memory');
    await mkdir(p, { recursive: true });
    const file = path.join(p, 'constitution.md');
    await writeFile(file, '## Core Principles\n[PLACEHOLDER]\n**Version**: 1.0\n', 'utf-8');
    expect((await runConstitutionValidity(root)).exitCode).toBe(1);

    await writeFile(file, '## Core Principles\nrule\n**Version**: 1.0\n', 'utf-8');
    expect((await runConstitutionValidity(root)).exitCode).toBe(0);
  });

  it('优先读取 config.constitution.path', async () => {
    const root = await tmpDir('polaris-const-cfg-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await writeFile(
      path.join(root, '.polaris', 'config.yaml'),
      ['constitution:', '  path: custom/const.md', ''].join('\n'),
      'utf-8',
    );
    await mkdir(path.join(root, 'custom'), { recursive: true });
    await writeFile(
      path.join(root, 'custom', 'const.md'),
      '## Core Principles\nrule\n**Version**: 1.0\n',
      'utf-8',
    );
    expect((await runConstitutionValidity(root)).exitCode).toBe(0);
  });
});
