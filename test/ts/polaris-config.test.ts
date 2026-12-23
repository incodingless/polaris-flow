/**
 * polaris-project-config 读写与归一单测。
 * 写侧（generatePolarisConfig 模板物化）见 generate-polaris-config.test.ts / init-config.test.ts。
 */
import path from 'path';
import { mkdtemp, writeFile, mkdir } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';

import {
  getConstitutionPath,
  getPolarisConfigPath,
  loadPolarisConfig,
  normalizePolarisConfig,
  resolveReviewAgentModel,
} from '../../src/core/config/polaris-project-config.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

describe('polaris-project-config', () => {
  it('loadPolarisConfig 文件不存在时返回 null', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-config-'));
    expect(await loadPolarisConfig(tmpDir)).toBeNull();
  });

  it('normalizePolarisConfig 兼容 kebab 键并回填缺省字段', () => {
    const normalized = normalizePolarisConfig({
      language: 'zh',
      'plugin-root': '.claude/skills/polaris',
      'context-compression': 'beta',
      model: { platforms: { claude: { review: 'R1', challenger: 'C1' } } },
      constitution: { path: 'custom/constitution.md', required: true },
    });
    expect(normalized.plugin_root).toBe('.claude/skills/polaris');
    expect(normalized.context_compression).toBe('beta');
    expect(String(normalized.create_time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(getConstitutionPath(normalized)).toBe('custom/constitution.md');
  });

  it('loadPolarisConfig 可读 kebab 文件', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-config-'));
    const configPath = getPolarisConfigPath(tmpDir);
    await mkdir(path.dirname(configPath), { recursive: true });
    await writeFile(
      configPath,
      [
        'language: "zh"',
        'plugin-root: ".claude/skills/polaris"',
        'model:',
        '  platforms:',
        '    claude:',
        '      review: DeepSeek',
        '      challenger: GLM',
        'constitution:',
        '  path: openspec/memory/constitution.md',
        '',
      ].join('\n'),
      'utf-8',
    );

    const loaded = await loadPolarisConfig(tmpDir);
    expect(loaded?.plugin_root).toBe('.claude/skills/polaris');
    expect(resolveReviewAgentModel(loaded, 'claude')).toBe('GLM');
  });

  it('resolveReviewAgentModel 优先级正确（challenger → review → inherit，纯平台层）', () => {
    const base = { language: 'zh' } as never;
    // challenger 命中
    expect(
      resolveReviewAgentModel(
        { ...base, model: { platforms: { claude: { challenger: 'B', review: 'C' } } } } as never,
        'claude',
      ),
    ).toBe('B');
    // 仅 review
    expect(
      resolveReviewAgentModel({ ...base, model: { platforms: { claude: { review: 'C' } } } } as never, 'claude'),
    ).toBe('C');
    // 都未声明 → inherit
    expect(
      resolveReviewAgentModel({ ...base, model: { platforms: {} } } as never, 'claude'),
    ).toBe('inherit');
    // config 缺失 → inherit
    expect(resolveReviewAgentModel(null, 'claude')).toBe('inherit');
  });
});
