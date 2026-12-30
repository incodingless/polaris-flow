/**
 * generatePolarisConfig：从 config.example.yaml 生成项目配置的单元测试。
 */
import path from 'path';
import os from 'os';
import { mkdtemp, readFile, writeFile, mkdir } from 'fs/promises';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { generatePolarisConfig } from '../../src/core/lifecycle/install/index.js';
import { getPolarisConfigPath, getWorktreeRoot } from '../../src/core/config/polaris-paths.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

function platformById(id: string) {
  const p = PLATFORMS.find((x) => x.id === id);
  if (!p) throw new Error(`unknown platform: ${id}`);
  return p;
}

describe('generatePolarisConfig', () => {
  it('目标不存在时从模板生成，覆盖动态字段与 layout 绝对路径', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-gen-config-'));
    const platforms = [platformById('trae'), platformById('claude')];

    await generatePolarisConfig(tmpDir, 'en', 'project', platforms, false);

    const configPath = getPolarisConfigPath(tmpDir);
    const raw = await readFile(configPath, 'utf-8');
    const parsed = parseYaml(raw) as Record<string, unknown>;

    expect(parsed.language).toBe('en');
    expect(parsed.platforms).toEqual(['trae', 'claude']);
    expect(parsed.platform).toBeUndefined();
    expect(parsed.scope).toBe('project');
    expect(typeof parsed.create_time).toBe('string');
    expect(String(parsed.create_time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(parsed.main_repo_root).toBe(path.resolve(tmpDir));
    // plugin_root：project 范围取首平台的仓库相对路径
    expect(parsed.plugin_root).toBe('.trae/skills/polaris');
    expect(parsed['worktree-dir']).toBeUndefined();
    expect(parsed.kind).toBe('solo');
    expect(parsed.model).toBeTruthy();
    expect(raw).not.toContain('<project_root>');
    expect(raw).toContain('# 基础配置');

    const layout = parsed.layout as Record<string, unknown>;
    expect(layout.worktree_dir).toBe(getWorktreeRoot(tmpDir));
    expect(layout.openspec).toBe(path.join(path.resolve(tmpDir), 'openspec'));
    expect((layout.tasks as { root: string }).root).toBe(
      path.join(path.resolve(tmpDir), '.polaris', 'tasks'),
    );
    expect((layout.docs as { root: string }).root).toBe(path.join(path.resolve(tmpDir), 'docs'));
    const docs = layout.docs as Record<string, string>;
    expect(docs.prd).toBe('prd');
    expect(docs.prototype).toBe('prototype');
    expect(docs.architecture).toBe('architecture');
    expect(docs.design).toBe('design');
    expect(docs.testcases).toBe('testcases');
  });

  it('已存在且 overwrite=false 时不改文件', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-gen-config-'));
    const configPath = getPolarisConfigPath(tmpDir);
    await mkdir(path.dirname(configPath), { recursive: true });
    const sentinel = '# sentinel\nlanguage: "zh"\nplatforms:\n  - "trae"\n';
    await writeFile(configPath, sentinel, 'utf-8');

    await generatePolarisConfig(tmpDir, 'en', 'project', [platformById('claude')], false);

    expect(await readFile(configPath, 'utf-8')).toBe(sentinel);
  });

  it('已存在且 overwrite=true 时按模板重写动态字段（worktree 容器与安装范围无关）', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-gen-config-'));
    const configPath = getPolarisConfigPath(tmpDir);
    await mkdir(path.dirname(configPath), { recursive: true });
    await writeFile(configPath, 'language: "zh"\nkind: "old"\n', 'utf-8');

    await generatePolarisConfig(tmpDir, 'en', 'global', [platformById('cursor')], true);

    const raw = await readFile(configPath, 'utf-8');
    const parsed = parseYaml(raw) as Record<string, unknown>;
    expect(parsed.language).toBe('en');
    expect(parsed.platforms).toEqual(['cursor']);
    expect(parsed.platform).toBeUndefined();
    expect(parsed.scope).toBe('global');
    expect(parsed.main_repo_root).toBe(path.resolve(tmpDir));
    // plugin_root：global 范围为主目录绝对路径（<home>/.cursor/skills/polaris）
    expect(parsed.plugin_root).toBe(path.join(os.homedir(), '.cursor', 'skills', 'polaris'));
    const layout = parsed.layout as Record<string, unknown>;
    expect(layout.worktree_dir).toBe(getWorktreeRoot(tmpDir));
    expect(parsed.kind).toBe('solo');
    expect(raw).not.toContain('<project_root>');
    expect(raw).toContain('# 基础配置');
  });
});
