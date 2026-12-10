/**
 * 统一工具注册表单测：四态解析、agent 白名单翻译、探测结果归一、安装期展开与 lint、
 * 源 agent frontmatter 只写统一工具名。
 */
import { describe, expect, it } from 'vitest';

import { readAssets } from '../../src/core/assets/manifest.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';
import {
  POLARIS_TOOLS,
  agentToolsFingerprintInput,
  describeToolNameMap,
  expandToolUsage,
  findHostToolLiterals,
  findUnknownToolPlaceholders,
  isPolarisTool,
  mapAgentTools,
  normalizeAgentToolNames,
  resolveAgentAllowlistName,
  resolveAskToolName,
  resolveToolBinding,
  toolUsageFingerprintInput,
} from '../../src/core/platform/tools.js';

const ctx = (platformId: string) => ({ platformId });

describe('resolveToolBinding', () => {
  it('每个登记的调用方式都是四态之一；延迟登记必须带 deferredVia', () => {
    const seen = new Set<string>();
    for (const platform of PLATFORMS) {
      for (const tool of POLARIS_TOOLS) {
        const binding = resolveToolBinding(ctx(platform.id), tool);
        expect(['direct', 'deferred', 'unavailable', 'unknown']).toContain(binding.invocation);
        seen.add(binding.invocation);
        if (binding.invocation === 'deferred') {
          expect(binding.deferredVia?.lookup).toBeTruthy();
          expect(binding.deferredVia?.exec).toBeTruthy();
          expect(binding.name).toBeTruthy();
        }
        if (binding.invocation === 'unknown' || binding.invocation === 'unavailable') {
          expect(binding.name).toBe('');
        }
      }
    }
    expect(seen).toEqual(new Set(['direct', 'deferred', 'unavailable', 'unknown']));
  });

  it('src 下的代码不得引用 docs/references（参考文档会更新，映射表必须内联在代码里）', async () => {
    const { readdir, readFile } = await import('node:fs/promises');
    const srcRoot = new URL('../../src/', import.meta.url);
    const files = await readdir(srcRoot, { recursive: true, encoding: 'utf-8' });
    const sources = files.filter((file) => file.endsWith('.ts'));
    expect(sources.length).toBeGreaterThan(0);
    for (const file of sources) {
      const text = await readFile(new URL(file, srcRoot), 'utf-8');
      expect(text.includes('docs/references'), `${file} 引用了 docs/references`).toBe(false);
    }
  });

  it('trae / trae-cn：同源同表，联网工具延迟调用', () => {
    for (const id of ['trae', 'trae-cn']) {
      expect(resolveToolBinding(ctx(id), 'ask_user')).toMatchObject({
        name: 'AskUserQuestion',
        invocation: 'direct',
      });
      expect(resolveToolBinding(ctx(id), 'load_skill').name).toBe('Skill');
      expect(resolveToolBinding(ctx(id), 'dispatch_subagent')).toMatchObject({
        name: 'Agent',
        invocation: 'direct',
      });
      expect(resolveToolBinding(ctx(id), 'execute_command').name).toBe('Shell');
      expect(resolveToolBinding(ctx(id), 'web_search')).toMatchObject({
        name: 'WebSearch',
        invocation: 'deferred',
        deferredVia: { lookup: 'ToolSearch', exec: 'DeferExecuteTool' },
      });
    }
  });

  it('cursor：询问是 AskQuestion、编辑是 StrReplace，Task 与联网工具延迟且机制不同于 Trae', () => {
    expect(resolveToolBinding(ctx('cursor'), 'ask_user').name).toBe('AskQuestion');
    expect(resolveToolBinding(ctx('cursor'), 'edit').name).toBe('StrReplace');
    expect(resolveToolBinding(ctx('cursor'), 'load_skill').invocation).toBe('unknown');
    expect(resolveToolBinding(ctx('cursor'), 'dispatch_subagent')).toMatchObject({
      name: 'Task',
      invocation: 'deferred',
      deferredVia: { lookup: 'GetDynamicTools', exec: 'CallDynamicTool' },
    });
  });

  it('qoder：询问与派发明确不可用；claude：未登记，整列 unknown', () => {
    expect(resolveToolBinding(ctx('qoder'), 'ask_user').invocation).toBe('unavailable');
    expect(resolveToolBinding(ctx('qoder'), 'dispatch_subagent').invocation).toBe('unavailable');
    for (const tool of POLARIS_TOOLS) {
      expect(resolveToolBinding(ctx('claude'), tool).invocation).toBe('unknown');
    }
  });

  it('未纳入的宿主（WorkBuddy / CodeBuddy，D5）与未知宿主一律 unknown', () => {
    for (const id of ['workbuddy', 'codebuddy', 'not-a-host', '']) {
      expect(resolveToolBinding(ctx(id), 'ask_user').invocation).toBe('unknown');
    }
  });
});

