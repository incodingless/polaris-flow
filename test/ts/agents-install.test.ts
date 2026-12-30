/**
 * agent 工具翻译（统一工具名 → 宿主白名单写法）与安装时 frontmatter 改写单测。
 */
import path from 'path';
import { mkdtemp, mkdir, readFile, writeFile } from 'fs/promises';
import os from 'os';
import { describe, expect, it, vi } from 'vitest';

import { copyPolarisAgents, rewriteAgentFrontmatter } from '../../src/core/platform/agents.js';
import { mapAgentTools } from '../../src/core/platform/tools.js';
import { installPolarisForPlatform } from '../../src/core/lifecycle/install/index.js';
import { readAssets } from '../../src/core/assets/manifest.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';
import { getPolarisConfigPath } from '../../src/core/config/polaris-paths.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const cursor = PLATFORMS.find((p) => p.id === 'cursor')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;
const traeCn = PLATFORMS.find((p) => p.id === 'trae-cn')!;

// installPolarisForPlatform 会拷贝全部资产（约 200+ 文件），单测需放宽默认 5s 超时
const INSTALL_TIMEOUT = 60_000;

describe('mapAgentTools', () => {
  it('claude：read_file→read，grep→grep（保序去重后按字母排序）', () => {
    expect(mapAgentTools({ platformId: 'claude' }, 'read_file, grep, glob')).toEqual({
      tools: 'glob, grep, read',
      dropped: [],
    });
  });

  it('cursor：保持 PascalCase 名', () => {
    expect(mapAgentTools({ platformId: cursor.id }, 'read_file, grep, glob').tools).toBe(
      'Glob, Grep, Read',
    );
  });

  it('trae / trae-cn：已知工具名保持，两平台结果一致', () => {
    expect(mapAgentTools({ platformId: trae.id }, 'read_file, grep, glob').tools).toBe(
      'Glob, Grep, Read',
    );
    expect(mapAgentTools({ platformId: traeCn.id }, 'read_file, grep, glob').tools).toBe(
      'Glob, Grep, Read',
    );
  });

  it('源名不是统一工具名（如宿主名 Read）→ 抛错，不再静默丢弃', () => {
    expect(() => mapAgentTools({ platformId: 'trae' }, 'Read, Grep, Glob')).toThrow(
      /"Read" 不是 Polaris 统一工具名/,
    );
  });

  it('宿主没登记的统一工具 → 显式进 dropped', () => {
    for (const id of ['claude', 'cursor', 'trae', 'trae-cn']) {
      expect(
        mapAgentTools({ platformId: id }, 'read_file, search_codebase, list_dir').dropped,
      ).toEqual(['search_codebase', 'list_dir']);
    }
  });

  it('qoder：全部丢弃，tools 为空串', () => {
    expect(mapAgentTools({ platformId: 'qoder' }, 'read_file, write_file')).toEqual({
      tools: '',
      dropped: ['read_file', 'write_file'],
    });
  });
});

describe('rewriteAgentFrontmatter', () => {
  it('只替换 tools / model 行', () => {
    const raw = `---
name: x
tools: Read, Glob
model: DeepSeek-V4-Flash
enabled: true
---

body uses Read still
`;
    const out = rewriteAgentFrontmatter(raw, 'Read, Glob', 'inherit');
    expect(out).toContain('tools: Read, Glob');
    expect(out).toContain('model: inherit');
    expect(out).toContain('body uses Read still');
  });
});

