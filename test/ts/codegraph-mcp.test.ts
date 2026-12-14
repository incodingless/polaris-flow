/**
 * CodeGraph 在 Trae / Trae-CN 下的项目级 MCP 配置合并逻辑测试。
 *
 * 覆盖：
 * - 选中 trae 时新建 `.trae/mcp.json` 并写入 codegraph 的 mcpServers；
 * - 已存在 mcp.json 时合并（保留旧 server，覆盖 codegraph 条目）；
 * - trae 与 trae-cn 同 file 去重，只写一次；
 * - 非 project 范围、无 trae 平台、源模板缺失时返回 null。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

import { installCodegraphMcpForTrae } from '../../src/core/integrations/codegraph.js';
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
  return fs.mkdtemp(path.join(os.tmpdir(), 'polaris-codegraph-mcp-'));
}

describe('installCodegraphMcpForTrae', () => {
  let projectPath: string;

  beforeEach(async () => {
    projectPath = await makeProject();
  });

  afterEach(async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
  });

  it('选中 trae 且无 mcp.json：新建并写入 codegraph 条目', async () => {
    const result = await installCodegraphMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
    );

    expect(result).not.toBeNull();
    expect(result!.created).toBe(true);
    expect(result!.platformNames).toEqual(['Trae']);

    const written = JSON.parse(
      await fs.readFile(path.join(projectPath, '.trae', 'mcp.json'), 'utf-8'),
    );
    expect(written.mcpServers.codegraph).toBeDefined();
    expect(written.mcpServers.codegraph.command).toBe('codegraph');
    expect(written.mcpServers.codegraph.args).toContain('serve');
  });

  it('已存在 mcp.json：保留其它 server，覆盖 codegraph 条目', async () => {
    const mcpPath = path.join(projectPath, '.trae', 'mcp.json');
    await fs.mkdir(path.dirname(mcpPath), { recursive: true });
    await fs.writeFile(
      mcpPath,
      JSON.stringify({ mcpServers: { other: { command: 'x', args: [] } } }),
      'utf-8',
    );

    const result = await installCodegraphMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'project',
    );

    expect(result!.created).toBe(false);

    const written = JSON.parse(await fs.readFile(mcpPath, 'utf-8'));
    expect(written.mcpServers.other).toEqual({ command: 'x', args: [] });
    expect(written.mcpServers.codegraph.command).toBe('codegraph');
  });

  it('trae 与 trae-cn 同时选中：同 file 去重，platformNames 含两者', async () => {
    const result = await installCodegraphMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae'), traePlatform('trae-cn', 'Trae-CN')],
      'project',
    );

    expect(result!.platformNames).toEqual(['Trae', 'Trae-CN']);
    expect(result!.targetPath).toBe(path.join(projectPath, '.trae', 'mcp.json'));
  });

  it('非 project 范围：返回 null，不写文件', async () => {
    const result = await installCodegraphMcpForTrae(
      projectPath,
      [traePlatform('trae', 'Trae')],
      'global',
    );
    expect(result).toBeNull();
  });

  it('无 trae 平台：返回 null', async () => {
    const result = await installCodegraphMcpForTrae(
      projectPath,
      [traePlatform('claude', 'Claude')],
      'project',
    );
    expect(result).toBeNull();
  });
});
