/**
 * install-layout 单测：manifest target 语法解析 + 布局相关的路径助手。
 * （原 resolveInstallDest / isPackageCommonAsset / shouldSkipAsset 随声明式 target 机制移除，
 *   目录分发路径由 target 驱动，见 skills-install.test.ts 的落盘断言。）
 */
import { describe, expect, it } from 'vitest';

import { PLATFORMS } from '../../src/core/platform/platforms.js';
import { parseSkillAssetPath, resolveAgentInstallDest } from '../../src/core/assets/layout.js';
import { parseDirTarget, skillKeyFromRouteTarget } from '../../src/core/assets/manifest.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;

describe('manifest target 语法', () => {
  it('parseDirTarget 识别五种目标', () => {
    expect(parseDirTarget('skills')).toEqual({ kind: 'skills-tree' });
    expect(parseDirTarget('skills/polaris/adapters')).toEqual({
      kind: 'plugin-root',
      rest: 'adapters',
    });
    expect(parseDirTarget('skills/polaris')).toEqual({ kind: 'plugin-root', rest: '' });
    expect(parseDirTarget('skills/{$SKILL$}/policies')).toEqual({
      kind: 'per-skill',
      sub: 'policies',
    });
    expect(parseDirTarget('skills/{$SKILL$}')).toEqual({ kind: 'per-skill', sub: '' });
    expect(parseDirTarget('agents')).toEqual({ kind: 'dedicated', name: 'agents' });
    expect(parseDirTarget('commands')).toEqual({ kind: 'dedicated', name: 'commands' });
    expect(parseDirTarget('$PROGRAM$')).toEqual({ kind: 'program' });
  });

  it('parseDirTarget 容忍空白与反斜杠，未知模式抛错', () => {
    expect(parseDirTarget(' skills/polaris/adapters ')).toEqual({
      kind: 'plugin-root',
      rest: 'adapters',
    });
    expect(() => parseDirTarget('templates/foo')).toThrow(/无法识别的 manifest target/);
    expect(() => parseDirTarget('skills/polar')).toThrow(/无法识别的 manifest target/);
  });

  it('skillKeyFromRouteTarget 剥离 skills/ 锚点前缀', () => {
    expect(skillKeyFromRouteTarget('skills/coding/build')).toBe('coding/build');
    expect(skillKeyFromRouteTarget('skills/constitution')).toBe('constitution');
  });
});

describe('install-layout', () => {
  it('parseSkillAssetPath 解析族与叶技能', () => {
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
    expect(parseSkillAssetPath('hard-stops.md')).toBeNull();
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
