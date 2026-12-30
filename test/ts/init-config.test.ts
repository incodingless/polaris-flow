/**
 * initPolarisConfig / workflow 物化单测。
 */
import path from 'path';
import { mkdtemp, readFile, rm } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { initPolarisConfig } from '../../src/core/lifecycle/install/index.js';
import { getWorktreeRoot } from '../../src/core/config/polaris-paths.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;

describe('initPolarisConfig', () => {
  it('layout 路径物化为绝对路径；worktree 指向项目内容器 `.worktree`；workflow 无 version/create-time', async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'polaris-cfg-'));
    try {
      await initPolarisConfig(tmp, 'zh', 'project', [claude], true);

      const configRaw = await readFile(path.join(tmp, '.polaris', 'config.yaml'), 'utf-8');
      expect(configRaw).not.toContain('<project_root>');
      expect(configRaw).not.toContain('<project_parent>');
      const config = parseYaml(configRaw) as Record<string, unknown>;
      expect(config['worktree-dir']).toBeUndefined();
      const layout = config.layout as Record<string, unknown>;
      expect(layout.worktree_dir).toBe(getWorktreeRoot(tmp));
      expect(layout.openspec).toBe(path.join(tmp, 'openspec'));
      expect((layout.tasks as { root: string }).root).toBe(path.join(tmp, '.polaris', 'tasks'));
      expect((layout.docs as { root: string }).root).toBe(path.join(tmp, 'docs'));
      const docs = layout.docs as Record<string, string>;
      expect(docs.prd).toBe('prd');
      expect(docs.prototype).toBe('prototype');
      expect(docs.architecture).toBe('architecture');
      expect(docs.design).toBe('design');
      expect(docs.testcases).toBe('testcases');
      expect(config.platforms).toEqual(['claude']);
      expect(config.platform).toBeUndefined();
      // plugin_root：按首平台（claude）写入仓库相对路径
      expect(config.plugin_root).toBe('.claude/skills/polaris');

      const wfRaw = await readFile(path.join(tmp, '.polaris', 'workflow.yaml'), 'utf-8');
      expect(wfRaw).not.toMatch(/^version:/m);
      expect(wfRaw).not.toMatch(/^install-time:/m);
      expect(wfRaw).not.toMatch(/^\s*#/m);
      expect(wfRaw).toContain('coding_tasks:');
      expect(wfRaw).toContain('requirement_tasks:');
      expect(wfRaw).toContain('testcase_tasks:');
      expect(wfRaw).toContain('prototype_tasks:');
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
