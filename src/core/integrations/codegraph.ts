/**
 * CodeGraph 集成：安装期索引建立（installCodegraph）与 worktree 内索引重建
 * （indexWorktreeCodegraph）。CLI 获取走 core/deps 的三通道编排，本文件只透传
 * codegraph 入参与解释结果。
 */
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

/** worktree 内 CodeGraph 索引步骤的结果 */
export type CodegraphWorktreeIndexResult = {
  status: 'created' | 'skipped' | 'failed';
  /** skipped / failed 的原因说明；跳过属正常路径（项目未启用 CodeGraph）时省略 */
  detail?: string;
};

/**
 * 在 worktree 内建立 CodeGraph 索引。
 *
 * worktree 是独立工作树，主仓的 `.codegraph` 索引覆盖不到 worktree 里的文件；建树后
 * 用 `codegraph init --local-only` 在本树内重建一份。`--local-only` 让 codegraph 写出的
 * `.codegraph/.gitignore` 连自身一起忽略——整个索引目录（db / 存根 / 日志）都进不了
 * worktree 的 git，提交与合并回主仓时不会把索引带回去（也不用改 worktree 根上的被跟踪
 * `.gitignore`，改了会留下脏区、卡住后续 worktree 清理）。
 *
 * 仅当主仓已有索引（项目启用了 CodeGraph）且 CLI 可解析时执行；否则跳过。
 * 失败不阻断 worktree 使用（树已建成），由调用方透出状态。
 * @param worktreePath worktree 根目录（索引建在这里）
 * @param mainRepoRoot 主仓根目录（判定项目是否启用 CodeGraph）
 */
export function indexWorktreeCodegraph(
  worktreePath: string,
  mainRepoRoot: string,
): CodegraphWorktreeIndexResult {
  if (!hasCodegraphProjectIndex(mainRepoRoot)) {
    return { status: 'skipped' };
  }
  const codegraphCommand = resolveCodegraphCommand();
  if (!codegraphCommand) {
    return {
      status: 'skipped',
      detail: `CodeGraph CLI 不可用，手动补建：npm i -g ${CODEGRAPH_PACKAGE}`,
    };
  }
  try {
    execFileSync(codegraphCommand, ['init', '--local-only', '-y'], {
      cwd: worktreePath,
      stdio: 'pipe',
      timeout: 300_000,
      shell: process.platform === 'win32',
    });
    return { status: 'created' };
  } catch (error) {
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
    return {
      status: 'failed',
      detail: `${(error as Error).message}${stderr ? `：${stderr.slice(-200)}` : ''}`,
    };
  }
}

export { installCodegraph, hasCodegraphProjectIndex, resolveCodegraphCommand };