describe('copyPolarisAgents / installPolarisForPlatform agent rewrite', () => {
  it(
    'claude 落盘：tools 映射 + model 来自 platforms.claude.review',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-claude-'));
      await mkdir(path.join(tmpDir, '.polaris'), { recursive: true });
      await writeFile(
        getPolarisConfigPath(tmpDir),
        [
          'language: zh',
          'model:',
          '  platforms:',
          '    claude:',
          '      review: Test-Review-Model',
          '',
        ].join('\n'),
        'utf-8',
      );

      const result = await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');
      expect(result.agents.copied).toBeGreaterThan(0);

      const text = await readFile(
        path.join(tmpDir, '.claude/agents/openspec-artifact-review-agent.md'),
        'utf-8',
      );
      expect(text).toMatch(/^model: Test-Review-Model$/m);
      // 评审 agent 源声明 read_file / write_file / search_codebase / grep / glob / list_dir：
      // search_codebase / list_dir 在 claude 未登记 → 丢弃；其余译成白名单写法
      expect(text).toMatch(/^tools: glob, grep, read, write$/m);
      expect(text).not.toMatch(/^tools:.*search/m);
    },
  );

  it(
    'trae-cn：落盘到 contextDir agents，占位符按角色解析（review→review、ov→challenger）',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-trae-cn-'));
      await mkdir(path.join(tmpDir, '.polaris'), { recursive: true });
      await writeFile(
        getPolarisConfigPath(tmpDir),
        [
          'language: zh',
          'model:',
          '  platforms:',
          '    trae-cn:',
          '      review: Review-Only-Model',
          '      challenger: Challenger-Model',
          '',
        ].join('\n'),
        'utf-8',
      );

      const result = await installPolarisForPlatform(tmpDir, traeCn, true, 'zh', 'project');
      expect(result.agents.copied).toBeGreaterThan(0);

      const text = await readFile(
        path.join(tmpDir, '.trae/agents/openspec-ov-review-agent.md'),
        'utf-8',
      );
      // ov-review 源占位符 = {{MODEL:challenger}} → 展开为 challenger 槽，而非 review
      expect(text).toMatch(/^model: Challenger-Model$/m);
      expect(text).toMatch(/^tools: Glob, Grep, Read, Write$/m);

      const generate = await readFile(
        path.join(tmpDir, '.trae/agents/openspec-artifact-generate-agent.md'),
        'utf-8',
      );
      expect(generate).toMatch(/^tools: Bash, Edit, Glob, Grep, Read, Write$/m);
    },
  );

  it(
    '平台未声明该槽位时落 inherit，而非跨平台默认模型名',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-inherit-'));
      await mkdir(path.join(tmpDir, '.polaris'), { recursive: true });
      await writeFile(
        getPolarisConfigPath(tmpDir),
        [
          'language: zh',
          'model:',
          '  platforms:',
          '    trae-cn:',
          '      propose: Propose-Model',
          '',
        ].join('\n'),
        'utf-8',
      );

      await installPolarisForPlatform(tmpDir, traeCn, true, 'zh', 'project');

      // generate 源占位符 = {{MODEL:propose}} → 命中 platforms.trae-cn.propose
      const generate = await readFile(
        path.join(tmpDir, '.trae/agents/openspec-artifact-generate-agent.md'),
        'utf-8',
      );
      expect(generate).toMatch(/^model: Propose-Model$/m);

      // ov-review 源占位符 = {{MODEL:challenger}} → trae-cn 未声明 challenger → inherit
      const ovReview = await readFile(
        path.join(tmpDir, '.trae/agents/openspec-ov-review-agent.md'),
        'utf-8',
      );
      expect(ovReview).toMatch(/^model: inherit$/m);
    },
  );

  it(
    '不同平台声明按各自 id 解析，互不影响（覆盖层优先）',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-per-platform-'));
      await mkdir(path.join(tmpDir, '.polaris'), { recursive: true });
      await writeFile(
        getPolarisConfigPath(tmpDir),
        [
          'language: zh',
          'model:',
          '  platforms:',
          '    claude:',
          '      review: Claude-Review',
          '    trae-cn:',
          '      review: TraeCn-Review',
          '',
        ].join('\n'),
        'utf-8',
      );

      // 分别装到两个平台，各自解析出自己的 review 模型
      await installPolarisForPlatform(tmpDir, traeCn, true, 'zh', 'project');
      await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');

      const traeReview = await readFile(
        path.join(tmpDir, '.trae/agents/openspec-artifact-review-agent.md'),
        'utf-8',
      );
      expect(traeReview).toMatch(/^model: TraeCn-Review$/m);

      const claudeReview = await readFile(
        path.join(tmpDir, '.claude/agents/openspec-artifact-review-agent.md'),
        'utf-8',
      );
      expect(claudeReview).toMatch(/^model: Claude-Review$/m);
    },
  );

  it('宿主未登记的统一工具被丢弃时会告警，指名 agent 与工具', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-warn-'));
      const asset = await readAssets('zh');
      await copyPolarisAgents(tmpDir, path.join(tmpDir, '.trae', 'agents'), true, asset, trae);
      const messages = warn.mock.calls.map((call) => String(call[0]));
      expect(
        messages.some(
          (m) => m.includes('tasks-review-agent') && m.includes('search_codebase, list_dir'),
        ),
      ).toBe(true);
      expect(messages.some((m) => m.includes('openspec-artifact-generate-agent'))).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });

  it('overwrite=false 时跳过已存在 agent', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-agents-skip-'));
    const agentsDir = path.join(tmpDir, '.claude', 'agents');
    await mkdir(agentsDir, { recursive: true });
    await writeFile(path.join(agentsDir, 'openspec-artifact-review-agent.md'), 'stale\n', 'utf-8');

    const asset = await readAssets('zh');
    const stats = await copyPolarisAgents(tmpDir, agentsDir, false, asset, claude);
    expect(stats.skipped).toBeGreaterThan(0);

    const text = await readFile(path.join(agentsDir, 'openspec-artifact-review-agent.md'), 'utf-8');
    expect(text).toBe('stale\n');
  });
});
