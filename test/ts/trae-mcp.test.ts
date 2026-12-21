/**
 * Trae / Trae-CN 项目级 MCP 配置合并逻辑测试（`installSharedMcpForTrae`）。
 *
 * 覆盖：
 * - 源目录含多个 json 时全部合并进 `.trae/mcp.json`；
 * - 已存在 mcp.json 时合并（保留旧 server，同名条目以源覆盖）；
 * - trae 与 trae-cn 同 file 去重，只写一次；
 * - 非 project 范围、无 trae 平台、源目录无效 / 无 server 声明时返回 null；
 * - 缺省源目录（真实 assets/shared/mcps）冒烟：codegraph 条目可合并。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

import { installSharedMcpForTrae, defaultSharedMcpsDir } from '../../src/core/platform/mcp/trae-mcp.js';
import type { Platform } from '../../src/core/platform/platforms.js';

/** 构造最小 Platform 桩：函数只读 id 与 name */
function traePlatform(id: string, name: string): Platform {
  return {
    id,
    name,
    contextDir: '.trae',
    globalContextDir: id === 'trae-cn' ? '.trae-cn' : '.trae',
    skillsDir: 'skills',
    commandsDir: 'commands',
    agentsDir: 'agents',
    rulesDir: 'rules',
    skillsLayout: 'flat',
    supportsSubagent: true,
    compressionAction: {},
    hooksConfigFile: 'hooks.json',
    openspecToolId: 'trae',
  };
}

async function makeProject(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'polaris-trae-mcp-'));
}

/** 建临时源目录并写入 json 声明 */
async function makeSourceDir(files: Record<string, unknown>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'polaris-trae-mcp-src-'));
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(dir, name), JSON.stringify(content), 'utf-8');
  }
  return dir;
}

describe('installSharedMcpForTrae', () => {
  let projectPath: string;
  let sourceDir: string | null;

  beforeEach(async () => {
    projectPath = await makeProject();
    sourceDir = null;
  });

  afterEach(async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
    if (sourceDir) await fs.rm(sourceDir, { recursive: true, force: true });
  });

  it('源目录多个 json：全部合并写入 codegraph 与 other 条目', async () => {
    sourceDir = await makeSourceDir({
      'codegraph.json': {
        mcpServers: { codegraph: { command: 'codegraph', args: ['serve', '--mcp'] } },
      },
      'other.json': { mcpServers: { other: { command: 'other', args: [] } } },
      'not-a-server.json': { foo: 'bar' },
    });

    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
      sourceDir,
    );

    expect(result).not.toBeNull();
    expect(result!.created).toBe(true);
    expect(result!.merged).toBe(true);
    expect(result!.platformNames).toEqual(['Trae']);

    const written = JSON.parse(
      await fs.readFile(path.join(projectPath, '.trae', 'mcp.json'), 'utf-8'),
    );
    expect(written.mcpServers.codegraph).toBeDefined();
    expect(written.mcpServers.codegraph.command).toBe('codegraph');
    expect(written.mcpServers.other).toEqual({ command: 'other', args: [] });
  });

  it('已存在 mcp.json：保留其它 server，同名条目以源覆盖', async () => {
    sourceDir = await makeSourceDir({
      'codegraph.json': { mcpServers: { codegraph: { command: 'codegraph', args: ['serve'] } } },
    });
    const mcpPath = path.join(projectPath, '.trae', 'mcp.json');
    await fs.mkdir(path.dirname(mcpPath), { recursive: true });
    await fs.writeFile(
      mcpPath,
      JSON.stringify({
        mcpServers: {
          other: { command: 'x', args: [] },
          codegraph: { command: 'old', args: [] },
        },
      }),
      'utf-8',
    );

    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
      sourceDir,
    );

    expect(result!.created).toBe(false);

    const written = JSON.parse(await fs.readFile(mcpPath, 'utf-8'));
    expect(written.mcpServers.other).toEqual({ command: 'x', args: [] });
    expect(written.mcpServers.codegraph.command).toBe('codegraph');
  });

  it('trae 与 trae-cn 同时选中：同 file 去重，platformNames 含两者', async () => {
    sourceDir = await makeSourceDir({
      'codegraph.json': { mcpServers: { codegraph: { command: 'codegraph', args: [] } } },
    });

    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae'), traePlatform('trae-cn', 'Trae-CN')],
      'project',
      sourceDir,
    );

    expect(result!.platformNames).toEqual(['Trae', 'Trae-CN']);
    expect(result!.targetPath).toBe(path.join(projectPath, '.trae', 'mcp.json'));
  });

  it('非 project 范围：返回 null，不写文件', async () => {
    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'global',
    );
    expect(result).toBeNull();
  });

  it('无 trae 平台：返回 null', async () => {
    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('claude', 'Claude')],
      'project',
    );
    expect(result).toBeNull();
  });

  it('源目录不存在：返回 null，不写文件', async () => {
    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
      path.join(projectPath, 'no-such-dir'),
    );
    expect(result).toBeNull();
  });

  it('源 json 均无 mcpServers：返回 null，不写文件', async () => {
    sourceDir = await makeSourceDir({ 'empty.json': { foo: 'bar' } });

    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
      sourceDir,
    );

    expect(result).toBeNull();
    await expect(fs.access(path.join(projectPath, '.trae', 'mcp.json'))).rejects.toThrow();
  });

  it('缺省源目录（真实 assets/shared/mcps）：合并出 codegraph 条目', async () => {
    const result = await installSharedMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
    );

    expect(result).not.toBeNull();
    expect(defaultSharedMcpsDir()).toContain(path.join('assets', 'shared', 'mcps'));

    const written = JSON.parse(
      await fs.readFile(path.join(projectPath, '.trae', 'mcp.json'), 'utf-8'),
    );
    expect(written.mcpServers.codegraph).toBeDefined();
  });
});
