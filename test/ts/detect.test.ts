/**
 * hasSkills / openspecInstalledAnywhere / detectPlatforms 组件探测单测。
 */
import path from 'path';
import os from 'os';
import { mkdir, rm, writeFile } from 'fs/promises';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import {
  detectPlatforms,
  hasSkills,
  openspecInstalledAnywhere,
} from '../../src/core/platform/detect.js';

describe('hasSkills', () => {
  const projectRoot = path.join(process.cwd(), '.tmp-detect-test');

  beforeEach(async () => {
    // 先清残留再建：上一次被中断的运行可能跳过 afterEach，留下带 marker 的目录污染本次断言
    await rm(projectRoot, { recursive: true, force: true });
    await mkdir(projectRoot, { recursive: true });
  });

  afterEach(async () => {
    await rm(projectRoot, { recursive: true, force: true });
  });

  it('project scope 仅在项目 .trae/skills 内有 Superpowers 时返回 true', async () => {
    const skillsDir = path.join(projectRoot, '.trae', 'skills');
    await mkdir(skillsDir, { recursive: true });

    expect(await hasSkills(skillsDir, 'superpowers')).toBe(false);

    await mkdir(path.join(skillsDir, 'brainstorming'), { recursive: true });
    expect(await hasSkills(skillsDir, 'superpowers')).toBe(true);
  });

  it('识别 polaris 与 polaris-* 为已安装 polaris（兼容 polaris-flow*）', async () => {
    const claudeSkills = path.join(projectRoot, '.claude', 'skills');
    await mkdir(path.join(claudeSkills, 'polaris'), { recursive: true });
    expect(await hasSkills(claudeSkills, 'polaris')).toBe(true);

    const traeSkills = path.join(projectRoot, '.trae', 'skills');
    await mkdir(path.join(traeSkills, 'polaris-coding-specify'), { recursive: true });
    expect(await hasSkills(traeSkills, 'polaris')).toBe(true);

    const legacy = path.join(projectRoot, '.legacy', 'skills');
    await mkdir(path.join(legacy, 'polaris-flow'), { recursive: true });
    expect(await hasSkills(legacy, 'polaris')).toBe(true);
  });
});

describe('openspecInstalledAnywhere', () => {
  const projectRoot = path.join(process.cwd(), '.tmp-detect-openspec-test');

  beforeEach(async () => {
    await rm(projectRoot, { recursive: true, force: true });
    await mkdir(projectRoot, { recursive: true });
  });

  afterEach(async () => {
    await rm(projectRoot, { recursive: true, force: true });
  });

  it('空安装根返回 false', async () => {
    expect(await openspecInstalledAnywhere(projectRoot, 'project')).toBe(false);
  });

  it('技能装在任一平台目录即返回 true（跨平台兜底，防漏检无声重跑 init）', async () => {
    const traeSkills = path.join(projectRoot, '.trae', 'skills');
    await mkdir(path.join(traeSkills, 'openspec-propose'), { recursive: true });
    expect(await openspecInstalledAnywhere(projectRoot, 'project')).toBe(true);
  });

  it('根下 openspec/ 数据目录（原生 init 产物）返回 true', async () => {
    await mkdir(path.join(projectRoot, 'openspec'), { recursive: true });
    expect(await openspecInstalledAnywhere(projectRoot, 'project')).toBe(true);
  });

  it('非 openspec- 前缀的技能不误判', async () => {
    const claudeSkills = path.join(projectRoot, '.claude', 'skills');
    await mkdir(path.join(claudeSkills, 'polaris'), { recursive: true });
    expect(await openspecInstalledAnywhere(projectRoot, 'project')).toBe(false);
  });

  it('global scope 探测主目录下任一平台 skills 目录', async () => {
    const spy = vi.spyOn(os, 'homedir').mockReturnValue(projectRoot);
    try {
      await mkdir(path.join(projectRoot, '.qoder', 'skills', 'openspec-verify'), {
        recursive: true,
      });
      expect(await openspecInstalledAnywhere(projectRoot, 'global')).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('detectPlatforms', () => {
  let projectRoot: string;
  let fakeHome: string;

  beforeEach(async () => {
    const { mkdtemp } = await import('fs/promises');
    projectRoot = await mkdtemp(path.join(os.tmpdir(), 'polaris-detect-proj-'));
    fakeHome = await mkdtemp(path.join(os.tmpdir(), 'polaris-detect-home-'));
    vi.spyOn(os, 'homedir').mockReturnValue(fakeHome);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(projectRoot, { recursive: true, force: true });
    await rm(fakeHome, { recursive: true, force: true });
  });

  it('项目内已有 .claude 时探测到 claude', async () => {
    await mkdir(path.join(projectRoot, '.claude'), { recursive: true });
    const detected = await detectPlatforms(projectRoot);
    expect(detected.has('claude')).toBe(true);
    expect(detected.has('cursor')).toBe(false);
  });

  it('主目录存在 .cursor 时探测到 cursor（相对 detectionPaths）', async () => {
    await mkdir(path.join(fakeHome, '.cursor'), { recursive: true });
    const detected = await detectPlatforms(projectRoot);
    expect(detected.has('cursor')).toBe(true);
    expect(detected.has('claude')).toBe(false);
  });

  it('主目录 .trae / .trae-cn 分别探测', async () => {
    await mkdir(path.join(fakeHome, '.trae'), { recursive: true });
    await mkdir(path.join(fakeHome, '.trae-cn'), { recursive: true });
    const detected = await detectPlatforms(projectRoot);
    expect(detected.has('trae')).toBe(true);
    expect(detected.has('trae-cn')).toBe(true);
  });

  it('空主目录且无项目上下文时不探测到任何平台', async () => {
    const detected = await detectPlatforms(projectRoot);
    expect(detected.size).toBe(0);
  });

  it('不把绝对路径错误拼到 projectPath 下', async () => {
    await writeFile(path.join(projectRoot, 'Users'), 'nope');
    const detected = await detectPlatforms(projectRoot);
    expect(detected.size).toBe(0);
  });
});
