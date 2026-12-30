/**
 * init / resolveAction 单元测试。末组用例回归「三 flag 接通贯穿」：
 * --github-mirror / --npm-registry / --local-path 构造 overrides 后只 resolve 一次，
 * 同一份 channel 实例贯穿到所有 acquireDependency 调用。
 */
import { execFileSync } from 'child_process';
import { mkdir, mkdtemp, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { resolveAction } from '../../src/commands/prompts.js';
import { initGitIfMissing, runInit } from '../../src/commands/init.js';
import { classifyInitSummary } from '../../src/core/lifecycle/install/init-summary.js';
import { evaluateRootGuard } from '../../src/core/lifecycle/install/root-guard.js';
import type { InitPromptOptions } from '../../src/commands/prompts.js';
import type { InitPlatformResult } from '../../src/commands/init.js';
import { getGlobalPolarisConfigPath } from '../../src/core/config/polaris-paths.js';

const { acquireDependencyMock, resolveDependencyVersionMock, resolveChannelMock } = vi.hoisted(
  () => ({
    acquireDependencyMock: vi.fn(),
    resolveDependencyVersionMock: vi.fn(),
    resolveChannelMock: vi.fn(),
  }),
);

/** init 依赖获取的 mock：拿到「同一份 channel 实例」的锚点 */
const CHANNEL = {
  githubMirror: 'https://mirror.example.test/',
  npmRegistry: 'https://registry.example.test/',
  localPaths: { openspec: '/local/openspec' },
};

vi.mock('../../src/core/deps/install-dependency.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/install-dependency.js')>();
  return {
    ...actual,
    acquireDependency: acquireDependencyMock,
    resolveDependencyVersion: resolveDependencyVersionMock,
  };
});

vi.mock('../../src/core/deps/channels.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/deps/channels.js')>();
  return {
    ...actual,
    resolveInstallChannelConfig: resolveChannelMock,
    // generatePolarisGlobalConfig 保留既有 install 段时读取；mock 避免触碰真实 ~/.polaris
    readInstallSectionFromFile: vi.fn().mockResolvedValue({ localPaths: {} }),
  };
});

vi.mock('../../src/core/lifecycle/install/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/lifecycle/install/index.js')>();
  return {
    ...actual,
    initializePolarisCommonLayout: vi
      .fn()
      .mockResolvedValue({ worktree: { status: 'created', path: '/tmp/.worktree' } }),
    initPolarisConfig: vi.fn().mockResolvedValue(undefined),
    installPolarisForPlatform: vi.fn().mockResolvedValue({
      skills: { copied: 1, skipped: 0 },
      commands: { copied: 0, skipped: 0 },
      agents: { copied: 0, skipped: 0 },
      rules: { copied: 0, skipped: 0 },
      hooks: { installed: true },
      installedFiles: { skills: [], commands: [], agents: [], rules: [], hooks: [] },
      gitignore: null,
    }),
    writeInstallState: vi.fn().mockResolvedValue(undefined),
    resolveHooksConfigPath: vi.fn().mockReturnValue('/tmp/hooks.json'),
  };
});

vi.mock('../../src/core/platform/mcp/trae-mcp.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/platform/mcp/trae-mcp.js')>();
  return { ...actual, installSharedMcpForTrae: vi.fn().mockResolvedValue(null) };
});

vi.mock('../../src/core/config/managed-projects.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/core/config/managed-projects.js')>();
  return { ...actual, registerProject: vi.fn().mockReturnValue({ status: 'registered' }) };
});

vi.mock('../../src/core/config/polaris-paths.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/config/polaris-paths.js')>();
  return {
    ...actual,
    // 全局配置写到测试临时目录，不碰真实 ~/.polaris/polaris.yaml
    getGlobalPolarisConfigPath: vi.fn().mockReturnValue('/tmp/polaris-init-test/polaris.yaml'),
  };
});

const tempDirs: string[] = [];

beforeAll(async () => {
  // 代建路径会经 t() 取提示文案，须先加载 i18n
  await loadI18n();
});

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** 建临时目录并登记清理；gitRepo=true 时初始化为 git 仓库 */
async function makeTargetDir(gitRepo: boolean): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-init-gitif-'));
  tempDirs.push(dir);
  if (gitRepo) {
    execFileSync('git', ['init', '-q'], { cwd: dir });
  }
  return dir;
}

