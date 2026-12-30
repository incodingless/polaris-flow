/**
 * CodeGraph 安装器：CLI 获取语义与「索引存在时是否重建」的单元测试。
 *
 * 三条获取通道全部换成桩（npm 通道按参数判定失败，git / 本地目录通道直接失败），
 * 唯一自变量是 `resolveCliExecutable`——它代表「机器上是否已有 CLI」。
 * 通道配置不再由安装器内部 resolve，由调用方必填传入（见 AcquireContext.channel）。
 *
 * 重点回归两件事：
 * - 升级失败时不能报 installed，否则 update 会把没装上的版本写进 install-state，
 *   下次比对判 up-to-date，升级永远不再重试；
 * - 无 `.codegraph` 索引的分支也必须透传 `upgradeCli`，不能只跑安装却声称升级过。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

import {
  installCodegraph,
  hasCodegraphProjectIndex,
  indexWorktreeCodegraph,
} from '../../src/core/integrations/codegraph.js';

const {
  execFileSyncMock,
  resolveCliExecutableMock,
  resolveCliInstallTargetMock,
  gitChannelMock,
  localChannelMock,
} = vi.hoisted(() => ({
  execFileSyncMock: vi.fn(),
  resolveCliExecutableMock: vi.fn(),
  resolveCliInstallTargetMock: vi.fn(),
  gitChannelMock: vi.fn(),
  localChannelMock: vi.fn(),
}));

/** 测试用的空通道配置：installCodegraph 必填第三参 */
const CHANNEL = { localPaths: {} } as const;

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return { ...actual, execFileSync: execFileSyncMock };
});

vi.mock('../../src/core/deps/npm.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/npm.js')>();
  return {
    ...actual,
    resolveCliExecutable: resolveCliExecutableMock,
    resolveCliInstallTarget: resolveCliInstallTargetMock,
  };
});

vi.mock('../../src/core/deps/cli-installer.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/cli-installer.js')>();
  return {
    ...actual,
    installCliFromGitRepo: gitChannelMock,
    installCliFromLocalDir: localChannelMock,
  };
});

/** 是否真的执行过一次「npm install -g …」 */
function npmGlobalInstallAttempted(): boolean {
  return execFileSyncMock.mock.calls.some(([, rawArgs]) => {
    const args = Array.isArray(rawArgs) ? (rawArgs as string[]) : [];
    return args.includes('install') && args.includes('-g');
  });
}

/** 建一个临时项目；`withIndex` 为真时预置一个非空的 `.codegraph/` 索引目录 */
async function makeProject(withIndex: boolean): Promise<string> {
  const projectPath = await fs.mkdtemp(path.join(os.tmpdir(), 'polaris-codegraph-'));
  if (withIndex) {
    await fs.mkdir(path.join(projectPath, '.codegraph'), { recursive: true });
    await fs.writeFile(path.join(projectPath, '.codegraph', 'index.json'), '{}', 'utf-8');
  }
  return projectPath;
}

describe('installCodegraph 的 CLI 获取语义', () => {
  let projectPath: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    projectPath = await makeProject(false);
    resolveCliInstallTargetMock.mockReturnValue({ kind: 'global' });
    gitChannelMock.mockResolvedValue(false);
    localChannelMock.mockReturnValue(false);
    execFileSyncMock.mockImplementation((_command: string, rawArgs?: unknown) => {
      const args = Array.isArray(rawArgs) ? (rawArgs as string[]) : [];
      // 只让 npm 全局安装失败，其余命令（codegraph install/init）视为成功
      if (args.includes('install') && args.includes('-g')) {
        throw new Error('模拟 npm 安装失败');
      }
      return '';
    });
  });

  afterEach(async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
  });

  it('无索引 + CLI 已装 + 未要求升级：不发起全局安装，只建索引', async () => {
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');

    await expect(installCodegraph(projectPath, 'project', CHANNEL, true, false)).resolves.toBe(
      'installed',
    );
    expect(npmGlobalInstallAttempted()).toBe(false);
  });

  it('无索引 + CLI 已装 + 要求升级 + 三通道全失败：报 failed 并确实尝试过升级', async () => {
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');

    await expect(installCodegraph(projectPath, 'project', CHANNEL, true, true)).resolves.toBe(
      'failed',
    );
    expect(npmGlobalInstallAttempted()).toBe(true);
  });

  it('有索引 + 要求升级 + 三通道全失败：报 failed，不重建成索引', async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
    projectPath = await makeProject(true);
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');

    await expect(installCodegraph(projectPath, 'project', CHANNEL, true, true)).resolves.toBe(
      'failed',
    );
    expect(npmGlobalInstallAttempted()).toBe(true);
  });

  it('有索引且未要求升级：跳过，不重装也不重建', async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
    projectPath = await makeProject(true);
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');

    await expect(installCodegraph(projectPath, 'project', CHANNEL, true, false)).resolves.toBe(
      'skipped',
    );
    expect(npmGlobalInstallAttempted()).toBe(false);
  });

  it('CLI 未装且三通道全失败：报 failed', async () => {
    resolveCliExecutableMock.mockReturnValue(null);

    await expect(installCodegraph(projectPath, 'project', CHANNEL, true, false)).resolves.toBe(
      'failed',
    );
  });
});

