/**
 * `runUpdate` 端到端：范围隔离、lang/scope 从 config 回读、指纹门控与 --prune。
 *
 * 成本说明：安装类用例会真实拷贝 400+ 资产文件，本机实测**每次 28~34s**
 * （仓库记录的 11~15s 是更快的机器），所以：
 * - 安装类用例显式放宽到 `INSTALL_TIMEOUT=120s`
 * - 指纹门控与 `--force` 用例改为**预置 lock 指纹**，免掉真实安装
 */
import path from 'path';
import os from 'os';
import { mkdir, mkdtemp, writeFile } from 'fs/promises';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { runUpdate } from '../../src/commands/update.js';
import { loadI18n } from '../../src/commands/i18n/index.js';
import { readAssets } from '../../src/core/assets/manifest.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';
import {
  readInstallState,
  saveInstallState,
} from '../../src/core/lifecycle/install/install-state.js';
import { computeAssetFingerprints } from '../../src/core/lifecycle/update/fingerprint.js';
import { fileExists } from '../../src/utils/file-system.js';

// 默认范围含程序本体（联网自更新）；本文件只测资产层，mock 掉程序层避免网络依赖与全局安装副作用
const { updatePolarisProgramMock, printVersionInfoMock } = vi.hoisted(() => ({
  updatePolarisProgramMock: vi.fn(),
  printVersionInfoMock: vi.fn(),
}));

vi.mock('../../src/core/lifecycle/update/self-update.js', () => ({
  updatePolarisProgram: updatePolarisProgramMock,
  buildGlobalInstallInvocation: () => ({ command: 'npm', args: ['install', '-g', 'test'] }),
}));

// 人类可读模式的版本横幅（printVersionInfo → checkForUpdate）会真实 `npm view`（execFileSync
// 内部 15s 超时，同步阻塞事件循环）——与被测行为无关的独立网络调用，离线环境会把用例拖到超时。
// 保留模块其余导出（getCurrentVersion / PACKAGE_NAME 被 update.ts 使用），只 mock 掉联网横幅。
vi.mock('../../src/core/lifecycle/version.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/lifecycle/version.js')>();
  return { ...actual, printVersionInfo: printVersionInfoMock };
});

/** 单次真实安装实测 28~34s */
const INSTALL_TIMEOUT = 120_000;
/** 不落盘、仅读资产与指纹的用例（本机读 180+ 资产文件实测 14~22s） */
const FAST_TIMEOUT = 60_000;

const CLAUDE = PLATFORMS.find((platform) => platform.id === 'claude')!;

const SKILL_PATH = path.join('coding', 'build', 'SKILL.md');
const COMMAND_PATH = path.join('coding', 'normal.md');

/** framework 范围覆盖的全部资产类别（细分类已不可单独指定） */
const ALL_ASSETS = ['skills', 'commands', 'agents', 'rules', 'hooks'];

/** 造一个「已装 Polaris 的 claude 项目」：探测目录 + polaris 插件根 + config.yaml */
async function makeInstalledProject(): Promise<string> {
  const projectPath = await mkdtemp(path.join(os.tmpdir(), 'polaris-update-'));
  await mkdir(path.join(projectPath, '.claude', 'skills', 'polaris'), { recursive: true });
  await mkdir(path.join(projectPath, '.polaris'), { recursive: true });
  await writeFile(
    path.join(projectPath, '.polaris', 'config.yaml'),
    ['language: zh', 'scope: project', ''].join('\n'),
    'utf-8',
  );
  return projectPath;
}

async function plant(filePath: string): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, 'stale', 'utf-8');
  return filePath;
}

/**
 * 预置「与当前资产一致」的 lock 指纹：用于「指纹未变 → 整体跳过」与「--force 绕过」两个用例，
 * 无需先跑一次真实安装。测试项目 config 无 model，故指纹按 config=null 计算与运行时等价。
 */
async function seedLockWithCurrentFingerprints(projectPath: string): Promise<void> {
  const assets = await readAssets('zh');
  const fresh = await computeAssetFingerprints(assets, CLAUDE, null, 'project');
  await saveInstallState(projectPath, {
    version: 1,
    platforms: ['claude'],
    sources: [],
    assets: { claude: { ...fresh } },
  });
}

