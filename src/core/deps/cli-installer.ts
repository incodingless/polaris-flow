/**
 * CLI 类组件（OpenSpec / Codegraph）的三通道安装执行器。
 * 通道语义：npm 通道用 `<pkg>@latest`；git 镜像与本地目录通道统一用
 * `npm install -g <目录>` 承接 build/link（不自造 npm link / shim）。
 *
 * `prefix` 非空时走用户级安装（`~/.polaris/cli`），用于全局 npm 目录不可写的环境。
 */
import { execFileSync } from 'child_process';

import { getNodeToolExecutable } from '../deps/npm.js';
import { cleanupTemp, fetchRepo, resolveVersion } from '../deps/github.js';
import { printCommandErrorDetails } from '../../utils/command-error.js';

/** 组装 `npm install -g <target> [--registry <r>] [--prefix <dir>]` 参数 */
export function buildNpmGlobalInstallArgs(
  target: string,
  registry?: string,
  prefix?: string,
): string[] {
  const args = ['install', '-g', target];
  if (registry) {
    args.push('--registry', registry);
  }
  if (prefix) {
    args.push('--prefix', prefix);
  }
  return args;
}

/** 执行 `npm install -g <target> [--registry] [--prefix]`；失败抛错 */
export function npmInstallGlobal(
  target: string,
  registry?: string,
  timeoutMs = 180_000,
  prefix?: string,
): void {
  execFileSync(getNodeToolExecutable('npm'), buildNpmGlobalInstallArgs(target, registry, prefix), {
    stdio: 'inherit',
    timeout: timeoutMs,
    shell: process.platform === 'win32',
  });
}

/** git 镜像通道：clone（镜像来自 channels 配置）→ npm i -g <clone>；成功 true / 失败 false（不抛） */
export async function installCliFromGitRepo(
  repo: string,
  minVersion: string,
  mirror?: string,
  registry?: string,
  prefix?: string,
): Promise<boolean> {
  let tmpDir: string | undefined;
  try {
    const resolved = resolveVersion(repo, minVersion, mirror);
    const fetched = await fetchRepo(repo, resolved.version, mirror);
    tmpDir = fetched.localPath;
    npmInstallGlobal(fetched.localPath, registry, 180_000, prefix);
    return true;
  } catch (error) {
    console.warn('    ↳ git 镜像安装失败');
    printCommandErrorDetails(error);
    return false;
  } finally {
    if (tmpDir) {
      await cleanupTemp(tmpDir);
    }
  }
}

/**
 * 组装本地介质（目录或 tgz）的全局安装参数。
 *
 * tgz 是自包含离线介质（离线包 bundle-deps 产物把运行时依赖闭包打进包内），追加
 * `--offline --no-audit --no-fund` 禁止 npm 访问 registry：否则包内未 bundle 的
 * optionalDependencies（如 codegraph 的异平台二进制）会被逐个查询 registry，
 * 在 registry 不可达时靠 fetch 重试硬拖数分钟直至 spawn 超时。
 * 目录形态（git 镜像 clone / 本地 build 源码）的依赖闭包不在包内，必须保留在线安装。
 */
export function buildLocalInstallArgs(
  localPath: string,
  registry?: string,
  prefix?: string,
): string[] {
  const args = buildNpmGlobalInstallArgs(localPath, registry, prefix);
  if (localPath.toLowerCase().endsWith('.tgz')) {
    args.push('--offline', '--no-audit', '--no-fund');
  }
  return args;
}

/** 本地目录通道：npm i -g <目录或 tgz>；成功 true / 失败 false（不抛） */
export function installCliFromLocalDir(
  localPath: string,
  registry?: string,
  prefix?: string,
): boolean {
  try {
    execFileSync(getNodeToolExecutable('npm'), buildLocalInstallArgs(localPath, registry, prefix), {
      stdio: 'inherit',
      timeout: 180_000,
      // Windows 上 npm 是 .cmd，不能直接 execFile，必须经 shell 启动
      shell: process.platform === 'win32',
    });
    return true;
  } catch (error) {
    console.warn('    ↳ 本地目录安装失败');
    printCommandErrorDetails(error);
    return false;
  }
}
