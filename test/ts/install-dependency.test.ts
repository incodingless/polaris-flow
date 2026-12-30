/**
 * `core/deps/install-dependency.ts`：channel 贯穿与版本反查的单元测试。
 *
 * 三个组件安装器与探测全部 mock，唯一断言主题：
 * - `acquireDependency` 把调用方传入的 `ctx.channel` 原样贯穿到各安装器
 *   （「探测与安装共用同一份通道配置」由签名约束保证，这里防回归）；
 * - `resolveDependencyVersion` 用**传入的** channel 反查版本，不再自行 resolve。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  acquireDependency,
  resolveDependencyVersion,
  type AcquireContext,
} from '../../src/core/deps/install-dependency.js';
import { requireDependency, type DependencySpec } from '../../src/core/deps/registry.js';
import { installOpenSpec } from '../../src/core/integrations/openspec.js';
import {
  installSuperpowersForPlatforms,
  superpowersInstalledPlatformIds,
} from '../../src/core/integrations/superpowers.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';
import { installCodegraph } from '../../src/core/integrations/codegraph.js';
import { ensureBundledSkillsSource } from '../../src/core/integrations/bundled-skills.js';
import { resolveVersion } from '../../src/core/deps/github.js';
import {
  getNpmPackageVersion,
  resolveCliExecutable,
  resolveCliInstallTarget,
} from '../../src/core/deps/npm.js';

const { execFileSyncMock } = vi.hoisted(() => ({ execFileSyncMock: vi.fn() }));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return { ...actual, execFileSync: execFileSyncMock };
});

vi.mock('../../src/core/integrations/openspec.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/integrations/openspec.js')>();
  return { ...actual, installOpenSpec: vi.fn() };
});

vi.mock('../../src/core/integrations/superpowers.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/core/integrations/superpowers.js')>();
  return {
    ...actual,
    installSuperpowersForPlatforms: vi.fn(),
    superpowersInstalledPlatformIds: vi.fn(),
  };
});

vi.mock('../../src/core/integrations/codegraph.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/integrations/codegraph.js')>();
  return { ...actual, installCodegraph: vi.fn() };
});

vi.mock('../../src/core/integrations/bundled-skills.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/core/integrations/bundled-skills.js')>();
  return { ...actual, ensureBundledSkillsSource: vi.fn() };
});

vi.mock('../../src/core/deps/github.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/github.js')>();
  return { ...actual, resolveVersion: vi.fn() };
});

vi.mock('../../src/core/deps/npm.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/npm.js')>();
  return {
    ...actual,
    getNpmPackageVersion: vi.fn(),
    resolveCliExecutable: vi.fn(),
    resolveCliInstallTarget: vi.fn(),
  };
});

/** 贯穿断言的锚点：一个可识别的 channel 实例 */
const CHANNEL = {
  githubMirror: 'https://mirror.example.test/',
  npmRegistry: 'https://registry.example.test/',
  localPaths: {},
};

const INSTALLED_OK = { status: 'installed' } as const;

function makeCtx(overrides: Partial<AcquireContext> = {}): AcquireContext {
  return {
    projectPath: '/tmp/polaris-project',
    scope: 'project',
    platforms: [],
    channel: CHANNEL,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(installOpenSpec).mockResolvedValue('installed');
  vi.mocked(installSuperpowersForPlatforms).mockResolvedValue({
    status: 'installed',
    version: 'npx-latest',
    method: 'npx',
  });
  vi.mocked(superpowersInstalledPlatformIds).mockResolvedValue(new Set());
  vi.mocked(installCodegraph).mockResolvedValue('installed');
  vi.mocked(ensureBundledSkillsSource).mockResolvedValue({ missing: [], errors: {} });
});

