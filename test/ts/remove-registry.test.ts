/**
 * `polaris remove` 与全局项目注册表同步的单测。
 *
 * 项目退出 Polaris 支持后，应同步移除 `~/.polaris/projects.json` 中的登记条目
 * （`POLARIS_PROJECTS_FILE` 指向临时注册表隔离）。覆盖：移除后注销 + defaultProjectId
 * 顺延 / dry-run 不动注册表 / 未登记项目幂等 / 路径归一比较（尾斜杠）。
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { unregisterProject } from '../../src/core/runtime/managed-projects.js';
import { runRemove } from '../../src/commands/remove.js';

const created: string[] = [];
let root = '';
let projectA = '';
let projectB = '';
let registryFile = '';

beforeAll(async () => {
  await loadI18n();
});

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'polaris-remove-reg-'));
  created.push(root);
  projectA = path.join(root, 'project-a');
  projectB = path.join(root, 'project-b');
  registryFile = path.join(root, 'projects.json');

  for (const dir of [projectA, projectB]) {
    await mkdir(path.join(dir, '.polaris'), { recursive: true });
    await writeFile(path.join(dir, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');
  }
  await writeRegistry(
    [
      { id: 'proj-a', name: 'project-a', path: projectA, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'proj-b', name: 'project-b', path: projectB, createdAt: '2026-01-01T00:00:00.000Z' },
    ],
    'proj-a',
  );

  process.env.POLARIS_PROJECTS_FILE = registryFile;
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  delete process.env.POLARIS_PROJECTS_FILE;
  vi.restoreAllMocks();
});

afterAll(async () => {
  for (const dir of created.splice(0).reverse()) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** 写注册表文件 */
async function writeRegistry(
  projects: { id: string; name: string; path: string; createdAt: string }[],
  defaultProjectId?: string,
): Promise<void> {
  await writeFile(
    registryFile,
    JSON.stringify({ projects, defaultProjectId: defaultProjectId ?? null }),
    'utf-8',
  );
}

/** 读注册表文件 */
function readRegistry(): {
  projects: { id: string; path: string }[];
  defaultProjectId: string | null;
} {
  return JSON.parse(readFileSync(registryFile, 'utf-8'));
}

describe('polaris remove 与全局项目注册表同步', () => {
  it('移除已登记项目 → 注册表条目删除、defaultProjectId 顺延', async () => {
    const result = await runRemove(projectA, { yes: true });

    expect(result.unregisteredFromRegistry).toBe(true);
    expect(existsSync(path.join(projectA, '.polaris'))).toBe(false);
    const registry = readRegistry();
    expect(registry.projects.map((p) => p.id)).toEqual(['proj-b']);
    expect(registry.defaultProjectId).toBe('proj-b');
  });

  it('登记路径带尾斜杠 → 按归一路径匹配仍能注销', async () => {
    await writeRegistry(
      [
        {
          id: 'proj-a',
          name: 'project-a',
          path: `${projectA}/`,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      'proj-a',
    );

    const result = await runRemove(projectA, { yes: true });

    expect(result.unregisteredFromRegistry).toBe(true);
    expect(readRegistry().projects).toEqual([]);
  });

  it('登记路径是符号链接形式 → realpath 归一后仍能注销', async () => {
    // 模拟 macOS /tmp vs /private/tmp：登记的是软链路径，移除时拿到真实路径
    const linkPath = path.join(root, 'link-to-a');
    await symlink(projectA, linkPath, 'dir');
    await writeRegistry(
      [{ id: 'proj-a', name: 'project-a', path: linkPath, createdAt: '2026-01-01T00:00:00.000Z' }],
      'proj-a',
    );

    const result = await runRemove(projectA, { yes: true });

    expect(result.unregisteredFromRegistry).toBe(true);
    expect(readRegistry().projects).toEqual([]);
  });

  it('dry-run → 注册表不动', async () => {
    const result = await runRemove(projectA, { yes: true, dryRun: true });

    expect(result.unregisteredFromRegistry).toBe(false);
    expect(existsSync(path.join(projectA, '.polaris'))).toBe(true);
    expect(readRegistry().projects.map((p) => p.id)).toEqual(['proj-a', 'proj-b']);
  });

  it('未登记项目 → 幂等不报错，注册表原样', async () => {
    const outsider = path.join(root, 'outsider');
    await mkdir(path.join(outsider, '.polaris'), { recursive: true });
    await writeFile(path.join(outsider, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');

    const result = await runRemove(outsider, { yes: true });

    expect(result.unregisteredFromRegistry).toBe(false);
    expect(readRegistry().projects.map((p) => p.id)).toEqual(['proj-a', 'proj-b']);
  });

  describe('unregisterProject（managed-projects 单元）', () => {
    it('未登记路径 → not-registered 幂等', () => {
      expect(unregisterProject({ path: path.join(root, 'nope') }).status).toBe('not-registered');
      expect(readRegistry().projects).toHaveLength(2);
    });

    it('移除 default 项目 → default 顺延到剩余首项', () => {
      expect(unregisterProject({ path: projectA }).status).toBe('removed');
      const registry = readRegistry();
      expect(registry.projects.map((p) => p.id)).toEqual(['proj-b']);
      expect(registry.defaultProjectId).toBe('proj-b');
    });
  });
});
