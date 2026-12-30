/**
 * AGENTS.md CodeGraph 代码检索规则保障逻辑测试（`ensureAgentsMdCodegraphRule`）。
 *
 * 覆盖：
 * - 无 AGENTS.md：直接创建，内容为规则原文；
 * - 已有 AGENTS.md：末尾空行分隔追加规则，不覆盖原有内容；
 * - 已含规则：幂等跳过，内容不变；
 * - 规则模板缺失：source-missing，不创建文件。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

import {
  ensureAgentsMdCodegraphRule,
  defaultCodegraphRulePath,
} from '../../src/core/platform/context/rule.js';

async function makeProject(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'polaris-agents-md-rule-'));
}

describe('ensureAgentsMdCodegraphRule', () => {
  let projectPath: string;
  let rulePath: string;

  beforeEach(async () => {
    projectPath = await makeProject();
    // 注入临时规则源，避免测试依赖仓库 assets 内容
    rulePath = path.join(projectPath, 'RULE.md');
    await fs.writeFile(rulePath, '## 代码检索规则\n\n- 必须优先调用 codegraph。\n', 'utf-8');
  });

  afterEach(async () => {
    await fs.rm(projectPath, { recursive: true, force: true });
  });

  it('无 AGENTS.md：直接创建，内容为规则原文', async () => {
    const result = await ensureAgentsMdCodegraphRule(projectPath, rulePath);

    expect(result.status).toBe('created');
    const content = await fs.readFile(path.join(projectPath, 'AGENTS.md'), 'utf-8');
    expect(content).toBe('## 代码检索规则\n\n- 必须优先调用 codegraph。\n');
  });

  it('已有 AGENTS.md：末尾空行分隔追加规则，保留原内容', async () => {
    const agentsMdPath = path.join(projectPath, 'AGENTS.md');
    await fs.writeFile(agentsMdPath, '# 我的项目\n\n自定义约定。\n', 'utf-8');

    const result = await ensureAgentsMdCodegraphRule(projectPath, rulePath);

    expect(result.status).toBe('appended');
    const content = await fs.readFile(agentsMdPath, 'utf-8');
    expect(content).toBe(
      '# 我的项目\n\n自定义约定。\n\n## 代码检索规则\n\n- 必须优先调用 codegraph。\n',
    );
  });

  it('已含规则：幂等跳过，内容不变', async () => {
    const agentsMdPath = path.join(projectPath, 'AGENTS.md');
    const withRule = '## 代码检索规则\n\n- 必须优先调用 codegraph。\n';
    await fs.writeFile(agentsMdPath, withRule, 'utf-8');

    const result = await ensureAgentsMdCodegraphRule(projectPath, rulePath);

    expect(result.status).toBe('already');
    expect(await fs.readFile(agentsMdPath, 'utf-8')).toBe(withRule);
  });

  it('重跑 init（appended 后再跑）：幂等跳过', async () => {
    const agentsMdPath = path.join(projectPath, 'AGENTS.md');
    await fs.writeFile(agentsMdPath, '# 项目\n', 'utf-8');
    await ensureAgentsMdCodegraphRule(projectPath, rulePath);
    const afterFirst = await fs.readFile(agentsMdPath, 'utf-8');

    const result = await ensureAgentsMdCodegraphRule(projectPath, rulePath);

    expect(result.status).toBe('already');
    expect(await fs.readFile(agentsMdPath, 'utf-8')).toBe(afterFirst);
  });

  it('规则模板缺失：source-missing，不创建文件', async () => {
    const result = await ensureAgentsMdCodegraphRule(
      projectPath,
      path.join(projectPath, 'no-such.md'),
    );

    expect(result.status).toBe('source-missing');
    await expect(fs.access(path.join(projectPath, 'AGENTS.md'))).rejects.toThrow();
  });

  it('缺省规则路径指向 assets/shared/context/CODE_GRAPH_RULE.md', () => {
    expect(defaultCodegraphRulePath()).toContain(
      path.join('assets', 'shared', 'context', 'CODE_GRAPH_RULE.md'),
    );
  });
});
