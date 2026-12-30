/**
 * `polaris uninstall` 第一步 root 门禁单测。
 *
 * 卸载会清理 sudo 安装的 root 属主产物、npm 全局 prefix 与系统级共享目录，普通用户
 * 必然删不干净 —— 命令第一步即校验 root：非 root（含 --dry-run）提示 `sudo polaris
 * uninstall` 重跑并退出，不进入任何交互、不删任何内容；以 root 运行才放行后续流程。
 *
 * 非 root 用例要求测试进程本身非 root（CI / 开发机常态）；root 放行用例通过
 * stub `process.getuid` 模拟。Windows 无 getuid，门禁本身跳过，用例整组跳过。
 */
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkbox, confirm } from '@inquirer/prompts';
import { execFileSync } from 'child_process';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { uninstallCommand } from '../../src/commands/uninstall.js';

vi.mock('@inquirer/prompts', () => ({
  checkbox: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('child_process', () => ({
  execFileSync: vi.fn(() => {
    throw new Error('execFileSync is mocked out in tests');
  }),
  execSync: vi.fn(() => {
    throw new Error('execSync is mocked out in tests');
  }),
  exec: vi.fn(),
  execFile: vi.fn(),
  spawn: vi.fn(),
}));

const onWindows = process.platform === 'win32';
const isRoot = process.getuid?.() === 0;

const created: string[] = [];
let rootDir = '';
let homeDir = '';
let originalIsTTY: boolean | undefined;

beforeAll(async () => {
  await loadI18n();
});

beforeEach(async () => {
  rootDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-uninst-gate-'));
  created.push(rootDir);
  homeDir = path.join(rootDir, 'home');
  await mkdir(homeDir, { recursive: true });
  await writeFile(path.join(homeDir, 'polaris.yaml'), 'x', 'utf-8');

  // 隔离 ~/.polaris、系统级共享目录与全局项目注册表
  process.env.POLARIS_HOME_DIR = homeDir;
  process.env.POLARIS_SYSTEM_DIR = path.join(rootDir, 'no-such-system-dir');
  process.env.POLARIS_PROJECTS_FILE = path.join(rootDir, 'projects.json');

  originalIsTTY = process.stdin.isTTY;
  Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });

  vi.mocked(checkbox).mockReset();
  vi.mocked(confirm).mockReset();
  vi.mocked(execFileSync).mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete process.env.POLARIS_HOME_DIR;
  delete process.env.POLARIS_SYSTEM_DIR;
  delete process.env.POLARIS_PROJECTS_FILE;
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

describe.skipIf(onWindows || isRoot)('polaris uninstall 第一步 root 门禁（非 root）', () => {
  it('非 root 执行 → 第一步即提示 sudo 重跑并退出，不进入交互、不删任何内容', async () => {
    await uninstallCommand({});

    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
    expect(vi.mocked(checkbox)).not.toHaveBeenCalled();
    expect(existsSync(homeDir)).toBe(true);
    const errors = vi.mocked(console.error).mock.calls.map((args) => args.join(' ')).join('\n');
    expect(errors).toContain('sudo polaris uninstall');
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
  });

  it('非 root --dry-run → 同样在第一步被拒', async () => {
    await uninstallCommand({ dryRun: true });

    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
    expect(existsSync(homeDir)).toBe(true);
    const errors = vi.mocked(console.error).mock.calls.map((args) => args.join(' ')).join('\n');
    expect(errors).toContain('sudo polaris uninstall');
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
  });
});

describe.skipIf(onWindows)('polaris uninstall root 身份放行', () => {
  it('root 运行 → 通过门禁走完卸载流程（~/.polaris 被删）', async () => {
    if (typeof process.getuid === 'function') {
      vi.spyOn(process, 'getuid').mockReturnValue(0);
    }
    vi.mocked(confirm).mockResolvedValue(true);
    vi.mocked(checkbox).mockResolvedValue([]);

    await uninstallCommand({});

    expect(existsSync(homeDir)).toBe(false);
    expect(process.exitCode).toBeUndefined();
  });
});
