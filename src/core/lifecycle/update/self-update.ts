/**
 * Polaris CLI 程序本体（npm 包）自更新。
 *
 * 通道：探测用户实际使用的包管理器，用其全局安装 `@latest`。
 * 不做「下载 tarball 覆盖 dist/」式自替换 —— 跨平台、权限与签名成本高，
 * 且属于重复实现包管理器已有的能力。
 *
 * 临时执行场景（npx / bunx / pnpm dlx）下全局并没有该包，执行全局安装会在用户机器上
 * 留下一个意料之外的全局包，因此降级为「只提示」。
 */
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import path from 'path';

import { getNodeToolExecutable, resolveNpmRegistry } from '../../deps/npm.js';
import { PACKAGE_NAME, getCurrentVersion, getLatestVersion } from './../version.js';
import { compareVersions } from '../../domain/version.js';

const require = createRequire(import.meta.url);

const GLOBAL_INSTALL_TIMEOUT_MS = 300_000;

/** 支持的包管理器 */
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

/** 自更新结果状态 */
export type SelfUpdateStatus = 'updated' | 'up-to-date' | 'skipped' | 'unreachable' | 'failed';

/** 自更新结果 */
export type SelfUpdateResult = {
  status: SelfUpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  packageManager?: PackageManager;
  /** skipped / failed 时的原因标识 */
  reason?: 'transient-runner' | 'install-failed';
  /** unreachable 时的一行底层原因（npm 错误码 / 超时 / 子进程错误），供命令层展示 */
  detail?: string;
};

/** 本包所在目录（用于反推安装方式）；解析失败返回 null */
function resolveOwnPackageDir(): string | null {
  try {
    return path.dirname(require.resolve('../../../package.json'));
  } catch {
    return null;
  }
}

/**
 * 探测包管理器。
 * 依次取：包管理器注入的 user agent（最可靠）→ 本包安装路径特征 → 回退 npm。
 */
export function detectPackageManager(): PackageManager {
  const userAgent = process.env.npm_config_user_agent ?? '';
  if (/^pnpm\//.test(userAgent)) return 'pnpm';
  if (/^yarn\//.test(userAgent)) return 'yarn';
  if (/^bun\//.test(userAgent)) return 'bun';
  if (/^npm\//.test(userAgent)) return 'npm';

  // 通过锁文件判断项目用哪个包管理器是不对的 —— 这里要知道的是**全局 CLI 怎么装的**
  const ownDir = resolveOwnPackageDir()?.replace(/\\/g, '/');
  if (ownDir) {
    if (ownDir.includes('/pnpm/')) return 'pnpm';
    if (ownDir.includes('/yarn/')) return 'yarn';
    if (ownDir.includes('/.bun/')) return 'bun';
  }

  return 'npm';
}

/** 是否由临时执行器（npx / bunx / pnpm dlx）拉起 */
export function isTransientRunnerInvocation(): boolean {
  const userAgent = process.env.npm_config_user_agent ?? '';
  if (/(?:^|\s)(npx|bunx)\//.test(userAgent) || userAgent.includes('pnpm dlx')) {
    return true;
  }
  const entry = (process.argv[1] ?? '').replace(/\\/g, '/');
  return entry.includes('/_npx/');
}

/**
 * 按包管理器构造全局操作命令（安装 / 卸载的子命令差异在此单点收敛）。
 * Windows 下 pnpm / yarn / bun 补 `.cmd` / `.exe` shim 后缀；npm 走用户级 CLI 可执行解析。
 * @param action 全局动作：install（pnpm/bun: add -g，yarn: global add，npm: install -g）
 *   或 uninstall（pnpm/bun: remove -g，yarn: global remove，npm: uninstall -g）
 * @param args 追加参数（包名 / 版本 spec / --registry / --prefix 等）
 */
export function buildPackageManagerCommand(
  packageManager: PackageManager,
  action: 'install' | 'uninstall',
  args: string[],
): { command: string; args: string[] } {
  const onWindows = process.platform === 'win32';
  const subcommand: Record<PackageManager, [string, ...string[]]> = {
    pnpm: [action === 'install' ? 'add' : 'remove', '-g'],
    yarn: ['global', action === 'install' ? 'add' : 'remove'],
    bun: [action === 'install' ? 'add' : 'remove', '-g'],
    npm: [action === 'install' ? 'install' : 'uninstall', '-g'],
  };
  const command = {
    pnpm: onWindows ? 'pnpm.cmd' : 'pnpm',
    yarn: onWindows ? 'yarn.cmd' : 'yarn',
    bun: onWindows ? 'bun.exe' : 'bun',
    npm: getNodeToolExecutable('npm'),
  }[packageManager];
  return { command, args: [...subcommand[packageManager], ...args] };
}

/** 构造全局安装命令（显式带 registry，polaris-flow 是私有包，不能依赖机器默认 ~/.npmrc）
 * @param packageManager 包管理器
 * @param version 指定要装的版本；缺省装 `@latest`
 */
export function buildGlobalInstallInvocation(
  packageManager: PackageManager,
  version?: string,
): { command: string; args: string[] } {
  const spec = `${PACKAGE_NAME}@${version ?? 'latest'}`;
  const registry = resolveNpmRegistry();
  return buildPackageManagerCommand(packageManager, 'install', [spec, '--registry', registry]);
}

/**
 * 把程序本体更新到最新版本（或指定版本）。
 * @param options.json 为 true 时捕获子进程输出，避免污染 JSON stdout
 * @param options.version 钉定版本时跳过「是否已有新版本」比较，直接装指定版本
 */
export async function updatePolarisProgram(
  options: { json?: boolean; version?: string } = {},
): Promise<SelfUpdateResult> {
  const currentVersion = getCurrentVersion();

  if (isTransientRunnerInvocation()) {
    return { status: 'skipped', currentVersion, latestVersion: null, reason: 'transient-runner' };
  }

  const packageManager = detectPackageManager();

  // 显式指定版本：不查上游最新版，直接装目标版本（升级 / 回退均可，语义由用户钉死）
  const targetVersion = options.version;
  let unreachableReason: string | undefined;
  const latestVersion =
    targetVersion ??
    (await getLatestVersion((reason) => {
      unreachableReason = reason;
    }));
  if (latestVersion === null) {
    return {
      status: 'unreachable',
      currentVersion,
      latestVersion: null,
      detail: unreachableReason,
    };
  }

  // 只有「自动到最新」走版本比较；钉版本时 compareVersions 也能拦住「装等于当前」的无效操作，
  // 但用户既然显式给了版本，交由安装器处理更直接，这里不额外拦截
  if (!targetVersion && compareVersions(latestVersion, currentVersion) <= 0) {
    return { status: 'up-to-date', currentVersion, latestVersion };
  }

  const { command, args } = buildGlobalInstallInvocation(packageManager, targetVersion);

  try {
    execFileSync(command, args, {
      stdio: options.json ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      timeout: GLOBAL_INSTALL_TIMEOUT_MS,
      shell: process.platform === 'win32',
    });
  } catch {
    return {
      status: 'failed',
      currentVersion,
      latestVersion,
      packageManager,
      reason: 'install-failed',
    };
  }

  return { status: 'updated', currentVersion, latestVersion, packageManager };
}
