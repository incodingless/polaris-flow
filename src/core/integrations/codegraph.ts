import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { getNpmExecutable } from './openspec.js';
import { resolveCliExecutable, resolveCliInstallTarget } from '../deps/npm.js';
import { printCommandErrorDetails } from '../command-error.js';
import {
  dependencyMinVersion,
  dependencyPackageName,
  dependencyRepo,
  dependencyTimeoutMs,
  requireDependency,
  toRepoUrl,
} from '../deps/registry.js';
import { resolveInstallChannelConfig } from '../install/channels.js';
import {
  buildNpmGlobalInstallArgs,
  installCliFromGitRepo,
  installCliFromLocalDir,
} from '../install/cli-installer.js';
import { getSharedDir } from '../assets/manifest.js';
import { readJsonObjectOrEmpty, writeJsonPretty } from '../../utils/json-io.js';
import { fileExists } from '../../utils/file-system.js';
import type { Platform } from '../platform/platforms.js';

import type { InstallScope } from '../config/polaris-project-config.js';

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
 * 确保 CodeGraph CLI 可用。
 * @param upgrade 为 true 时即使已安装也执行一次全局升级（`polaris update` 用）
 */
async function ensureCodegraphCli(
  projectPath: string,
  shouldInstall = true,
  upgrade = false,
): Promise<string | null> {
  const existingCommand = resolveCodegraphCommand();
  if (existingCommand && !upgrade) return existingCommand;
  if (!shouldInstall) return existingCommand;

  console.log(`    ${existingCommand ? 'Upgrading' : 'Installing'} CodeGraph CLI...`);

  // 全局目录不可写时改装到用户目录，不要求 sudo（sudo 装出来的文件属主是 root）
  const target = resolveCliInstallTarget();
  if (!existingCommand && target.kind === 'user') {
    console.warn(`    ↳ 全局目录不可写，改装用户目录: ${target.prefix}/bin`);
  }

  const spec = requireDependency('codegraph');
  const channel = await resolveInstallChannelConfig();

  // --- 1. npm 通道 ---
  try {
    execFileSync(
      getNpmExecutable(),
      buildNpmGlobalInstallArgs(
        `${dependencyPackageName(spec)}@latest`,
        channel.npmRegistry,
        target.prefix,
      ),
      {
        cwd: projectPath,
        stdio: 'inherit',
        timeout: dependencyTimeoutMs(spec),
        shell: process.platform === 'win32',
      },
    );
    const resolved = resolveCodegraphCommand();
    if (resolved) return resolved;
  } catch (error) {
    console.error(`    Failed to install CodeGraph CLI via npm: ${(error as Error).message}`);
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
      const resolved = resolveCodegraphCommand();
      if (resolved) return resolved;
    }
  }

  // --- 3. 本地目录通道 ---
  const localPath = channel.localPaths.codegraph;
  if (localPath) {
    if (!fs.existsSync(localPath)) {
      console.warn(`    ↳ 本地目录不存在: ${localPath}`);
    } else {
      console.warn(`    ↳ 本地目录通道: ${localPath} ...`);
      const ok = installCliFromLocalDir(localPath, channel.npmRegistry, target.prefix);
      if (ok) {
        const resolved = resolveCodegraphCommand();
        if (resolved) return resolved;
      }
    }
  }

  // 三条通道都没装成。init 场景（upgrade=false）沿用既有命令即可，不阻断后续步骤；
  // 但要求升级时（update）必须返回 null 让调用方如实报 failed —— 否则 update 会把没装上的
  // 新版本写进 lock，下次比对判 up-to-date，升级永远不再重试。
  if (upgrade && existingCommand) {
    console.warn('    CodeGraph upgrade failed, keeping the installed CLI');
  }
  return upgrade ? null : existingCommand;
}

/**
 * 安装 / 升级 CodeGraph 并按 scope 建索引。
 * @param upgradeCli 为 true 时只升级 CLI：已存在 `.codegraph` 索引则跳过重建（重建代价高）
 */
