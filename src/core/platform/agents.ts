/**
 * 将 agent 定义安装到平台 agents 目录；按平台把统一工具名翻译成 agent 白名单写法，并写入 config 解析出的 model。
 */
import path from 'path';
import { readFile, writeFile } from 'fs/promises';

import {
  ensureDir,
  fileExists,
  runCopyJobs,
  toCopyStats,
  type CopyJob,
} from '../../utils/file-system.js';
import { Assets } from '../assets/manifest.js';
import { type Platform } from '../platform/platforms.js';
import { mapAgentTools as resolveAgentTools } from '../platform/tools.js';
import { loadPolarisConfig, resolveAgentModel } from '../config/project-config.js';
import type { CopyStats } from './types.js';

/** 资产相对路径中的 agent 文件名（落盘用 basename） */
function parseAgentAssetPath(shortPath: string): { fileName: string } | null {
  const normalized = shortPath.replace(/\\/g, '/');
  if (!normalized.endsWith('.md')) {
    return null;
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) {
    return null;
  }
  return { fileName: parts[parts.length - 1] };
}

/**
 * 从 agent 源文本提取 frontmatter 的 model 行中的 `{{MODEL:<role>}}` 占位符角色；
 * 无占位符（写死具体模型名 / 缺失）→ 返回 null（保留源文件原值，不展开）。
 */
function extractModelRole(raw: string): string | null {
  const match = raw.match(/^model:\s*\{\{MODEL:([A-Za-z0-9_-]+)\}\}/m);
  return match?.[1]?.trim() ?? null;
}

/**
 * 拷贝 assets/<lang>/agents 下的 md 到 .<platform>/agents/，并按平台改写 tools / model。
 * model 源值若为 `{{MODEL:<role>}}` 占位符，则按平台解析为实际模型名；否则保留原值。
 * @returns 拷贝计数与落盘文件清单（含未改写的既有文件）
 */
export async function copyPolarisAgents(
  projectPath: string,
  agentsDir: string,
  overwrite: boolean,
  asset: Assets,
  platform: Platform,
): Promise<CopyStats> {
  const agentAssetDirs = asset.langDirAssets.filter((a) => a.dir === 'agents');
  const config = await loadPolarisConfig(projectPath);

  const jobs: CopyJob[] = [];
  for (const agentDir of agentAssetDirs) {
    for (const file of agentDir.files) {
      const parsed = parseAgentAssetPath(file.shortPath);
      if (!parsed) continue;

      const dest = path.join(agentsDir, parsed.fileName);
      const job: CopyJob = {
        label: `agent:${parsed.fileName}`,
        src: file.fullPath,
        dest,
        type: 'file',
        overwrite,
        write: async () => {
          if (!overwrite && (await fileExists(dest))) {
            return { job, result: 'skipped' as const };
          }
          const raw = await readFile(file.fullPath, 'utf-8');
          // 模型角色来自源文件 frontmatter 的 {{MODEL:<role>}} 占位符；无占位符则保留源值
          const role = extractModelRole(raw);
          const model = role ? resolveAgentModel(config, role, platform.id) : undefined;
          // 源名不是统一工具名 → 抛错阻断安装；宿主没登记的工具 → 显式丢弃并告警
          const mapping = resolveAgentTools({ platformId: platform.id }, extractToolsCsv(raw));
          if (mapping.dropped.length > 0) {
            console.warn(
              `    ↳ agent ${parsed.fileName}: 平台 ${platform.id} 未登记统一工具 ${mapping.dropped.join(', ')}，已从 tools 白名单丢弃`,
            );
          }
          const rewritten = rewriteAgentFrontmatter(raw, mapping.tools, model);
          await ensureDir(path.dirname(dest));
          await writeFile(dest, rewritten, 'utf-8');
          return { job, result: 'copied' as const };
        },
      };
      jobs.push(job);
    }
  }

  return toCopyStats(await runCopyJobs(jobs));
}

/**
 * 从 agent 源文本提取 frontmatter 中的 tools CSV；缺失则返回空串。
 */
function extractToolsCsv(raw: string): string {
  const match = raw.match(/^tools:\s*(.*)$/m);
  return match?.[1]?.trim() ?? '';
}

/**
 * 改写 agent markdown frontmatter 的 tools / model 行（不触碰正文）。
 */
export function rewriteAgentFrontmatter(raw: string, toolsCsv?: string, model?: string): string {
  let updated = raw;
  if (toolsCsv !== undefined) {
    updated = updated.replace(/^tools:.*$/m, `tools: ${toolsCsv}`);
  }
  if (model !== undefined) {
    updated = updated.replace(/^model:.*$/m, `model: ${model}`);
  }
  return updated;
}