describe('resolveAgentAllowlistName', () => {
  it('沿用值优先于调用名：Cursor 运行时是 Shell / StrReplace / AskQuestion，白名单仍写旧值', () => {
    expect(resolveAgentAllowlistName('cursor', 'execute_command')).toBe('Bash');
    expect(resolveAgentAllowlistName('cursor', 'edit')).toBe('Edit');
    expect(resolveAgentAllowlistName('cursor', 'ask_user')).toBe('AskUserQuestion');
  });

  it('没有沿用值也没有调用名 → null', () => {
    expect(resolveAgentAllowlistName('trae', 'search_codebase')).toBeNull();
    expect(resolveAgentAllowlistName('cursor', 'dispatch_subagent')).toBe('Task');
  });
});

describe('mapAgentTools', () => {
  it('源名不是统一工具名 → 抛错', () => {
    expect(() => mapAgentTools(ctx('trae'), 'read_file, Read')).toThrow(/"Read"/);
    expect(() => mapAgentTools(ctx('trae'), 'Bash')).toThrow(/"Bash"/);
  });

  it('输出保序去重后按字母排序', () => {
    expect(mapAgentTools(ctx('trae'), 'grep, read_file, grep').tools).toBe('Grep, Read');
  });

  it('指纹输入按宿主不同', () => {
    expect(agentToolsFingerprintInput('claude')).not.toEqual(agentToolsFingerprintInput('trae'));
    expect(agentToolsFingerprintInput('trae')).toEqual(agentToolsFingerprintInput('trae-cn'));
  });
});

describe('normalizeAgentToolNames', () => {
  it('把宿主名反查成统一工具名；已是统一名或认不出的原样保留', () => {
    expect(normalizeAgentToolNames('claude', ['read', 'bash', 'read_file', 'mcp__x__y'])).toEqual([
      'read_file',
      'execute_command',
      'read_file',
      'mcp__x__y',
    ]);
    expect(normalizeAgentToolNames('trae', ['Bash', 'Shell', 'Read'])).toEqual([
      'execute_command',
      'execute_command',
      'read_file',
    ]);
    expect(normalizeAgentToolNames('cursor', ['StrReplace', 'Edit'])).toEqual(['edit', 'edit']);
  });
});

describe('expandToolUsage', () => {
  it('四态各展开成一句话：直接 / 延迟 / 不可用 / 未登记', () => {
    expect(expandToolUsage('{{TOOL:ask_user}}', ctx('trae'))).toBe('`AskUserQuestion`，直接调用');
    expect(expandToolUsage('{{TOOL:ask_user}}', ctx('qoder'))).toBe('本宿主不提供，走文本降级模式');
    expect(expandToolUsage('{{TOOL:dispatch_subagent}}', ctx('qoder'))).toBe(
      '本宿主不提供，主代理 inline 执行',
    );
    expect(expandToolUsage('{{TOOL:ask_user}}', ctx('claude'))).toBe(
      '宿主未登记：按宿主自带工具清单对应，调用失败再降级',
    );
  });

  it('延迟工具带出该宿主的「先查再调」两个名字，同一份源在 Trae 与 Cursor 展开不同', () => {
    expect(expandToolUsage('{{TOOL:web_search}}', ctx('trae'))).toBe(
      '`WebSearch`，延迟工具：先用 `ToolSearch` 查到它，再用 `DeferExecuteTool` 调用',
    );
    expect(expandToolUsage('{{TOOL:dispatch_subagent}}', ctx('cursor'))).toBe(
      '`Task`，延迟工具：先用 `GetDynamicTools` 查到它，再用 `CallDynamicTool` 调用',
    );
    // Cursor 的三个异类名字
    expect(expandToolUsage('{{TOOL:ask_user}}', ctx('cursor'))).toBe('`AskQuestion`，直接调用');
    expect(expandToolUsage('{{TOOL:edit}}', ctx('cursor'))).toBe('`StrReplace`，直接调用');
  });

  it('一处文本里多个占位符全部展开；没登记信息的工具不残留占位符', () => {
    const out = expandToolUsage(
      '加载（{{TOOL:load_skill}}）；派发（{{TOOL:load_skill}}）；问（{{TOOL: ask_user }}）',
      ctx('trae'),
    );
    expect(out).toBe(
      '加载（`Skill`，直接调用）；派发（`Skill`，直接调用）；问（`AskUserQuestion`，直接调用）',
    );
    expect(out).not.toContain('{{TOOL');
  });

  it('{{TOOL_MAP}} 展开成本宿主的「宿主工具名 → 统一工具名」归一表', () => {
    const traeMap = describeToolNameMap('trae');
    expect(traeMap).toContain('`Read`→`read_file`');
    expect(traeMap).toContain('`AskUserQuestion`→`ask_user`');
    expect(traeMap).toContain('`Skill`→`load_skill`');
    // 白名单沿用值与运行时调用名都收
    expect(traeMap).toContain('`Bash`→`execute_command`');
    expect(traeMap).toContain('`Shell`→`execute_command`');
    expect(describeToolNameMap('claude')).toContain('`read`→`read_file`');
    expect(describeToolNameMap('qoder')).toBe('宿主未登记：宿主名原样输出');
    expect(expandToolUsage('表：{{TOOL_MAP}}', ctx('trae'))).toBe(`表：${traeMap}`);
  });

  it('{{TOOL:x}} 的 x 不是统一工具名 → 抛错', () => {
    expect(() => expandToolUsage('{{TOOL:nope}}', ctx('trae'))).toThrow(/不是 Polaris 统一工具名/);
  });
});