async function installCodegraph(
  projectPath: string,
  scope: InstallScope,
  shouldInstallCli = true,
  upgradeCli = false,
): Promise<'installed' | 'failed' | 'skipped'> {
  if (hasCodegraphProjectIndex(projectPath)) {
    console.log('    CodeGraph: existing .codegraph index detected');
    if (!upgradeCli) {
      return 'skipped';
    }
    const upgraded = await ensureCodegraphCli(projectPath, shouldInstallCli, true);
    return upgraded ? 'installed' : 'failed';
  }

  const codegraphCommand = await ensureCodegraphCli(projectPath, shouldInstallCli, upgradeCli);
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

/** 需要写项目级 MCP 配置的平台 id（Trae / Trae-CN 是唯一读 `.trae/mcp.json` 的宿主） */
const TRAE_MCP_PLATFORM_IDS = new Set(['trae', 'trae-cn']);

/** 源模板：`assets/shared/mcps/mcp.json`，含 codegraph 的 mcpServers 声明 */
function codegraphMcpSource(): string {
  return path.join(getSharedDir(), 'mcps', 'mcp.json');
}

/**
 * CodeGraph 在 Trae / Trae-CN 下的 MCP 配置合并结果。
 * `targetPath` 为实际写入的 `.trae/mcp.json`（两平台同文件时去重为一次写入）。
 */
export type CodegraphMcpTraeResult = {
  platformNames: string[];
  targetPath: string;
  created: boolean;
  merged: boolean;
};

/**
 * 把 codegraph 的 MCP 配置合并进 Trae 的项目级 `.trae/mcp.json`。
 *
 * Trae 的 `codegraph install` 不认 trae 目标（CodeGraph 本地版 target 列表里没有 Trae 和
 * Trae-CN），所以这一步要 Polaris 在 init 里补上。只做**项目级**配置：Trae 的项目级 MCP
 * 读的是项目根 `.trae/mcp.json`，与 global 范围（无项目根）语义不匹配，故 global 直接跳过。
 *
 * 合并语义：读源模板的 `mcpServers`，逐条目并入目标文件的 `mcpServers`——同名 server 用源
 * 模板覆盖（保持 codegraph 声明随资产模板走），其余既有条目原样保留。文件不存在则新建。
 *
 * @param projectPath 项目根目录
 * @param platforms 本次 init 选中的平台
 * @param scope 安装范围；仅 project 范围写项目级 MCP
 * @returns 无 trae 平台、非 project 范围、或写入失败时返回 null
 */
export async function installCodegraphMcpForTrae(
  projectPath: string,
  platforms: Platform[],
  scope: InstallScope,
): Promise<CodegraphMcpTraeResult | null> {
  if (scope !== 'project') return null;

  // Trae 与 Trae-CN 的项目 contextDir 都是 `.trae`，落同一文件，按路径去重。
  const traePlatforms = platforms.filter((p) => TRAE_MCP_PLATFORM_IDS.has(p.id));
  if (traePlatforms.length === 0) return null;

  const sourcePath = codegraphMcpSource();
  if (!(await fileExists(sourcePath))) return null;

  const source = await readJsonObjectOrEmpty(sourcePath);
  const sourceServers = (source.mcpServers ?? {}) as Record<string, unknown>;
  const serverNames = Object.keys(sourceServers);
  if (serverNames.length === 0) return null;

  const targetPath = path.join(projectPath, '.trae', 'mcp.json');
  const createdAt = !(await fileExists(targetPath));

  const current = await readJsonObjectOrEmpty(targetPath);
  const currentServers = (current.mcpServers ?? {}) as Record<string, unknown>;

  let merged = false;
  for (const name of serverNames) {
    currentServers[name] = sourceServers[name];
    merged = true;
  }
  current.mcpServers = currentServers;

  await writeJsonPretty(targetPath, current);

  return {
    platformNames: traePlatforms.map((p) => p.name),
    targetPath,
    created: createdAt,
    merged,
  };
}

export { installCodegraph, hasCodegraphProjectIndex, resolveCodegraphCommand };