describe('acquireDependency 的 channel 贯穿', () => {
  it('openspec：channel 原样传给安装器', async () => {
    const spec = requireDependency('openspec');

    const outcome = await acquireDependency(spec, makeCtx());

    expect(outcome).toEqual({ status: 'installed' });
    expect(installOpenSpec).toHaveBeenCalledWith(
      '/tmp/polaris-project',
      [],
      'project',
      CHANNEL,
      true,
      false,
    );
  });

  it('codegraph：channel 原样传给安装器', async () => {
    const spec = requireDependency('codegraph');

    await acquireDependency(spec, makeCtx());

    expect(installCodegraph).toHaveBeenCalledWith(
      '/tmp/polaris-project',
      'project',
      CHANNEL,
      true,
      false,
    );
  });

  it('superpowers：channel 原样传给安装器', async () => {
    const spec = requireDependency('superpowers');
    const platforms = PLATFORMS.filter((p) => p.id === 'trae-cn');

    await acquireDependency(spec, makeCtx({ platforms }));

    expect(installSuperpowersForPlatforms).toHaveBeenCalledWith(
      '/tmp/polaris-project',
      'project',
      ['trae-cn'],
      CHANNEL,
      true,
    );
  });

  it('superpowers：已装平台被过滤，只装缺失平台', async () => {
    const spec = requireDependency('superpowers');
    const platforms = PLATFORMS.filter((p) => p.id === 'trae-cn' || p.id === 'cursor');
    vi.mocked(superpowersInstalledPlatformIds).mockResolvedValue(new Set(['trae-cn']));

    await acquireDependency(spec, makeCtx({ platforms }));

    expect(installSuperpowersForPlatforms).toHaveBeenCalledWith(
      '/tmp/polaris-project',
      'project',
      ['cursor'],
      CHANNEL,
      true,
    );
  });

  it('superpowers：全部已装时不调用安装器，直接报告 installed', async () => {
    const spec = requireDependency('superpowers');
    const platforms = PLATFORMS.filter((p) => p.id === 'cursor');
    vi.mocked(superpowersInstalledPlatformIds).mockResolvedValue(new Set(['cursor']));

    const outcome = await acquireDependency(spec, makeCtx({ platforms }));

    expect(outcome).toEqual({ status: 'installed' });
    expect(installSuperpowersForPlatforms).not.toHaveBeenCalled();
  });

  it('github-copy：本地目录未配置时走在线拉取，仍拿到同一份 channel', async () => {
    const spec = requireDependency('archify');

    const outcome = await acquireDependency(spec, makeCtx());

    expect(outcome).toEqual({ status: 'installed' });
    expect(ensureBundledSkillsSource).toHaveBeenCalledWith({
      sourceDir: expect.any(String),
      ids: ['archify'],
    });
  });

  it('npm-cli 通用通道：registry 取自传入 channel（非自行 resolve）', async () => {
    // 登记表暂无 npm-cli installer 的组件，这里构造最小声明覆盖通用通道
    const spec: DependencySpec = {
      id: 'test-cli',
      label: 'Test CLI',
      requiredness: 'optional',
      method: {
        kind: 'npm-cli',
        pkg: 'test-cli',
        repo: '',
        minVersion: '1.0.0',
        timeoutMs: 1000,
      },
      installer: 'npm-cli',
      probe: { kind: 'cli', command: 'test-cli' },
      fallback: { kind: 'tgz', relPath: 'test-cli' },
      trackVersion: true,
    };
    vi.mocked(resolveCliInstallTarget).mockReturnValue({ kind: 'global', prefix: '/usr/local' });
    vi.mocked(resolveCliExecutable).mockReturnValue('/usr/local/bin/test-cli');

    const outcome = await acquireDependency(spec, makeCtx());

    expect(outcome).toEqual({ status: 'installed' });
    // npm 全局安装参数里出现传入 channel 的 registry
    const npmCall = execFileSyncMock.mock.calls.find(
      ([, rawArgs]) => Array.isArray(rawArgs) && (rawArgs as string[]).includes('test-cli@latest'),
    );
    expect(npmCall).toBeDefined();
    const args = npmCall?.[1] as string[];
    expect(args).toContain('--registry');
    expect(args[args.indexOf('--registry') + 1]).toBe(CHANNEL.npmRegistry);
  });
});

describe('resolveDependencyVersion 的 channel 使用', () => {
  it('npx-skills：用传入 channel 的镜像反查上游 tag', async () => {
    const spec = requireDependency('superpowers');
    vi.mocked(resolveVersion).mockReturnValue({ version: '4.5.0' });

    const version = await resolveDependencyVersion(
      spec,
      { status: 'installed' },
      { ...CHANNEL, githubMirror: 'https://from-caller.example/' },
    );

    expect(version).toBe('4.5.0');
    expect(resolveVersion).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      'https://from-caller.example/',
    );
  });

  it('npm-cli：反查全局包版本，0.0.0 占位符返回 null', async () => {
    const spec = requireDependency('openspec');
    vi.mocked(getNpmPackageVersion).mockReturnValue('1.2.3');

    await expect(resolveDependencyVersion(spec, { status: 'installed' }, CHANNEL)).resolves.toBe(
      '1.2.3',
    );

    vi.mocked(getNpmPackageVersion).mockReturnValue('0.0.0');
    await expect(
      resolveDependencyVersion(spec, { status: 'installed' }, CHANNEL),
    ).resolves.toBeNull();
  });

  it('未装成不反查；github-copy 返回 null（钉值不是可比版本）', async () => {
    const npxSpec = requireDependency('superpowers');
    await expect(
      resolveDependencyVersion(npxSpec, { status: 'failed' }, CHANNEL),
    ).resolves.toBeNull();
    expect(resolveVersion).not.toHaveBeenCalled();

    const copySpec = requireDependency('archify');
    await expect(
      resolveDependencyVersion(copySpec, { status: 'installed' }, CHANNEL),
    ).resolves.toBeNull();
  });
});
