/**
 * `core/lifecycle/uninstall.ts` 的全局包探测规则（原 global-uninstall 域并入本文件）：
 * - bin 真实路径命中 `<prefix>/lib/node_modules/<pkg>/` → npm 通道 + 反推出的 prefix；
 * - 真实路径落在 pnpm 的 `/.pnpm/` 虚拟 store → pnpm 通道；
 * - 非 `lib/node_modules` 布局（bun 等）不强行反推；
 * - `npm link` 式软链入口（full realpath 落到源码仓库）→ 软链清理项，多 bin shim 合并；
 * - 候选 prefix（当前 npm prefix / `~/.polaris/cli`）与 pnpm 全局 root 下的包也要被找到；
 * - 同包同位置去重；Windows 跳过 bin 软链反推。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'path';

import {
  locateFromBinRealPath,
  locateGlobalPackageRemovals,
} from '../../src/core/lifecycle/uninstall.js';

const { execFileSyncMock } = vi.hoisted(() => ({ execFileSyncMock: vi.fn() }));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return { ...actual, execFileSync: execFileSyncMock };
});

const fsMocks = vi.hoisted(() => ({
  existsSyncMock: vi.fn<() => boolean>(() => false),
  realpathSyncMock: vi.fn<() => string>(() => ''),
  readlinkSyncMock: vi.fn<() => string>(() => {
    throw new Error('not a symlink');
  }),
  lstatSyncMock: vi.fn<() => { isSymbolicLink: () => boolean }>(() => {
    throw new Error('not found');
  }),
}));

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  const overrides = {
    existsSync: fsMocks.existsSyncMock,
    realpathSync: fsMocks.realpathSyncMock,
    readlinkSync: fsMocks.readlinkSyncMock,
    lstatSync: fsMocks.lstatSyncMock,
  };
  return {
    ...actual,
    default: { ...actual.default, ...overrides },
    ...overrides,
  };
});

const ORIGINAL_PLATFORM = process.platform;

function stubPlatform(value: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value, configurable: true });
}

/** execFileSync 按调用参数分派：`command -v` / `npm config get prefix` / `pnpm root -g` */
function stubProcessOutput(map: {
  /** bin 所在目录（PATH 解析到 `<dir>/<bin名>`）；null = 解析不到 */
  binDir?: string | null;
  npmPrefix?: string | null;
  pnpmRoot?: string | null;
}): void {
  execFileSyncMock.mockImplementation((_file: unknown, args: unknown[]) => {
    const argv = args as string[];
    if (argv.includes('command -v "$1"')) {
      const bin = argv[argv.length - 1];
      if (!map.binDir) {
        throw new Error('not found');
      }
      return `${map.binDir}/${bin}`;
    }
    if (argv.includes('prefix') && argv.includes('get')) {
      if (!map.npmPrefix) throw new Error('no npm');
      return `${map.npmPrefix}\n`;
    }
    if (argv.includes('root')) {
      if (!map.pnpmRoot) throw new Error('no pnpm');
      return `${map.pnpmRoot}\n`;
    }
    throw new Error(`unexpected invocation: ${argv.join(' ')}`);
  });
}

beforeEach(() => {
  execFileSyncMock.mockReset();
  fsMocks.existsSyncMock.mockReset().mockReturnValue(false);
  fsMocks.realpathSyncMock.mockReset().mockReturnValue('');
  fsMocks.readlinkSyncMock.mockReset().mockImplementation(() => {
    throw new Error('not a symlink');
  });
  fsMocks.lstatSyncMock.mockReset().mockImplementation(() => {
    throw new Error('not found');
  });
  stubPlatform('darwin');
});

afterEach(() => {
  stubPlatform(ORIGINAL_PLATFORM);
});

describe('locateFromBinRealPath', () => {
  it('标准 npm 布局：反推出 prefix', () => {
    expect(
      locateFromBinRealPath(
        '/opt/homebrew/lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
        '@polaris/polaris-flow',
      ),
    ).toEqual({ tool: 'npm', prefix: '/opt/homebrew' });
  });

  it('pnpm 虚拟 store：走 pnpm 通道，不给 prefix', () => {
    expect(
      locateFromBinRealPath(
        '/Users/u/Library/pnpm/global/5/.pnpm/@fission-ai+openspec@1.4.0/node_modules/@fission-ai/openspec/bin/openspec.js',
        '@fission-ai/openspec',
      ),
    ).toEqual({ tool: 'pnpm' });
  });

  it('非 lib/node_modules 布局（bun 全局）：不反推', () => {
    expect(
      locateFromBinRealPath(
        '/Users/u/.bun/install/global/node_modules/@polaris/polaris-flow/bin/polaris.js',
        '@polaris/polaris-flow',
      ),
    ).toBeNull();
  });

  it('同名前缀包不误匹配：polaris-flow-x 不会被当成 polaris-flow', () => {
    expect(
      locateFromBinRealPath(
        '/opt/homebrew/lib/node_modules/@polaris/polaris-flow-x/bin/polaris.js',
        '@polaris/polaris-flow',
      ),
    ).toBeNull();
  });

  it('node_modules 外的真实路径：返回 null', () => {
    expect(locateFromBinRealPath('/usr/local/bin/polaris', '@polaris/polaris-flow')).toBeNull();
  });
});

