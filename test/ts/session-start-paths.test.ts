/**
 * SessionStart 路径注入：消费 core 返回的 paths，映射为环境变量名；含能力与 probe 缓存路径。
 */
import { mkdir, mkdtemp, readFile, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import {
  formatSessionPathContext,
  toSessionRuntimeEnv,
  writeSessionSubagentProbeCache,
} from '../../src/core/hooks/session-start.js';
import type { SessionStartPaths } from '../../src/core/hooks/session-start.js';
import { getSubagentProbeCachePath } from '../../src/core/config/polaris-paths.js';

describe('SessionStart path injection mapping', () => {
  const corePaths: SessionStartPaths = {
    repoRoot: path.resolve('/tmp/proj'),
    platformId: 'trae',
    pluginRoot: path.join(path.resolve('/tmp/proj'), '.trae', 'skills', 'polaris'),
    skillsRoot: path.join(path.resolve('/tmp/proj'), '.trae', 'skills'),
    contextDir: '.trae',
    workDirs: { t1: path.resolve('/tmp/proj/.worktree/t1') },
  };

  it('toSessionRuntimeEnv 不拼接路径，只映射字段名，并附带能力与缓存路径', () => {
    const env = toSessionRuntimeEnv(corePaths);
    expect(env.REPO_ROOT).toBe(corePaths.repoRoot);
    expect(env.WORK_DIRS).toBe(JSON.stringify(corePaths.workDirs));
    expect(env.PLATFORM_ID).toBe(corePaths.platformId);
    expect(env.PLUGIN_ROOT).toBe(corePaths.pluginRoot);
    expect(env.SKILLS_ROOT).toBe(corePaths.skillsRoot);
    expect(env.SKILLS_LAYOUT).toBe('flat');
    expect(env.CONTEXT_DIR).toBe(corePaths.contextDir);
    expect(env.SUPPORTS_SUBAGENT).toBe('true');
    expect(env.PLATFORM_DEGRADATION).toBe('');
    // 询问是高频动作：工具名随会话注入，技能优先读它
    expect(env.ASK_TOOL_NAME).toBe('AskUserQuestion');
    expect(env.SUBAGENT_PROBE_CACHE).toBe(getSubagentProbeCachePath(corePaths.repoRoot));
  });

  it('ASK_TOOL_NAME 取自工具映射表：登记了询问工具的宿主才有值', () => {
    const ask = (id: string) => toSessionRuntimeEnv({ ...corePaths, platformId: id }).ASK_TOOL_NAME;
    expect(ask('trae-cn')).toBe('AskUserQuestion');
    expect(ask('cursor')).toBe('AskQuestion');
    // 不提供 / 未登记 → 空串，技能改读安装时展开进正文的说明
    for (const id of ['qoder', 'claude', 'nope', '']) {
      expect(ask(id), id).toBe('');
    }
  });

  it('nested 平台（claude）注入 SKILLS_LAYOUT=nested', () => {
    const env = toSessionRuntimeEnv({ ...corePaths, platformId: 'claude' });
    expect(env.SKILLS_LAYOUT).toBe('nested');
  });

  it('未知平台 SKILLS_LAYOUT 回退 nested', () => {
    const env = toSessionRuntimeEnv({ ...corePaths, platformId: 'nope' });
    expect(env.SKILLS_LAYOUT).toBe('nested');
  });

  it('additionalContext 含 KEY=value、能力字段与缓存摘要', () => {
    const env = toSessionRuntimeEnv(corePaths);
    const text = formatSessionPathContext(env, {
      agentsCount: 2,
      agentIds: ['a', 'b'],
    });
    expect(text).toContain('PLATFORM_ID=trae');
    expect(text).toContain('PLUGIN_ROOT=');
    expect(text).toContain(`WORK_DIRS=${env.WORK_DIRS}`);
    expect(text).toContain(`SKILLS_ROOT=${env.SKILLS_ROOT}`);
    expect(text).toContain('SKILLS_LAYOUT=flat');
    expect(text).toContain('.trae');
    expect(text).toContain('skills/polaris');
    expect(text).toContain('SUPPORTS_SUBAGENT=true');
    expect(text).toContain('PLATFORM_DEGRADATION=');
    expect(text).toContain('ASK_TOOL_NAME=AskUserQuestion');
    expect(text).toContain(`SUBAGENT_PROBE_CACHE=${env.SUBAGENT_PROBE_CACHE}`);
    expect(text).toContain('subagent_agents_summary=count=2; ids=a,b');
    // expect(text).toMatch(/prefer that cache/i);
    // 路径解析规则：SKILL.md 内 ./ 引用的解析锚点
    // expect(text).toContain('Path resolution rules:');
    //  expect(text).toMatch(/resolves against that SKILL\.md's own directory/i);
    expect(text).toContain('${SKILLS_ROOT}/<skill-name>');
  });

  it('qoder 注入 inline 能力', () => {
    const env = toSessionRuntimeEnv({ ...corePaths, platformId: 'qoder' });
    expect(env.SUPPORTS_SUBAGENT).toBe('false');
    expect(env.PLATFORM_DEGRADATION).toBe('inline');
  });

  it('未知平台注入 unsupported', () => {
    const env = toSessionRuntimeEnv({ ...corePaths, platformId: 'nope' });
    expect(env.SUPPORTS_SUBAGENT).toBe('false');
    expect(env.PLATFORM_DEGRADATION).toBe('unsupported');
  });
});

describe('writeSessionSubagentProbeCache', () => {
  it('落盘 JSON 含 probe 同构字段', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'polaris-ss-'));
    await mkdir(path.join(repo, '.agents'), { recursive: true });
    await writeFile(path.join(repo, '.agents', 'x.md'), '---\ndescription: X\n---\n', 'utf-8');
    const snap = await writeSessionSubagentProbeCache(repo, 'claude');
    expect(snap.agents).toHaveLength(1);
    const raw = JSON.parse(await readFile(getSubagentProbeCachePath(repo), 'utf-8'));
    expect(raw.platform).toBe('claude');
    expect(raw.agents[0].id).toBe('x');
    expect(raw.matched_agents).toHaveLength(1);
    expect(raw.subagent_id_found).toBe(false);
  });
});