beforeAll(async () => {
  await loadI18n();
  // 程序层默认 mock 为 skipped（npx 临时拉起），个别用例可 mockResolvedValueOnce 覆盖
  updatePolarisProgramMock.mockImplementation(async () => ({
    status: 'skipped',
    currentVersion: '0.0.0-test',
    latestVersion: null,
    reason: 'transient-runner',
  }));
  // 版本横幅免网络实现：只输出「Polaris Flow vX」行，registry 探测按未执行处理（checked=false）
  printVersionInfoMock.mockImplementation(async (log: (message: string) => void) => {
    log('  Polaris Flow v0.0.0-test');
    return { currentVersion: '0.0.0-test', latestVersion: null, hasUpdate: false, checked: false };
  });
});

/**
 * 金丝雀：`vi.mock` 指着不存在 / 漂移的路径时会**静默失效**——self-update 挪到
 * `lifecycle/update/` 时发生过（8 个用例穿透真实网络全炸，失败点远离第一现场）。
 * 本用例断言 mock 真正接管了联网模块导出，漂移当场红在装配层，不再伪装成下游断言失败。
 */
describe('vi.mock 金丝雀（防路径漂移静默失效）', () => {
  it('联网模块（self-update / version 横幅）已被 mock 接管', async () => {
    const selfUpdate = await import('../../src/core/lifecycle/update/self-update.js');
    const version = await import('../../src/core/lifecycle/version.js');
    expect(selfUpdate.updatePolarisProgram).toBe(updatePolarisProgramMock);
    expect(version.printVersionInfo).toBe(printVersionInfoMock);
  });
});