describe('locateGlobalPackageRemovals', () => {
  const PACKAGES = [
    { pkg: '@polaris/polaris-flow', bins: ['polaris', 'polaris-flow'] },
    { pkg: '@fission-ai/openspec', bins: ['openspec'] },
  ];

  it('bin 软链反推命中：生成带 --prefix 的 npm 卸载命令', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: '/current/npm' });
    fsMocks.realpathSyncMock.mockImplementation((p: unknown) => {
      const binPath = String(p);
      if (binPath.startsWith('/opt/homebrew/bin/polaris')) {
        return '/opt/homebrew/lib/node_modules/@polaris/polaris-flow/bin/polaris.js';
      }
      if (binPath === '/opt/homebrew/bin/openspec') {
        return '/opt/homebrew/lib/node_modules/@fission-ai/openspec/bin/openspec.js';
      }
      return binPath;
    });

    const plan = locateGlobalPackageRemovals(PACKAGES);

    expect(plan.uninstalls).toHaveLength(2);
    expect(plan.linkRemovals).toHaveLength(0);
    for (const result of plan.uninstalls) {
      expect(result.tool).toBe('npm');
      expect(result.prefix).toBe('/opt/homebrew');
      expect(result.args).toEqual(['uninstall', '-g', '--prefix', '/opt/homebrew', result.pkg]);
      expect(result.display).toContain('--prefix /opt/homebrew');
    }
  });

  it('同包多个 bin 指向同一 prefix：去重为一条命令', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: null });
    fsMocks.realpathSyncMock.mockReturnValue(
      '/opt/homebrew/lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
    );

    const plan = locateGlobalPackageRemovals([
      { pkg: '@polaris/polaris-flow', bins: ['polaris', 'polaris-flow'] },
    ]);

    expect(plan.uninstalls).toHaveLength(1);
  });

  it('当前 npm prefix 下存在包模块目录：候选 prefix 命中', () => {
    stubProcessOutput({ binDir: null, npmPrefix: '/current/npm' });
    fsMocks.existsSyncMock.mockImplementation(
      (p: unknown) => String(p) === '/current/npm/lib/node_modules/@polaris/polaris-flow',
    );

    const plan = locateGlobalPackageRemovals([{ pkg: '@polaris/polaris-flow', bins: ['polaris'] }]);

    expect(plan.uninstalls).toHaveLength(1);
    expect(plan.uninstalls[0]).toMatchObject({ tool: 'npm', prefix: '/current/npm' });
  });

  it('pnpm 全局 root 下存在包：走 pnpm 通道', () => {
    stubProcessOutput({ binDir: null, npmPrefix: '/current/npm', pnpmRoot: '/pnpm/root' });
    fsMocks.existsSyncMock.mockImplementation(
      (p: unknown) => String(p) === '/pnpm/root/@fission-ai/openspec',
    );

    const plan = locateGlobalPackageRemovals([{ pkg: '@fission-ai/openspec', bins: ['openspec'] }]);

    expect(plan.uninstalls).toHaveLength(1);
    expect(plan.uninstalls[0]).toMatchObject({
      tool: 'pnpm',
      command: 'pnpm',
      args: ['remove', '-g', '@fission-ai/openspec'],
    });
  });

  it('npm link 式开发安装：full realpath 落在源码仓库，产出软链清理项而非 npm 命令', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: '/current/npm' });
    // bin 是软链：full realpath 解到源码仓库（无 node_modules 标记）
    fsMocks.realpathSyncMock.mockReturnValue('/Users/u/repo/polaris-flow/bin/polaris.js');
    // 第一跳软链目标：指向全局模块目录下的 bin
    fsMocks.readlinkSyncMock.mockReturnValue(
      '../lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
    );
    // 全局模块目录本身是软链
    fsMocks.lstatSyncMock.mockReturnValue({ isSymbolicLink: () => true });

    const plan = locateGlobalPackageRemovals([{ pkg: '@polaris/polaris-flow', bins: ['polaris'] }]);

    expect(plan.uninstalls).toHaveLength(0);
    expect(plan.linkRemovals).toHaveLength(1);
    expect(plan.linkRemovals[0].moduleLink).toBe(
      '/opt/homebrew/lib/node_modules/@polaris/polaris-flow',
    );
    expect(plan.linkRemovals[0].binShims).toEqual(['/opt/homebrew/bin/polaris']);
  });

  it('同一软链入口的多个 bin shim：合并进同一条清理项', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: null });
    fsMocks.realpathSyncMock.mockReturnValue('/Users/u/repo/polaris-flow/bin/polaris.js');
    fsMocks.readlinkSyncMock.mockReturnValue(
      '../lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
    );
    fsMocks.lstatSyncMock.mockReturnValue({ isSymbolicLink: () => true });

    const plan = locateGlobalPackageRemovals([
      { pkg: '@polaris/polaris-flow', bins: ['polaris', 'polaris-flow'] },
    ]);

    expect(plan.linkRemovals).toHaveLength(1);
    expect(plan.linkRemovals[0].binShims).toEqual([
      '/opt/homebrew/bin/polaris',
      '/opt/homebrew/bin/polaris-flow',
    ]);
  });

  it('第一跳指向真实目录（非软链）：按目录键生成 npm 卸载命令', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: null });
    fsMocks.realpathSyncMock.mockReturnValue('/Users/u/repo/polaris-flow/bin/polaris.js');
    fsMocks.readlinkSyncMock.mockReturnValue(
      '../lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
    );
    fsMocks.lstatSyncMock.mockReturnValue({ isSymbolicLink: () => false });

    const plan = locateGlobalPackageRemovals([{ pkg: 'polaris-flow', bins: ['polaris'] }]);

    expect(plan.linkRemovals).toHaveLength(0);
    expect(plan.uninstalls).toHaveLength(1);
    expect(plan.uninstalls[0]).toMatchObject({
      tool: 'npm',
      prefix: '/opt/homebrew',
      pkg: '@polaris/polaris-flow',
    });
  });

  it('bin 与候选 prefix 指向同一位置：不重复生成', () => {
    stubProcessOutput({ binDir: '/opt/homebrew/bin', npmPrefix: '/opt/homebrew' });
    fsMocks.realpathSyncMock.mockReturnValue(
      '/opt/homebrew/lib/node_modules/@polaris/polaris-flow/bin/polaris.js',
    );
    fsMocks.existsSyncMock.mockImplementation(
      (p: unknown) => String(p) === '/opt/homebrew/lib/node_modules/@polaris/polaris-flow',
    );

    const plan = locateGlobalPackageRemovals([{ pkg: '@polaris/polaris-flow', bins: ['polaris'] }]);

    expect(plan.uninstalls).toHaveLength(1);
    expect(plan.linkRemovals).toHaveLength(0);
  });

  it('全部探测落空：返回空计划（调用方回落旧行为）', () => {
    stubProcessOutput({ binDir: null, npmPrefix: '/current/npm', pnpmRoot: '/pnpm/root' });

    const plan = locateGlobalPackageRemovals(PACKAGES);
    expect(plan.uninstalls).toEqual([]);
    expect(plan.linkRemovals).toEqual([]);
  });

  it('Windows：跳过 bin 软链反推，候选 prefix 按 node_modules 直挂布局判定', () => {
    stubPlatform('win32');
    stubProcessOutput({ npmPrefix: 'C:\\npm' });
    // 测试进程本身跑在 darwin 上，path.join 仍是 posix 分隔符；期望值同样用 path.join 构造
    const expectedModuleDir = path.join('C:\\npm', 'node_modules', '@polaris/polaris-flow');
    fsMocks.existsSyncMock.mockImplementation((p: unknown) => String(p) === expectedModuleDir);

    const plan = locateGlobalPackageRemovals([{ pkg: '@polaris/polaris-flow', bins: ['polaris'] }]);

    expect(plan.uninstalls).toHaveLength(1);
    expect(plan.uninstalls[0]).toMatchObject({ tool: 'npm', prefix: 'C:\\npm' });
    const invokedArgs = execFileSyncMock.mock.calls.map((call) => JSON.stringify(call[1]));
    expect(invokedArgs.every((arg) => !arg.includes('command -v'))).toBe(true);
  });
});