describe('安装期 lint 的两个探测函数', () => {
  it('findHostToolLiterals：命中宿主专属写法，不误伤更长的标识符与会话注入变量', () => {
    // ASK_TOOL_NAME 是会话注入的变量名，不是宿主工具名，允许出现
    expect(findHostToolLiterals('读 `ASK_TOOL_NAME` 后 `AskUserQuestion`')).toEqual([
      'AskUserQuestion',
    ]);
    expect(
      findHostToolLiterals(
        '见 `normalizeAgentToolNames`；xAskQuestion；用 Read 读、用 Task 派发；统一工具 `load_skill`',
      ),
    ).toEqual([]);
    expect(findHostToolLiterals('宿主原生 Task / AgentTool')).toEqual([
      'AgentTool',
      '宿主原生 Task',
    ]);
  });

  it('findUnknownToolPlaceholders：只报未登记的名字', () => {
    expect(findUnknownToolPlaceholders('{{TOOL:ask_user}} {{TOOL:nope}} {{TOOL:x2}}')).toEqual([
      '{{TOOL:nope}}',
      '{{TOOL:x2}}',
    ]);
    expect(findUnknownToolPlaceholders('{{TOOL_MAP}} {{TOOL:load_skill}}')).toEqual([]);
  });
});

describe('resolveAskToolName（会话注入用）', () => {
  it('与安装期展开读同一张映射表：登记了询问工具的宿主给出调用名', () => {
    expect(resolveAskToolName('trae')).toBe('AskUserQuestion');
    expect(resolveAskToolName('trae-cn')).toBe('AskUserQuestion');
    expect(resolveAskToolName('cursor')).toBe('AskQuestion');
  });

  it('宿主不提供或未登记 → 空串，技能改读安装时展开的说明', () => {
    for (const id of ['qoder', 'claude', 'workbuddy', 'nope', '']) {
      expect(resolveAskToolName(id), id).toBe('');
    }
  });
});

describe('指纹输入', () => {
  it('skills / commands 的指纹输入随宿主不同（映射表或文案一变，指纹就变）', () => {
    expect(toolUsageFingerprintInput('trae')).not.toBe(toolUsageFingerprintInput('cursor'));
    expect(toolUsageFingerprintInput('trae')).toBe(toolUsageFingerprintInput('trae-cn'));
    expect(toolUsageFingerprintInput('trae')).toContain('`AskUserQuestion`，直接调用');
  });
});

describe('agent 源文件 frontmatter', () => {
  it('tools 行只写 Polaris 统一工具名', async () => {
    const assets = await readAssets('zh');
    const agentFiles = assets.langDirAssets
      .filter((asset) => asset.dir === 'agents')
      .flatMap((asset) => asset.files);
    expect(agentFiles.length).toBeGreaterThan(0);
    for (const file of agentFiles) {
      const raw = await import('node:fs/promises').then((fs) =>
        fs.readFile(file.fullPath, 'utf-8'),
      );
      const toolsLine = raw.match(/^tools:\s*(.*)$/m)?.[1] ?? '';
      expect(toolsLine.trim().length).toBeGreaterThan(0);
      for (const name of toolsLine.split(',').map((part) => part.trim())) {
        expect(isPolarisTool(name), `${file.shortPath}: "${name}"`).toBe(true);
      }
    }
  });
});
