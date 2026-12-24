/**
 * CLI 工具（openspec / codegraph）的三通道获取编排：npm → git 镜像 → 本地目录。
 *
 * 与执行器分离（`cli-installer.ts` 只提供单条通道的执行原语）：本文件决定
 * 「走哪条通道、何时算成功、失败如何降级」。独立成文件是为了让测试可以通过
 * `vi.mock('cli-installer.js')` 替换通道执行器（模块绑定经此处转发才可被 mock）。
 */
import { execFileSync } from 'child_process';

import { getNodeToolExecutable, resolveCliExecutable, resolveCliInstallTarget } from './npm.js';
import {
  dependencyMinVersion,
  dependencyPackageName,
  dependencyRepo,
  dependencyTimeoutMs,
  requireDependency,
  toRepoUrl,
} from './registry.js';
import { printCommandErrorDetails } from '../../utils/command-error.js';
import { fileExists } from '../../utils/file-system.js';
import type { InstallChannelConfig } from './channels.js';
import {
  buildNpmGlobalInstallArgs,
  installCliFromGitRepo,
  installCliFromLocalDir,
} from './cli-installer.js';

/** ensureCliTool 的入参 */
export type EnsureCliToolParams = {
  /** 登记表依赖 id（openspec / codegraph）；同时是 channel.localPaths 的键 */
  id: string;
  /** 终端可执行名 */
  bin: string;
  /** 安装通道配置（必填，调用方 resolve 一次后贯穿传入） */
  channel: InstallChannelConfig;
  /**
   * 是否负责安装。false 时只看现状：已装返回可执行路径，未装返回 null
   * （init 里用户没选装该组件的场景）。
   */
  shouldInstall: boolean;
  /**
   * 为 true 时即使已装也执行一次全局升级（`polaris update` 用）。
   * 升级失败必须返回 null（即使旧 CLI 仍在）——否则 update 会把没装上的新版本
   * 写进 lock，下次比对判 up-to-date，升级永远不再重试。
   */
  upgrade: boolean;
  /** npm 通道的工作目录（codegraph 用；openspec 全局安装不依赖项目目录） */
  cwd?: string;
};

/**
 * 确保 CLI 工具可用，返回 `resolveCliExecutable` 解析出的可执行路径；null = 不可用。
 *
 * 语义（openspec / codegraph 两路调用方共用，且与各自历史行为一致）：
 * - 已装且未要求升级：直接返回既有路径，不发起任何全局重装（init 不每次拉 @latest）
 * - 不负责安装（shouldInstall=false）：只看现状
 * - 其余：npm → git 镜像 → 本地目录三条通道依次尝试；全局目录不可写时改装用户级
 *   prefix（`~/.polaris/cli`），不要求 sudo
 */
export async function ensureCliTool(params: EnsureCliToolParams): Promise<string | null> {
  const { id, bin, channel, shouldInstall, upgrade, cwd } = params;
  const existing = resolveCliExecutable(bin);
  if (existing && !upgrade) {
    return existing;
  }
  if (!shouldInstall) {
    return existing;
  }

  console.log(`    ${existing ? 'Upgrading' : 'Installing'} ${bin} CLI...`);

  // 全局目录不可写时改装到用户目录，不要求 sudo（sudo 装出来的文件属主是 root）
  const target = resolveCliInstallTarget();
  if (!existing && target.kind === 'user') {
    console.warn(`    ↳ 全局目录不可写，改装用户目录: ${target.prefix}/bin`);
  }

  const spec = requireDependency(id);

  // --- 1. npm 通道 ---
  try {
    execFileSync(
      getNodeToolExecutable('npm'),
      buildNpmGlobalInstallArgs(
        `${dependencyPackageName(spec)}@latest`,
        channel.npmRegistry,
        target.prefix,
      ),
      {
        cwd,
        stdio: 'inherit',
        timeout: dependencyTimeoutMs(spec),
        shell: process.platform === 'win32',
      },
    );
    const resolved = resolveCliExecutable(bin);
    if (resolved) {
      return resolved;
    }
  } catch (error) {
    console.warn(`    ${bin} npm 安装失败，回退 git 镜像通道...`);
    printCommandErrorDetails(error);
  }

  // --- 2. git 镜像通道 ---
  const repo = dependencyRepo(spec);
  if (repo) {
    console.warn(`    ↳ git 镜像通道: ${repo} ...`);
    const ok = await installCliFromGitRepo(
      toRepoUrl(repo),
      dependencyMinVersion(spec),
      channel.githubMirror,
      channel.npmRegistry,
      target.prefix,
    );
    if (ok) {
      const resolved = resolveCliExecutable(bin);
      if (resolved) {
        return resolved;
      }
    }
  }

  // --- 3. 本地目录通道 ---
  const localPath = channel.localPaths[id];
  if (localPath) {
    if (!(await fileExists(localPath))) {
      console.warn(`    ↳ 本地目录不存在: ${localPath}`);
    } else {
      console.warn(`    ↳ 本地目录通道: ${localPath} ...`);
      const ok = installCliFromLocalDir(localPath, channel.npmRegistry, target.prefix);
      if (ok) {
        const resolved = resolveCliExecutable(bin);
        if (resolved) {
          return resolved;
        }
      }
    }
  }

  // 三条通道都没装成。已装且未要求升级的情况在前面就返回了，走到这里必然是
  // 「没装过」「要求升级但升级失败（沿用旧版会掩盖升级失败，必须如实报 null）」
  // 或「不负责安装且未装」。
  if (existing && upgrade) {
    console.warn(`    ${bin} upgrade failed, keeping the installed CLI`);
  }
  return upgrade ? null : existing;
}
