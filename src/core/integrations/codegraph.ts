import type { InstallScope } from '../domain/types.js';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { resolveCliExecutable } from '../deps/npm.js';
import { dependencyPackageName, requireDependency } from '../deps/registry.js';
import { printCommandErrorDetails } from '../../utils/command-error.js';
import type { InstallChannelConfig } from '../deps/channels.js';
import { ensureCliTool } from '../deps/cli-tool.js';

/** CodeGraph 的 npm 包名（取自登记表，勿在别处再写字面量） */
export const CODEGRAPH_PACKAGE = dependencyPackageName(requireDependency('codegraph'));

function hasCodegraphProjectIndex(projectPath: string): boolean {
  const codegraphDir = path.join(projectPath, '.codegraph');
  try {
    if (!fs.statSync(codegraphDir).isDirectory()) return false;
    return fs.readdirSync(codegraphDir).some((entry) => entry !== '.gitignore');
  } catch {
    return false;
  }
}

/**
 * 解析 codegraph 可执行文件：PATH → 用户级 `~/.polaris/cli/bin` → pnpm 全局 bin。
 * 返回绝对路径优先（用户级安装不在 PATH 上也能直接执行）。
 */
function resolveCodegraphCommand(): string | null {
  return resolveCliExecutable('codegraph');
}

/**
 * 确保 CodeGraph CLI 可用：三通道编排（npm → git 镜像 → 本地目录）在
 * `ensureCliTool`（core/deps/cli-tool.ts），本函数只透传 codegraph 的入参
 * （npm 通道带项目 cwd）。
 * @param channel 安装通道配置（必填，调用方 resolve 一次后贯穿传入）
 * @param upgrade 为 true 时即使已安装也执行一次全局升级（`polaris update` 用）；
 *   升级失败返回 null（不沿用旧版伪装成功）
 */
async function ensureCodegraphCli(
  projectPath: string,
  channel: InstallChannelConfig,
  shouldInstall = true,
  upgrade = false,
): Promise<string | null> {
  return ensureCliTool({
    id: 'codegraph',
    bin: 'codegraph',
    channel,
    shouldInstall,
    upgrade,
    cwd: projectPath,
  });
}

/**
 * 安装 / 升级 CodeGraph 并按 scope 建索引。
 * @param channel 安装通道配置（必填，调用方 resolve 一次后贯穿传入）
 * @param upgradeCli 为 true 时只升级 CLI：已存在 `.codegraph` 索引则跳过重建（重建代价高）
 */
async function installCodegraph(
  projectPath: string,
  scope: InstallScope,
  channel: InstallChannelConfig,
  shouldInstallCli = true,
  upgradeCli = false,
): Promise<'installed' | 'failed' | 'skipped'> {
  if (hasCodegraphProjectIndex(projectPath)) {
    console.log('    CodeGraph: existing .codegraph index detected');
    if (!upgradeCli) {
      return 'skipped';
    }
    const upgraded = await ensureCodegraphCli(projectPath, channel, shouldInstallCli, true);
    return upgraded ? 'installed' : 'failed';
  }

  const codegraphCommand = await ensureCodegraphCli(
    projectPath,
    channel,
    shouldInstallCli,
    upgradeCli,
  );
  if (!codegraphCommand) {
    if (!shouldInstallCli) {
      console.log('    CodeGraph CLI not installed, skipping setup');
      return 'skipped';
    }
    console.error(
      `    CodeGraph CLI not available. Install manually: npm install -g ${CODEGRAPH_PACKAGE}`,
    );
    return 'failed';
  }

  try {
    console.log('    Running: codegraph install --yes');
    execFileSync(codegraphCommand, ['install', '--yes'], {
      cwd: projectPath,
      stdio: 'inherit',
      timeout: 120_000,
      shell: process.platform === 'win32',
    });
  } catch (error) {
    console.error(`    CodeGraph install failed: ${(error as Error).message}`);
    printCommandErrorDetails(error);
    return 'failed';
  }

  if (scope === 'project') {
    try {
      console.log('    Running: codegraph init -i');
      execFileSync(codegraphCommand, ['init', '-i'], {
        cwd: projectPath,
        stdio: 'inherit',
        timeout: 300_000,
        shell: process.platform === 'win32',
      });
    } catch (error) {
      console.error(`    CodeGraph init failed: ${(error as Error).message}`);
      printCommandErrorDetails(error);
      return 'failed';
    }
  }

  return 'installed';
}

export { installCodegraph, hasCodegraphProjectIndex, resolveCodegraphCommand };