/** 空日志收集器 */
function makeLog(): { lines: string[]; log: (message: string) => void } {
  const lines: string[] = [];
  return { lines, log: (message: string) => lines.push(message) };
}

describe('initGitIfMissing', () => {
  it('git 仓库目录（任意范围）→ existing，零输出、不代建仓', async () => {
    const dir = await makeTargetDir(true);
    const { lines, log } = makeLog();

    const globalState = await initGitIfMissing(dir, { yes: true }, 'zh', log);
    expect(globalState.status).toBe('existing');
    const projectState = await initGitIfMissing(dir, { yes: true }, 'zh', log);
    expect(projectState.status).toBe('existing');
    expect(lines).toEqual([]);
  });

  it('非 git 目录（global 范围）+ --yes → 一律代建仓库（主干 main，裁定 2026-12-22）', async () => {
    const dir = await makeTargetDir(false);
    const { log } = makeLog();

    const state = await initGitIfMissing(dir, { yes: true }, 'zh', log);

    expect(state.status).toBe('initialized');
    expect(state.mainBranch).toBe('main');
    execFileSync('git', ['status', '--porcelain'], { cwd: dir }); // .git 存在即不抛错
  });

  it('非 git 目录（project 范围）+ --yes → 代建仓库（主干 main）', async () => {
    const dir = await makeTargetDir(false);
    const { log } = makeLog();

    const state = await initGitIfMissing(dir, { yes: true }, 'zh', log);

    expect(state.status).toBe('initialized');
    expect(state.mainBranch).toBe('main');
    execFileSync('git', ['status', '--porcelain'], { cwd: dir });
  });
});

describe('evaluateRootGuard', () => {
  it('普通用户（uid ≠ 0）一律放行', () => {
    expect(evaluateRootGuard(501, undefined)).toBe('allow');
    expect(evaluateRootGuard(1000, '0')).toBe('allow');
  });

  it('Windows 无 getuid（undefined）放行', () => {
    expect(evaluateRootGuard(undefined, undefined)).toBe('allow');
  });

  it('root（uid = 0）默认拦截：项目文件会归属 root', () => {
    expect(evaluateRootGuard(0, undefined)).toBe('block');
    expect(evaluateRootGuard(0, '0')).toBe('block');
    expect(evaluateRootGuard(0, 'true')).toBe('block');
  });

  it('POLARIS_ALLOW_ROOT=1 是容器 / CI 的逃生舱', () => {
    expect(evaluateRootGuard(0, '1')).toBe('allow');
  });
});

describe('resolveAction', () => {
  it('不存在时一律 install', () => {
    expect(resolveAction(false, {}, 'polaris')).toBe('install');
    expect(resolveAction(false, { overwrite: true, skipExisting: true }, 'openspec')).toBe(
      'install',
    );
  });

  it('情况1：仅 overwrite → 已存在则 overwrite', () => {
    expect(resolveAction(true, { overwrite: true }, 'polaris')).toBe('overwrite');
    expect(resolveAction(true, { overwrite: true }, 'openspec')).toBe('overwrite');
    expect(resolveAction(true, { overwrite: true }, 'superpowers')).toBe('overwrite');
    expect(resolveAction(true, { overwrite: true }, 'codegraph')).toBe('overwrite');
  });

  it('情况2：仅 skip-existing → 已存在则 skip', () => {
    expect(resolveAction(true, { skipExisting: true }, 'polaris')).toBe('skip');
    expect(resolveAction(true, { skipExisting: true }, 'openspec')).toBe('skip');
    expect(resolveAction(true, { yes: true }, 'codegraph')).toBe('skip');
  });

  it('情况3：overwrite + skip-existing → Polaris overwrite，其余 skip', () => {
    const both: InitPromptOptions = { overwrite: true, skipExisting: true };
    expect(resolveAction(true, both, 'polaris')).toBe('overwrite');
    expect(resolveAction(true, both, 'openspec')).toBe('skip');
    expect(resolveAction(true, both, 'superpowers')).toBe('skip');
    expect(resolveAction(true, both, 'codegraph')).toBe('skip');
  });
});

