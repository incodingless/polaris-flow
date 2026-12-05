/**
 * initPolarisConfig / workflow 物化单测。
 */
import path from 'path';
import { mkdtemp, readFile, rm } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { initPolarisConfig } from '../../src/core/install.js';
import { getWorktreeRoot } from '../../src/core/assets/polaris-paths.js';
import { PLATFORMS } from '../../src/core/domain/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;

describe('initPolarisConfig', () => {
  it('layout 路径物化为绝对路径；worktree 指向项目同级容器；workflow 无 version/install-time', async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'polaris-cfg-'));
    try {
      await initPolarisConfig(tmp, 'zh', 'project', [claude], true);

      const configRaw = await readFile(path.join(tmp, '.polaris', 'config.yaml'), 'utf-8');
      expect(configRaw).not.toContain('<project_root>');
      expect(configRaw).not.toContain('<project_parent>');
      const config = parseYaml(configRaw) as Record<string, unknown>;
      expect(config['worktree-dir']).toBe(getWorktreeRoot(tmp));
      const layout = config.layout as Record<string, unknown>;
      expect(layout.worktree).toBe(getWorktreeRoot(tmp));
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

      const wfRaw = await readFile(path.join(tmp, '.polaris', 'workflow.yaml'), 'utf-8');
      expect(wfRaw).not.toMatch(/^version:/m);
      expect(wfRaw).not.toMatch(/^install-time:/m);
      expect(wfRaw).not.toMatch(/^\s*#/m);
      expect(wfRaw).toContain('coding_tasks:');
      expect(wfRaw).toContain('requirement_tasks:');
      expect(wfRaw).toContain('testcase_tasks:');
      expect(wfRaw).toContain('prototype_tasks:');
    } finally {
      // worktree 容器是项目的同级目录，项目删了它不会跟着没，单独清
      await rm(getWorktreeRoot(tmp), { recursive: true, force: true });
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
