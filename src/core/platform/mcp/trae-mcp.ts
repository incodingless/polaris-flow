/**
 * Trae / Trae-CN 项目级 MCP 配置合并：把 `assets/shared/mcps/*.json` 里声明的
 * mcpServers 条目合并进项目根 `.trae/mcp.json`。
 *
 * Trae 的项目级 MCP 只读项目根 `.trae/mcp.json`，各 MCP server 的声明统一放在
 * assets/shared/mcps/（每个 *.json 顶层含 mcpServers，如 codegraph）。init 每次运行
 * 都执行本合并：同名 server 以资产模板覆盖（声明随资产版本走），其余既有条目原样保留。
 */
import fs from 'fs';
import path from 'path';

import { getSharedDir } from '../../assets/manifest.js';
import { readJsonObjectOrEmpty, writeJsonPretty } from '../../../utils/json-io.js';
import { fileExists } from '../../../utils/file-system.js';
import type { Platform } from '../platforms.js';
import type { InstallScope } from '../../config/polaris-project-config.js';

/** 需要写项目级 MCP 配置的平台 id（Trae / Trae-CN 是唯一读 `.trae/mcp.json` 的宿主） */
const TRAE_MCP_PLATFORM_IDS = new Set(['trae', 'trae-cn']);

/** MCP 声明源目录：`assets/shared/mcps`（测试可注入替代目录） */
export function defaultSharedMcpsDir(): string {
  return path.join(getSharedDir(), 'mcps');
}

/**
 * Trae / Trae-CN 下的项目级 MCP 配置合并结果。
 * `targetPath` 为实际写入的 `.trae/mcp.json`（两平台同文件时去重为一次写入）。
 */
export type SharedMcpTraeResult = {
  platformNames: string[];
  targetPath: string;
  created: boolean;
  /** 是否写入了至少一个 server 条目 */
  merged: boolean;
};

/**
 * 把 `assets/shared/mcps/*.json` 声明的 MCP 配置合并进 Trae 的项目级 `.trae/mcp.json`。
 *
 * 合并语义：按文件名顺序读每个源 json 的 `mcpServers`，逐条目并入目标文件的
 * `mcpServers`——同名 server 用源覆盖，其余既有条目原样保留；文件不存在则新建。
 * 失败一律返回 null 不抛错（MCP 配置缺失不阻断 init）。
 *
 * @param projectPath 项目根目录
 * @param platforms 本次 init 选中的平台
 * @param scope 安装范围；仅 project 范围写项目级 MCP（global 无项目根概念）
 * @param sourceDir MCP 声明源目录，缺省 `assets/shared/mcps`
 * @returns 非 project 范围、无 trae 平台、源目录无效或无任何 server 声明时返回 null
 */
export async function installSharedMcpForTrae(
  projectPath: string,
  platforms: Platform[],
  scope: InstallScope,
  sourceDir: string = defaultSharedMcpsDir(),
): Promise<SharedMcpTraeResult | null> {
  if (scope !== 'project') return null;

  // Trae 与 Trae-CN 的项目 contextDir 都是 `.trae`，落同一文件，按路径去重。
  const traePlatforms = platforms.filter((p) => TRAE_MCP_PLATFORM_IDS.has(p.id));
  if (traePlatforms.length === 0) return null;

  // 收集源目录下全部 json 声明；目录缺失或为空则无事可做
  let files: string[];
  try {
    files = (await fs.promises.readdir(sourceDir)).filter((name) => name.endsWith('.json')).sort();
  } catch {
    return null;
  }
  if (files.length === 0) return null;

  const targetPath = path.join(projectPath, '.trae', 'mcp.json');
  const createdAt = !(await fileExists(targetPath));

  const current = await readJsonObjectOrEmpty(targetPath);
  const currentServers = (current.mcpServers ?? {}) as Record<string, unknown>;

  let merged = false;
  for (const file of files) {
    const source = await readJsonObjectOrEmpty(path.join(sourceDir, file));
    const sourceServers = (source.mcpServers ?? {}) as Record<string, unknown>;
    for (const name of Object.keys(sourceServers)) {
      // 同名 server 以资产模板覆盖，其余既有条目原样保留
      currentServers[name] = sourceServers[name];
      merged = true;
    }
  }
  if (!merged) return null;
  current.mcpServers = currentServers;

  await writeJsonPretty(targetPath, current);

  return {
    platformNames: traePlatforms.map((p) => p.name),
    targetPath,
    created: createdAt,
    merged,
  };
}