describe('init', () => {
  it('exports runInit', () => {
    expect(typeof runInit).toBe('function');
  });
});

describe('init 三 flag 接通贯穿', () => {
  beforeEach(() => {
    acquireDependencyMock.mockResolvedValue({ status: 'installed' });
    resolveDependencyVersionMock.mockResolvedValue('1.0.0');
    resolveChannelMock.mockResolvedValue(CHANNEL);
  });

  it('三 flag 构造 overrides 后只 resolve 一次，同一份 channel 实例贯穿全部 acquireDependency', async () => {
    const dir = await makeTargetDir(false);
    // generatePolarisGlobalConfig 的落点（polaris-paths mock 指到这里），父目录须先存在
    const globalConfigPath = path.join(dir, 'global-config', 'polaris.yaml');
    await mkdir(path.dirname(globalConfigPath), { recursive: true });
    vi.mocked(getGlobalPolarisConfigPath).mockReturnValue(globalConfigPath);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      const options: InitPromptOptions = {
        yes: true,
        platforms: ['claude'],
        json: true,
        githubMirror: CHANNEL.githubMirror,
        npmRegistry: CHANNEL.npmRegistry,
        localPaths: CHANNEL.localPaths,
      };
      const result = await runInit(dir, options);

      // Polaris 与依赖都装成，说明整条链路在 mock 隔离下走通
      expect(result.platforms).toEqual(['claude']);
      expect(result.results[0]?.polaris).toBe('installed');

      // overrides 只 resolve 一次，且三 flag 原样进入 resolver
      expect(resolveChannelMock).toHaveBeenCalledTimes(1);
      expect(resolveChannelMock).toHaveBeenCalledWith({
        githubMirror: CHANNEL.githubMirror,
        npmRegistry: CHANNEL.npmRegistry,
        localPaths: CHANNEL.localPaths,
      });

      // 每个依赖的获取入口拿到的都是同一份 channel 实例（贯穿，不是各取各的）
      expect(acquireDependencyMock.mock.calls.length).toBeGreaterThanOrEqual(5);
      for (const [, ctx] of acquireDependencyMock.mock.calls) {
        expect(ctx.channel).toBe(CHANNEL);
      }
    } finally {
      logSpy.mockRestore();
    }
  });
});

describe('classifyInitSummary', () => {
  const base: InitPlatformResult = {
    baseDir: '/tmp',
    platformId: 'trae-cn',
    platformName: 'Trae-CN',
    dependencies: {
      openspec: 'installed',
      superpowers: 'failed',
      codegraph: 'skipped',
      archify: 'skipped',
      'diagram-design': 'skipped',
    },
    polaris: 'installed',
    skills: { copied: 1, skipped: 0 },
    commands: { copied: 0, skipped: 0 },
    agents: { copied: 0, skipped: 0 },
    rules: { copied: 0, skipped: 0 },
    hooks: { installed: false },
  };

  it('Polaris 成功但 Superpowers 失败时不算 Polaris 失败', () => {
    const summary = classifyInitSummary([base]);
    expect(summary.installed.map((r) => r.platformName)).toEqual(['Trae-CN']);
    expect(summary.polarisFailed).toEqual([]);
    // superpowers 在登记表里是 required，失败即计入 requiredFailed
    expect(summary.requiredFailed.map((dep) => dep.id)).toEqual(['superpowers']);
  });

  it('recommended / optional 失败按重要度分组，不计入 requiredFailed', () => {
    const result: InitPlatformResult = {
      ...base,
      dependencies: {
        ...base.dependencies,
        superpowers: 'installed',
        codegraph: 'failed',
        archify: 'failed',
      },
    };
    const summary = classifyInitSummary([result]);
    expect(summary.requiredFailed).toEqual([]);
    expect(summary.recommendedFailed.map((dep) => dep.id)).toEqual(['codegraph']);
    expect(summary.optionalFailed.map((dep) => dep.id)).toEqual(['archify']);
  });
});
