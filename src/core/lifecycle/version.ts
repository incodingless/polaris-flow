/**
 * Polaris 包版本读取与 npm registry 更新检查。
 * 版本串的通用合规/比较/提取原语在 `domain/version.ts`（纯函数，无业务）。
 */
import { createRequire } from 'module';

import { getLatestNpmVersion } from '../deps/npm.js';
import { compareVersions } from '../domain/version.js';

const require = createRequire(import.meta.url);
const { version: CURRENT_VERSION } = require('../../../package.json');

const PACKAGE_NAME = 'polaris-flow';

/** npm 更新检查结果；checked=false 表示网络未成功 */
export interface VersionCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  checked: boolean;
}

/** 获取当前安装的 polaris-flow 版本。 */
export function getCurrentVersion(): string {
  return CURRENT_VERSION;
}

/**
 * 从 npm registry 获取最新版本。
 * 网络不可达时返回 null；`onError` 回传失败原因（见 `getLatestNpmVersion`）。
 */
export function getLatestVersion(onError?: (reason: string) => void): Promise<string | null> {
  return getLatestNpmVersion(PACKAGE_NAME, undefined, onError);
}

/** 检查是否有可用更新。registry 不可达时静默返回 checked: false。 */
export async function checkForUpdate(): Promise<VersionCheckResult> {
  const currentVersion = getCurrentVersion();
  const latestVersion = await getLatestVersion();

  if (latestVersion === null) {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      checked: false,
    };
  }

  return {
    currentVersion,
    latestVersion,
    hasUpdate: compareVersions(latestVersion, currentVersion) > 0,
    checked: true,
  };
}

/** 在命令开头打印版本信息，文案由调用方注入翻译函数，避免 core 依赖命令层 i18n。 */
export async function printVersionInfo(
  log: (message: string) => void,
  translate: (key: string) => string,
): Promise<VersionCheckResult> {
  const result = await checkForUpdate();

  log(`  Polaris Flow v${result.currentVersion}`);

  if (!result.checked) {
    return result;
  }

  if (result.hasUpdate) {
    const message = translate('versionCheckNewAvailable')
      .replace('{version}', result.latestVersion ?? '')
      .replace('{package}', PACKAGE_NAME);
    log(`  ${message}`);
  } else {
    log(`  ${translate('versionCheckUpToDate')}`);
  }

  return result;
}

export { PACKAGE_NAME };
