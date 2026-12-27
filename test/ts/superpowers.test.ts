/**
 * Superpowers npx 回退命令与已装探测：agent 必须用平台 id；
 * marker 命中口径供「已装即跳过重装」分支使用。
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  buildSuperpowersInstallCommand,
  superpowersInstalledPlatformIds,
} from '../../src/core/integrations/superpowers.js';
import { acquireDependency } from '../../src/core/deps/install-dependency.js';
import { requireDependency, SUPERPOWERS_MARKERS } from '../../src/core/deps/registry.js';
import type { InstallChannelConfig } from '../../src/core/deps/channels.js';
import { PLATFORMS, getPlatformSkillsDir } from '../../src/core/platform/platforms.js';

describe('superpowers npx fallback', () => {
  it('buildSuperpowersInstallCommand includes trae agent for project scope', () => {
    const { command, args } = buildSuperpowersInstallCommand('project', ['trae']);
    expect(command).toMatch(/npx/);
    expect(args).toContain('skills');
    expect(args).toContain('add');
    expect(args).toContain('obra/superpowers');
    expect(args).toContain('--agent');
    expect(args).toContain('trae');
    expect(args).not.toContain('Trae');
    expect(args).not.toContain('-g');
  });

  it('buildSuperpowersInstallCommand uses trae-cn id not Trae-CN display name', () => {
    const { args } = buildSuperpowersInstallCommand('project', ['trae-cn']);
    expect(args).toContain('--agent');
    expect(args).toContain('trae-cn');
    expect(args).not.toContain('Trae-CN');
  });

  it('buildSuperpowersInstallCommand adds -g for global scope', () => {
    const { args } = buildSuperpowersInstallCommand('global', ['cursor']);
    expect(args).toContain('-g');
    expect(args).toContain('cursor');
  });

  it('npx 侧带 --yes 且在包名之前（否则首次运行停在 Ok to proceed 等输入）', () => {
    const { args } = buildSuperpowersInstallCommand('project', ['trae']);
    expect(args).toContain('--yes');
    expect(args.indexOf('--yes')).toBeLessThan(args.indexOf('skills'));
    // 给 skills CLI 自己的 -y 仍要保留，别把两者混成同一个
    expect(args).toContain('-y');
    expect(args[args.length - 1]).not.toBe('-y');
  });
});

/** 在临时项目根下为某平台落一个 superpowers marker 技能目录 */
function makeMarkerSkill(root: string, platformId: string): void {
  const platform = PLATFORMS.find((p) => p.id === platformId);
  if (!platform) throw new Error(`unknown platform: ${platformId}`);
  const marker = path.join(
    getPlatformSkillsDir(platform, 'project', root),
    SUPERPOWERS_MARKERS[0],
    'SKILL.md',
  );
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, '---\nname: probe\n---\n');
}

describe('superpowersInstalledPlatformIds', () => {
  it('命中 marker 技能的平台视为已装，未装平台不误报', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-sp-probe-'));
    try {
      makeMarkerSkill(root, 'trae-cn');
      const installed = await superpowersInstalledPlatformIds(root, 'project', PLATFORMS);
      expect(installed.has('trae-cn')).toBe(true);
      expect(installed.has('cursor')).toBe(false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('无任何 marker 时返回空集', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-sp-probe-empty-'));
    try {
      const installed = await superpowersInstalledPlatformIds(root, 'project', PLATFORMS);
      expect(installed.size).toBe(0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('acquireDependency superpowers skip-installed', () => {
  const channel = { localPaths: {} } as InstallChannelConfig;

  it('全部目标平台已装时不再重装，直接报告 installed（不触发 npx）', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-sp-acquire-'));
    try {
      for (const platform of PLATFORMS) {
        makeMarkerSkill(root, platform.id);
      }
      const outcome = await acquireDependency(requireDependency('superpowers'), {
        projectPath: root,
        scope: 'project',
        platforms: PLATFORMS,
        channel,
      });
      expect(outcome.status).toBe('installed');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('targetPlatformIds 全部已装时同样跳过（init 按平台动作过滤的路径）', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-sp-acquire-filtered-'));
    try {
      makeMarkerSkill(root, 'cursor');
      const outcome = await acquireDependency(
        requireDependency('superpowers'),
        { projectPath: root, scope: 'project', platforms: PLATFORMS, channel },
        { targetPlatformIds: ['cursor'] },
      );
      expect(outcome.status).toBe('installed');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
