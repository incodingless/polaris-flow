/**
 * install-layout 路径映射单测：覆盖 nested / flat 布局下的目标路径。
 */
import { describe, expect, it } from 'vitest';

import { PLATFORMS } from '../../src/core/platform/platforms.js';
import {
  getPluginRootRel,
  getTopLevelSkillName,
  isPackageCommonAsset,
  parseSkillAssetPath,
  resolveAgentInstallDest,
  resolveInstallDest,
  shouldSkipAsset,
} from '../../src/core/assets/layout.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;

describe('install-layout', () => {
  it('getPluginRootRel 两种 layout 均为 skills/polaris', () => {
    expect(getPluginRootRel(claude, 'project')).toBe('.claude/skills/polaris');
    expect(getPluginRootRel(trae, 'project')).toBe('.trae/skills/polaris');
  });

  it('shouldSkipAsset 跳过 backup / requirements-engineering', () => {
    expect(shouldSkipAsset('skills/backup/prd-draft-v0.1/SKILL.md')).toBe(true);
    expect(shouldSkipAsset('skills/requirements-engineering/prd-draft/SKILL.md')).toBe(true);
    expect(shouldSkipAsset('skills/coding/specify/SKILL.md')).toBe(false);
  });

  it('isPackageCommonAsset 识别公共内容', () => {
    expect(isPackageCommonAsset('adapters/hook-registration.md')).toBe(true);
    expect(isPackageCommonAsset('policies/decision-point.md')).toBe(true);
    expect(isPackageCommonAsset('templates/intention-template.md')).toBe(true);
    expect(isPackageCommonAsset('hooks/session-start.mjs')).toBe(true);
    expect(isPackageCommonAsset('scripts/get-language-name.mjs')).toBe(true);
    expect(isPackageCommonAsset('skills/hard-stops.md')).toBe(true);
    expect(isPackageCommonAsset('skills/coding/specify/SKILL.md')).toBe(false);
  });

  it('parseSkillAssetPath / getTopLevelSkillName 解析族与叶技能', () => {
    expect(parseSkillAssetPath('coding/specify/SKILL.md')).toEqual({
      family: 'coding',
      skill: 'specify',
      underSkill: 'SKILL.md',
    });
    expect(parseSkillAssetPath('subagent-probe/SKILL.md')).toEqual({
      family: null,
      skill: 'subagent-probe',
      underSkill: 'SKILL.md',
    });
    expect(getTopLevelSkillName('skills/coding/specify/SKILL.md')).toBe('specify');
    expect(getTopLevelSkillName('skills/hard-stops.md')).toBeNull();
  });

  it('nested：族技能进入 polaris/<family>/<skill>', () => {
    expect(resolveInstallDest('skills/coding/specify/SKILL.md', claude)).toBe(
      '.claude/skills/polaris/coding/specify/SKILL.md',
    );
    expect(resolveInstallDest('skills/prd/discovery/SKILL.md', claude)).toBe(
      '.claude/skills/polaris/prd/discovery/SKILL.md',
    );
    expect(resolveInstallDest('skills/subagent-probe/SKILL.md', claude)).toBe(
      '.claude/skills/polaris/subagent-probe/SKILL.md',
    );
    expect(resolveInstallDest('adapters/command-registration.md', claude)).toBe(
      '.claude/skills/polaris/adapters/command-registration.md',
    );
    expect(resolveInstallDest('hooks/session-start.mjs', claude)).toBe(
      '.claude/skills/polaris/hooks/session-start.mjs',
    );
    expect(resolveInstallDest('scripts/workflow-entry.mjs', claude)).toBe(
      '.claude/skills/polaris/scripts/workflow-entry.mjs',
    );
    expect(resolveInstallDest('scripts/task-state-entry.mjs', claude)).toBe(
      '.claude/skills/polaris/scripts/task-state-entry.mjs',
    );
    expect(resolveInstallDest('skills/hard-stops.md', claude)).toBe(
      '.claude/skills/polaris/hard-stops.md',
    );
  });

  it('flat：叶技能扁平为 polaris-<family>-<skill>，公共内容仍在 plugin_root', () => {
    expect(resolveInstallDest('skills/coding/specify/SKILL.md', trae)).toBe(
      '.trae/skills/polaris-coding-specify/SKILL.md',
    );
    expect(resolveInstallDest('skills/coding/verify/policies/constitution-audit.md', trae)).toBe(
      '.trae/skills/polaris-coding-verify/policies/constitution-audit.md',
    );
    expect(resolveInstallDest('skills/prd/discovery/SKILL.md', trae)).toBe(
      '.trae/skills/polaris-prd-discovery/SKILL.md',
    );
    expect(resolveInstallDest('adapters/hook-registration.md', trae)).toBe(
      '.trae/skills/polaris/adapters/hook-registration.md',
    );
    expect(resolveInstallDest('skills/hard-stops.md', trae)).toBe(
      '.trae/skills/polaris/hard-stops.md',
    );
  });

  it('resolveInstallDest 对 backup 返回 null', () => {
    expect(resolveInstallDest('skills/backup/prd-draft-v0.1/SKILL.md', claude)).toBeNull();
  });

  it('resolveAgentInstallDest 落到平台 agents 目录', () => {
    expect(resolveAgentInstallDest('tasks-review-agent.md', claude)).toBe(
      '.claude/agents/tasks-review-agent.md',
    );
    expect(resolveAgentInstallDest('openspec-ov-review-agent', trae)).toBe(
      '.trae/agents/openspec-ov-review-agent.md',
    );
  });
});
