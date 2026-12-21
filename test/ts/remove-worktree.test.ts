/**
 * `polaris remove` worktree 交互口径单测。
 *
 * worktree 容器 `.worktree/` 默认不移除：仅交互确认路径（非 --yes / 非 dry-run / TTY）
 * 单独询问，用户选择「是」才加入删除清单；`--yes` 与 `--dry-run` 不询问、一律保留。
 * `vi.mock('@inquirer/prompts')` 固定 confirm 返回值，模拟两次确认
 * （worktree 询问 → 总确认）的先后顺序。
 */
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { confirm } from '@inquirer/prompts';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { runRemove } from '../../src/commands/remove.js';

vi.mock('@inquirer/prompts', () => ({
  confirm: vi.fn(),
  checkbox: vi.fn(),
}));

const created: string[] = [];
let projectDir = '';
let originalIsTTY: boolean | undefined;

beforeAll(async () => {
  await loadI18n();
});

beforeEach(async () => {
  projectDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-remove-wt-'));
  created.push(projectDir);
  // 已 init 的项目 + worktree 容器（含一个子工作树）
  await mkdir(path.join(projectDir, '.polaris'), { recursive: true });
  await writeFile(path.join(projectDir, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');
  await mkdir(path.join(projectDir, '.worktree', 'wt-1'), { recursive: true });
  await writeFile(path.join(projectDir, '.worktree', 'wt-1', 'x.txt'), 'x', 'utf-8');

  originalIsTTY = process.stdin.isTTY;
  Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });

  vi.mocked(confirm).mockReset();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  Object.defineProperty(process.stdin, 'isTTY', {
    value: originalIsTTY,
    configurable: true,
    writable: true,
  });
  vi.restoreAllMocks();
});

afterAll(async () => {
  for (const dir of created.splice(0).reverse()) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe('polaris remove 的 worktree 询问', () => {
  it('worktree 询问选「是」→ .polaris 与 .worktree 一并移除', async () => {
    vi.mocked(confirm)
      .mockResolvedValueOnce(true) // worktree 询问
      .mockResolvedValueOnce(true); // 总确认

    const result = await runRemove(projectDir, { targets: ['assets'] });

    expect(result.removed).toContain(path.join(projectDir, '.polaris'));
    expect(result.removed).toContain(path.join(projectDir, '.worktree'));
    expect(existsSync(path.join(projectDir, '.worktree'))).toBe(false);
    expect(vi.mocked(confirm)).toHaveBeenCalledTimes(2);
  });

  it('worktree 询问选「否」→ .polaris 移除、.worktree 保留', async () => {
    vi.mocked(confirm)
      .mockResolvedValueOnce(false) // worktree 询问
      .mockResolvedValueOnce(true); // 总确认

    await runRemove(projectDir, { targets: ['assets'] });

    expect(existsSync(path.join(projectDir, '.polaris'))).toBe(false);
    expect(existsSync(path.join(projectDir, '.worktree'))).toBe(true);
    expect(vi.mocked(confirm)).toHaveBeenCalledTimes(2);
  });

  it('--yes：不询问，.worktree 默认保留', async () => {
    await runRemove(projectDir, { targets: ['assets'], yes: true });

    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
    expect(existsSync(path.join(projectDir, '.polaris'))).toBe(false);
    expect(existsSync(path.join(projectDir, '.worktree'))).toBe(true);
  });

  it('dry-run：不询问、不删除，.worktree 与 .polaris 原样', async () => {
    vi.mocked(confirm).mockResolvedValue(true);

    await runRemove(projectDir, { targets: ['assets'], dryRun: true });

    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
    expect(existsSync(path.join(projectDir, '.polaris'))).toBe(true);
    expect(existsSync(path.join(projectDir, '.worktree'))).toBe(true);
  });
});
