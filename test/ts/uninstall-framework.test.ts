/**
 * `polaris uninstall`（框架级卸载）单测。
 *
 * 框架卸载必须交互：`vi.mock('@inquirer/prompts')` 固定 checkbox/confirm 的返回值，
 * 模拟「多选项目 + 确认」等交互路径；`POLARIS_PROJECTS_FILE` 与 `POLARIS_HOME_DIR`
 * 把注册表和 `~/.polaris` 隔离到临时目录（否则会删用户真实主目录）；
 * 卸载第一步要求 root，beforeEach 里 stub `process.getuid` → 0 放行门禁
 * （CI 以普通用户跑测试；root 门禁本身的用例见 uninstall-root-gate.test.ts）；
 * `vi.mock('child_process')` 令 execFileSync 抛错 —— global-uninstall 的探测全部
 * catch 落空 → 回落 npm 命令，npm 卸载执行同样被 mock 吃掉，测试不触真实 npm。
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

// 覆盖加载图里 'child_process' 的全部运行时命名导出（type StdioOptions 编译期擦除）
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

const created: string[] = [];
let dirA = '';
let dirB = '';
let homeDir = '';
let originalIsTTY: boolean | undefined;

beforeAll(async () => {
  await loadI18n();
});

beforeEach(async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'polaris-uninst-fw-'));
  created.push(root);

  dirA = path.join(root, 'project-a');
  dirB = path.join(root, 'project-b');
  homeDir = path.join(root, 'home');

  // 项目 A：已 init + 带 openspec 落盘；项目 B：已 init；两者都登记进注册表
  await mkdir(path.join(dirA, '.polaris'), { recursive: true });
  await writeFile(path.join(dirA, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');
  await mkdir(path.join(dirA, 'openspec'), { recursive: true });
  await writeFile(path.join(dirA, 'openspec', 'proposal.md'), 'x', 'utf-8');
  await mkdir(path.join(dirB, '.polaris'), { recursive: true });
  await writeFile(path.join(dirB, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');

  // home（替代 ~/.polaris）：含 polaris.yaml 与注册表（与真实布局同构，随框架卸载一起消失）
  await mkdir(homeDir, { recursive: true });
  await writeFile(path.join(homeDir, 'polaris.yaml'), 'x', 'utf-8');
  await writeFile(
    path.join(homeDir, 'projects.json'),
    JSON.stringify({
      projects: [
        { id: 'proj-a', name: 'project-a', path: dirA, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'proj-b', name: 'project-b', path: dirB, createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      defaultProjectId: 'proj-a',
    }),
    'utf-8',
  );

  process.env.POLARIS_PROJECTS_FILE = path.join(homeDir, 'projects.json');
  process.env.POLARIS_HOME_DIR = homeDir;
  // 隔离系统级共享目录：不设会探测到机器真实的 /usr/local/share/polaris 并纳入删除计划
  process.env.POLARIS_SYSTEM_DIR = path.join(root, 'no-such-system-dir');

  originalIsTTY = process.stdin.isTTY;
  Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });

  // 卸载第一步要求 root：stub getuid → 0 放行门禁（Windows 无 getuid，门禁本就跳过）
  if (typeof process.getuid === 'function') {
    vi.spyOn(process, 'getuid').mockReturnValue(0);
  }

  vi.mocked(checkbox).mockReset();
  vi.mocked(confirm).mockReset();
  vi.mocked(execFileSync).mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete process.env.POLARIS_PROJECTS_FILE;
  delete process.env.POLARIS_HOME_DIR;
  delete process.env.POLARIS_SYSTEM_DIR;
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

describe('polaris uninstall（框架级卸载）', () => {
  it('多选项目 A 并确认 → A 的 .polaris/openspec 被清、B 不动、~/.polaris 被删', async () => {
    vi.mocked(checkbox).mockResolvedValue([dirA]);
    vi.mocked(confirm).mockResolvedValue(true);

    await uninstallCommand({});

    expect(existsSync(path.join(dirA, '.polaris'))).toBe(false);
    expect(existsSync(path.join(dirA, 'openspec'))).toBe(false);
    expect(existsSync(path.join(dirB, '.polaris'))).toBe(true);
    expect(existsSync(homeDir)).toBe(false);
    expect(existsSync(path.join(homeDir, 'projects.json'))).toBe(false);
  });

  it('多选为空（不选项目）→ 只卸全局程序，项目不受影响', async () => {
    vi.mocked(checkbox).mockResolvedValue([]);
    vi.mocked(confirm).mockResolvedValue(true);

    await uninstallCommand({});

    expect(existsSync(path.join(dirA, '.polaris'))).toBe(true);
    expect(existsSync(path.join(dirB, '.polaris'))).toBe(true);
    expect(existsSync(homeDir)).toBe(false);
  });

  it('dry-run：只列计划不删除；仅有伴随软件询问，不触发总确认', async () => {
    vi.mocked(checkbox).mockResolvedValue([dirA]);

    await uninstallCommand({ dryRun: true });

    // 唯一的 confirm 是伴随软件询问；总确认未到达
    expect(vi.mocked(confirm)).toHaveBeenCalledTimes(1);
    expect(existsSync(path.join(dirA, '.polaris'))).toBe(true);
    expect(existsSync(path.join(dirA, 'openspec'))).toBe(true);
    expect(existsSync(path.join(dirB, '.polaris'))).toBe(true);
    expect(existsSync(homeDir)).toBe(true);
  });

  it('总确认拒绝 → 什么都不删', async () => {
    // 第一次 confirm 是伴随软件询问（否），第二次是总确认（否）
    vi.mocked(confirm).mockResolvedValue(false);
    vi.mocked(checkbox).mockResolvedValue([dirA]);

    await uninstallCommand({});

    expect(existsSync(path.join(dirA, '.polaris'))).toBe(true);
    expect(existsSync(path.join(dirA, 'openspec'))).toBe(true);
    expect(existsSync(homeDir)).toBe(true);
  });

  it('伴随软件询问选「否」→ 只卸 polaris 本体，openspec/codegraph/superpowers 保留', async () => {
    vi.mocked(confirm)
      .mockResolvedValueOnce(false) // 伴随软件询问：否
      .mockResolvedValueOnce(true); // 总确认
    vi.mocked(checkbox).mockResolvedValue([]);

    await uninstallCommand({});

    const calls = vi.mocked(execFileSync).mock.calls as unknown as [
      string,
      string[],
      Record<string, unknown>?,
    ][];
    const executed = calls.map(([command, args]) => `${command} ${args.join(' ')}`);
    // 断言只认包名、不认卸载动词（npm uninstall / pnpm remove 随环境包管理器而异）：
    // polaris 本体进入处理范围（探测或卸载），伴随软件完全不出现
    expect(executed.some((s) => s.includes('polaris-flow'))).toBe(true);
    expect(executed.some((s) => s.includes('openspec'))).toBe(false);
    expect(executed.some((s) => s.includes('codegraph'))).toBe(false);
    expect(executed.some((s) => s.includes('skills remove'))).toBe(false);
    expect(existsSync(homeDir)).toBe(false);
  });

  it('伴随软件询问选「是」→ 连带卸载 openspec/codegraph 并执行 skills remove superpowers', async () => {
    vi.mocked(confirm)
      .mockResolvedValueOnce(true) // 伴随软件询问：是
      .mockResolvedValueOnce(true); // 总确认
    vi.mocked(checkbox).mockResolvedValue([]);

    await uninstallCommand({});

    const calls = vi.mocked(execFileSync).mock.calls as unknown as [
      string,
      string[],
      Record<string, unknown>?,
    ][];
    const executed = calls.map(([command, args]) => `${command} ${args.join(' ')}`);
    expect(executed.some((s) => s.includes('openspec'))).toBe(true);
    expect(executed.some((s) => s.includes('codegraph'))).toBe(true);
    expect(executed.some((s) => s.includes('skills remove obra/superpowers'))).toBe(true);
    expect(existsSync(homeDir)).toBe(false);
  });

  it('superpowers 卸载带 npx --yes / skills -y / timeout（防 sudo 无缓存时挂死）', async () => {
    vi.mocked(confirm)
      .mockResolvedValueOnce(true) // 伴随软件询问：是
      .mockResolvedValueOnce(true); // 总确认
    vi.mocked(checkbox).mockResolvedValue([]);

    await uninstallCommand({});

    const calls = vi.mocked(execFileSync).mock.calls as unknown as [
      string,
      string[],
      Record<string, unknown>?,
    ][];
    const npxSkillsCall = calls.find(
      ([, args]) => args.includes('skills') && args.includes('remove'),
    );
    expect(npxSkillsCall).toBeDefined();
    const [, args, opts] = npxSkillsCall!;
    // `--yes` 给 npx（跳过 "Ok to proceed?"），`-g` 对称安装侧 `skills add -g`，
    // `-y` 给 skills CLI（跳过删除确认）
    expect(args).toContain('--yes');
    expect(args).toContain('-g');
    expect(args).toContain('-y');
    expect(args).toContain('obra/superpowers');
    expect(opts?.timeout).toBe(300_000);
  });

  it('非交互终端 → 直接报错退出，不进入交互', async () => {
    Object.defineProperty(process.stdin, 'isTTY', { value: false, configurable: true });

    await uninstallCommand({});

    expect(vi.mocked(checkbox)).not.toHaveBeenCalled();
    expect(existsSync(homeDir)).toBe(true);
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
  });
});
