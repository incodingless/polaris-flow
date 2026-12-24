/**
 * install/layout 与 runtime/worktree-container：项目目录、配置初始化与 worktree 容器单测。
 */
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { mkdtemp, access, readFile, rm, writeFile, mkdir } from 'fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import {
  getInstallSkillBase,
  initializePolarisCommonLayout,
  initializeProjectLayout,
  PROJECT_DOCS_SUBDIRS,
} from '../../src/core/lifecycle/install/layout.js';
import { ensureWorktreeContainer } from '../../src/core/runtime/worktree-container.js';
import {
  getPolarisDir,
  getWorktreeRoot,
  WORKTREE_CONTAINER_EXCLUDE,
} from '../../src/core/config/polaris-paths.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;

const sandboxes: string[] = [];

/** 每个用例一个沙箱目录，项目建在沙箱内，随沙箱一起清 */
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
  it('getWorktreeRoot：项目内 .worktree，末尾斜杠不影响结果', () => {
    expect(getWorktreeRoot('/tmp/proj')).toBe('/tmp/proj/.worktree');
    expect(getWorktreeRoot('/tmp/proj/')).toBe('/tmp/proj/.worktree');
  });

  it('ensureWorktreeContainer：首次创建，再次返回已存在', async () => {
    const { projectPath } = await makeProject();
    const container = path.join(projectPath, '.worktree');

    const first = await ensureWorktreeContainer(projectPath);
    expect(first).toEqual({ path: container, status: 'created' });
    await access(container);

    const second = await ensureWorktreeContainer(projectPath);
    expect(second).toEqual({ path: container, status: 'exists' });
  });

  it('ensureWorktreeContainer：同名位置被文件占住时如实返回失败与原因', async () => {
    const { projectPath } = await makeProject();
    await writeFile(path.join(projectPath, '.worktree'), 'not a dir', 'utf-8');

    const result = await ensureWorktreeContainer(projectPath);
    expect(result.status).toBe('failed');
    expect(result.path).toBe(path.join(projectPath, '.worktree'));
    expect(result.error).toBeTruthy();
  });

  it('ensureWorktreeContainer：git 仓库内把 /.worktree/ 登记进 .git/info/exclude，重复调用不重复写', async () => {
    const { projectPath } = await makeProject();
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd: projectPath, encoding: 'utf-8', stdio: 'pipe' });
    git('init', '-q');

    const first = await ensureWorktreeContainer(projectPath);
    expect(first.status).toBe('created');
    const exclude = await readFile(path.join(projectPath, '.git', 'info', 'exclude'), 'utf-8');
    expect(exclude.split(/\r?\n/).filter((l) => l === WORKTREE_CONTAINER_EXCLUDE)).toHaveLength(1);
    // 容器在项目内，但不出现在 git status 里
    expect(git('status', '--porcelain').trim()).toBe('');

    const second = await ensureWorktreeContainer(projectPath);
    expect(second.status).toBe('exists');
    const again = await readFile(path.join(projectPath, '.git', 'info', 'exclude'), 'utf-8');
    expect(again.split(/\r?\n/).filter((l) => l === WORKTREE_CONTAINER_EXCLUDE)).toHaveLength(1);
  });

  it('ensureWorktreeContainer：非 git 目录照常建容器，不报错', async () => {
    const { projectPath } = await makeProject();
    const result = await ensureWorktreeContainer(projectPath);
    expect(result.status).toBe('created');
    await access(path.join(projectPath, '.worktree'));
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
    expect(layout.worktree.path).toBe(path.join(projectPath, '.worktree'));

    await access(getPolarisDir(projectPath));
    await access(path.join(projectPath, '.polaris', 'tasks'));
    await access(path.join(projectPath, 'openspec'));
    await access(path.join(projectPath, 'docs'));
    for (const name of PROJECT_DOCS_SUBDIRS) {
      await access(path.join(projectPath, 'docs', name));
    }
    await access(layout.worktree.path);
    // 旧版本的容器名 .worktrees 不再出现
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
