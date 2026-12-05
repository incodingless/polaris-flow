/**
 * install/layout：项目目录与配置初始化单测。
 */
import path from 'path';
import os from 'os';
import { mkdtemp, access, rm, writeFile, mkdir } from 'fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import {
  ensureWorktreeContainer,
  getInstallSkillBase,
  initializePolarisCommonLayout,
  initializeProjectLayout,
  PROJECT_DOCS_SUBDIRS,
} from '../../src/core/install/layout.js';
import { getPolarisDir, getWorktreeRoot } from '../../src/core/assets/polaris-paths.js';
import { PLATFORMS } from '../../src/core/domain/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;

const sandboxes: string[] = [];

/** 每个用例一个沙箱目录，项目建在沙箱内 —— worktree 容器是项目的同级目录，随沙箱一起清 */
afterEach(async () => {
  for (const dir of sandboxes.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** 在临时沙箱里建一个空项目目录，返回 [沙箱, 项目路径] */
async function makeProject(): Promise<{ sandbox: string; projectPath: string }> {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), 'polaris-layout-'));
  sandboxes.push(sandbox);
  const projectPath = path.join(sandbox, 'proj');
  await mkdir(projectPath);
  return { sandbox, projectPath };
}

describe('install/layout', () => {
  it('getWorktreeRoot：项目同级 <项目名>-worktree，末尾斜杠不影响结果', () => {
    expect(getWorktreeRoot('/tmp/proj')).toBe('/tmp/proj-worktree');
    expect(getWorktreeRoot('/tmp/proj/')).toBe('/tmp/proj-worktree');
  });

  it('ensureWorktreeContainer：首次创建，再次返回已存在', async () => {
    const { projectPath } = await makeProject();
    const container = path.join(path.dirname(projectPath), 'proj-worktree');

    const first = await ensureWorktreeContainer(projectPath);
    expect(first).toEqual({ path: container, status: 'created' });
    await access(container);

    const second = await ensureWorktreeContainer(projectPath);
    expect(second).toEqual({ path: container, status: 'exists' });
  });

  it('ensureWorktreeContainer：同级位置被文件占住时如实返回失败与原因', async () => {
    const { projectPath } = await makeProject();
    await writeFile(`${projectPath}-worktree`, 'not a dir', 'utf-8');

    const result = await ensureWorktreeContainer(projectPath);
    expect(result.status).toBe('failed');
    expect(result.path).toBe(`${projectPath}-worktree`);
    expect(result.error).toBeTruthy();
  });

  it('getInstallSkillBase：project → 项目路径，global → 用户主目录', () => {
    expect(getInstallSkillBase('project', '/tmp/proj')).toBe('/tmp/proj');
    expect(getInstallSkillBase('global', '/tmp/proj')).toBe(os.homedir());
  });

  it('initializePolarisCommonLayout：创建 .polaris/tasks、openspec、docs 子目录与 worktree 容器', async () => {
    const { projectPath } = await makeProject();
    const layout = await initializePolarisCommonLayout(projectPath);

    expect(layout.polarisDir).toBe(getPolarisDir(projectPath));
    expect(layout.worktree.status).toBe('created');
    expect(layout.worktree.path).toBe(path.join(path.dirname(projectPath), 'proj-worktree'));

    await access(getPolarisDir(projectPath));
    await access(path.join(projectPath, '.polaris', 'tasks'));
    await access(path.join(projectPath, 'openspec'));
    await access(path.join(projectPath, 'docs'));
    for (const name of PROJECT_DOCS_SUBDIRS) {
      await access(path.join(projectPath, 'docs', name));
    }
    await access(layout.worktree.path);
    // 容器在项目之外：项目内不再有 .worktrees
    await expect(access(path.join(projectPath, '.worktrees'))).rejects.toThrow();
  });

  it('initializeProjectLayout：创建平台 skills/commands/agents/rules 与 polaris 根', async () => {
    const { projectPath } = await makeProject();
    const layout = await initializeProjectLayout(projectPath, 'project', claude);

    expect(layout.baseDir).toBe(path.join(projectPath, '.claude'));
    await access(path.join(projectPath, '.claude/skills/polaris'));
    await access(path.join(projectPath, '.claude/commands/psfl'));
    await access(path.join(projectPath, '.claude/agents'));
    await access(path.join(projectPath, '.claude/rules'));
  });
});