describe('hasCodegraphProjectIndex', () => {
  let projectPath: string;

  beforeEach(async () => {
    projectPath = await fs.mkdtemp(path.join(os.tmpdir(), 'polaris-codegraph-probe-'));
  });

  afterEach(async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
  });

  it('无 .codegraph 目录返回 false', () => {
    expect(hasCodegraphProjectIndex(projectPath)).toBe(false);
  });

  it('.codegraph 内有实际索引文件返回 true', async () => {
    await fs.mkdir(path.join(projectPath, '.codegraph'), { recursive: true });
    await fs.writeFile(path.join(projectPath, '.codegraph', 'codegraph.db'), '', 'utf-8');
    expect(hasCodegraphProjectIndex(projectPath)).toBe(true);
  });

  it('.codegraph 内只有 .gitignore 视为空索引返回 false', async () => {
    await fs.mkdir(path.join(projectPath, '.codegraph'), { recursive: true });
    await fs.writeFile(path.join(projectPath, '.codegraph', '.gitignore'), '*', 'utf-8');
    expect(hasCodegraphProjectIndex(projectPath)).toBe(false);
  });

  it('.codegraph 是普通文件（非目录）返回 false', async () => {
    await fs.writeFile(path.join(projectPath, '.codegraph'), '', 'utf-8');
    expect(hasCodegraphProjectIndex(projectPath)).toBe(false);
  });
});

describe('indexWorktreeCodegraph', () => {
  let mainRepo: string;
  let worktree: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    mainRepo = await makeProject(false);
    worktree = await fs.mkdtemp(path.join(os.tmpdir(), 'polaris-codegraph-wt-'));
  });

  afterEach(async () => {
    await fs.rm(mainRepo, { recursive: true, force: true });
    await fs.rm(worktree, { recursive: true, force: true });
  });

  it('主仓未启用 CodeGraph 索引：跳过，不发起任何 codegraph 调用', () => {
    expect(indexWorktreeCodegraph(worktree, mainRepo)).toEqual({ status: 'skipped' });
    expect(execFileSyncMock).not.toHaveBeenCalled();
  });

  it('主仓有索引 + CLI 已装：在 worktree 内跑 init --local-only -y', async () => {
    await makeProjectWithIndex(mainRepo);
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');
    execFileSyncMock.mockReturnValue('');

    expect(indexWorktreeCodegraph(worktree, mainRepo)).toEqual({ status: 'created' });
    expect(execFileSyncMock).toHaveBeenCalledWith(
      '/usr/local/bin/codegraph',
      ['init', '--local-only', '-y'],
      expect.objectContaining({ cwd: worktree, stdio: 'pipe' }),
    );
  });

  it('主仓有索引 + CLI 不可解析：跳过并给手动补建提示', async () => {
    await makeProjectWithIndex(mainRepo);
    resolveCliExecutableMock.mockReturnValue(null);

    const result = indexWorktreeCodegraph(worktree, mainRepo);
    expect(result.status).toBe('skipped');
    expect(result.detail).toContain('npm i -g');
    expect(execFileSyncMock).not.toHaveBeenCalled();
  });

  it('codegraph init 失败：报 failed 并透出原因', async () => {
    await makeProjectWithIndex(mainRepo);
    resolveCliExecutableMock.mockReturnValue('/usr/local/bin/codegraph');
    execFileSyncMock.mockImplementation(() => {
      throw Object.assign(new Error('Command failed'), { stderr: Buffer.from('boom') });
    });

    const result = indexWorktreeCodegraph(worktree, mainRepo);
    expect(result.status).toBe('failed');
    expect(result.detail).toContain('Command failed');
    expect(result.detail).toContain('boom');
  });
});

/** 在指定目录预置非空 `.codegraph/` 索引（判定「项目已启用 CodeGraph」） */
async function makeProjectWithIndex(projectPath: string): Promise<void> {
  await fs.mkdir(path.join(projectPath, '.codegraph'), { recursive: true });
  await fs.writeFile(path.join(projectPath, '.codegraph', 'codegraph.db'), '', 'utf-8');
}