describe('runUpdate', () => {
  it(
    '资产层更新：语言与 scope 从 config.yaml 回读，程序与依赖层不执行',
    async () => {
      const projectPath = await makeInstalledProject();

      // 依赖层需联网探测，不纳入本用例；程序层已被 mock 为 skipped
      const result = await runUpdate(projectPath, {
        only: ['framework'],
        json: true,
      });

      // config.yaml 里是 zh；未传 --lang 时必须回读，不能退回默认值
      expect(result.language).toBe('zh');
      expect(result.scope).toBe('project');
      expect(result.program?.status).toBe('skipped');
      expect(result.deps).toEqual([]);
      expect(result.assetsSkipped).toBe(false);

      const claude = result.assets.find((entry) => entry.platform === 'claude');
      expect(claude?.updated).toEqual(ALL_ASSETS);
      expect(claude?.copied.skills).toBeGreaterThan(0);

      expect(
        await fileExists(path.join(projectPath, '.claude', 'skills', 'polaris', SKILL_PATH)),
      ).toBe(true);
      // 资产五类随 framework 范围一起更新，不再支持按类别挑选
      expect(
        await fileExists(path.join(projectPath, '.claude', 'commands', 'psfl', COMMAND_PATH)),
      ).toBe(true);

      const state = await readInstallState(projectPath);
      expect(state?.platforms).toEqual(['claude']);
      expect(state?.assets?.claude?.skills).toMatch(/^[0-9a-f]{16}$/);
      expect(result.statePath).toBeTruthy();
    },
    INSTALL_TIMEOUT,
  );

  it(
    '资产指纹未变时整体跳过，且不产生任何落盘（「更新技能」不再假成功的回归防线）',
    async () => {
      const projectPath = await makeInstalledProject();
      await seedLockWithCurrentFingerprints(projectPath);

      const result = await runUpdate(projectPath, { only: ['framework'], json: true });

      expect(result.assets[0].updated).toEqual([]);
      expect(result.assets[0].unchanged).toEqual(ALL_ASSETS);
      expect(result.assets[0].copied.skills).toBeUndefined();
      // 跳过意味着没有调用安装器
      expect(
        await fileExists(path.join(projectPath, '.claude', 'skills', 'polaris', SKILL_PATH)),
      ).toBe(false);
    },
    FAST_TIMEOUT,
  );

  it(
    '--force 忽略指纹并重写所选范围',
    async () => {
      const projectPath = await makeInstalledProject();
      await seedLockWithCurrentFingerprints(projectPath);

      const withoutForce = await runUpdate(projectPath, {
        only: ['framework'],
        json: true,
      });
      expect(withoutForce.assets[0].updated).toEqual([]);

      const forced = await runUpdate(projectPath, {
        only: ['framework'],
        force: true,
        json: true,
      });
      expect(forced.assets[0].updated).toEqual(ALL_ASSETS);
    },
    FAST_TIMEOUT,
  );

  it(
    '--prune 清掉已不在资产清单中的陈旧技能',
    async () => {
      const projectPath = await makeInstalledProject();
      const staleSkill = await plant(
        path.join(projectPath, '.claude', 'skills', 'polaris', 'coding', 'refactor', 'SKILL.md'),
      );

      const result = await runUpdate(projectPath, {
        only: ['framework'],
        force: true,
        prune: true,
        json: true,
      });

      expect(result.assets[0].pruned).toContain(staleSkill);
      expect(await fileExists(staleSkill)).toBe(false);
      // 清单内的文件不受影响
      expect(
        await fileExists(path.join(projectPath, '.claude', 'skills', 'polaris', SKILL_PATH)),
      ).toBe(true);
    },
    INSTALL_TIMEOUT,
  );

  it(
    '未开 --prune 时陈旧文件保留（清理必须显式请求）',
    async () => {
      const projectPath = await makeInstalledProject();
      const staleSkill = await plant(
        path.join(projectPath, '.claude', 'skills', 'polaris', 'coding', 'refactor', 'SKILL.md'),
      );

      const result = await runUpdate(projectPath, {
        only: ['framework'],
        force: true,
        json: true,
      });

      expect(result.assets[0].updated).toEqual(ALL_ASSETS);
      expect(result.assets[0].pruned).toEqual([]);
      expect(await fileExists(staleSkill)).toBe(true);
    },
    INSTALL_TIMEOUT,
  );

  it('未检测到 Polaris 安装：跳过、置退出码 1、不写 lock', async () => {
    const projectPath = await mkdtemp(path.join(os.tmpdir(), 'polaris-update-empty-'));
    const savedExitCode = process.exitCode;

    try {
      const result = await runUpdate(projectPath, { only: ['framework'], json: true });

      expect(result.assetsSkipped).toBe(true);
      expect(result.depsSkipped).toBe(false);
      expect(result.assets).toEqual([]);
      expect(result.statePath).toBeNull();
      expect(process.exitCode).toBe(1);
      expect(await fileExists(path.join(projectPath, '.polaris', 'install-state.json'))).toBe(
        false,
      );
    } finally {
      process.exitCode = savedExitCode;
    }
  });

  it('--only 与 --skip 同时使用直接报错', async () => {
    const projectPath = await mkdtemp(path.join(os.tmpdir(), 'polaris-update-bad-'));
    await expect(
      runUpdate(projectPath, { only: ['framework'], skip: ['deps'], json: true }),
    ).rejects.toThrow(/不能同时使用/);
  });

  it('--version 指定版本但范围不含程序本体时拒绝', async () => {
    const projectPath = await mkdtemp(path.join(os.tmpdir(), 'polaris-update-ver-'));
    // --only deps 不含 program，--version 无处落脚，应显式拒绝而非静默忽略
    await expect(
      runUpdate(projectPath, { only: ['deps'], version: '1.7.0', json: true }),
    ).rejects.toThrow(/只作用于程序本体/);
  });

  it('npm registry 不可达：中止更新、置退出码 1、不写 lock', async () => {
    const projectPath = await makeInstalledProject();
    const savedExitCode = process.exitCode;

    updatePolarisProgramMock.mockResolvedValueOnce({
      status: 'unreachable',
      currentVersion: '0.0.0-test',
      latestVersion: null,
    });

    try {
      const result = await runUpdate(projectPath, { only: ['framework'], json: true });

      expect(result.program?.status).toBe('unreachable');
      // 资产层不执行：registry 探不出「有没有新版本」，继续跑只会得到半更新状态
      expect(result.assets).toEqual([]);
      expect(result.statePath).toBeNull();
      expect(process.exitCode).toBe(1);
      expect(await fileExists(path.join(projectPath, '.polaris', 'install-state.json'))).toBe(
        false,
      );
    } finally {
      process.exitCode = savedExitCode;
    }
  });

  it('npm registry 不可达：人类可读输出里带上 npm 的真实报错行', async () => {
    const projectPath = await makeInstalledProject();
    const savedExitCode = process.exitCode;
    const lines: string[] = [];
    const logSpy = vi.spyOn(console, 'log').mockImplementation((line: string) => {
      lines.push(String(line));
    });

    updatePolarisProgramMock.mockResolvedValueOnce({
      status: 'unreachable',
      currentVersion: '0.0.0-test',
      latestVersion: null,
      detail: 'npm error code E401',
    });

    try {
      await runUpdate(projectPath, { only: ['framework'] });

      // 「无法访问 npm registry」本身不区分网络 / 鉴权 / 404，必须跟一行原因
      expect(lines.some((line) => line.includes('无法访问 npm registry'))).toBe(true);
      expect(lines.some((line) => line.includes('↳ npm error code E401'))).toBe(true);
      expect(process.exitCode).toBe(1);
    } finally {
      logSpy.mockRestore();
      process.exitCode = savedExitCode;
    }
  });
});
