/**
 * AGENTS.md 的 CodeGraph 代码检索规则保障：确保项目根 AGENTS.md 存在且含
 * `assets/shared/context/CODE_GRAPH_RULE.md` 声明的代码检索规则（codegraph 启用提示词）。
 *
 * 语义（不询问）：
 * - AGENTS.md 不存在 → 直接创建，内容为规则原文；
 * - 已存在但未含规则 → 在文件末尾追加规则原文（不覆盖用户已有内容）；
 * - 已含规则 → 跳过（幂等，防止重跑 init 重复追加）。
 */
import fs from 'fs/promises';
import path from 'path';

import { getSharedDir } from '../../assets/manifest.js';

/** 代码检索规则模板源：`assets/shared/context/CODE_GRAPH_RULE.md` */
export function defaultCodegraphRulePath(): string {
  return path.join(getSharedDir(), 'context', 'CODE_GRAPH_RULE.md');
}

/** 规则保障结果：created=新建文件 / appended=末尾追加 / already=已含规则 / source-missing=模板缺失 */
export type AgentsMdRuleStatus = 'created' | 'appended' | 'already' | 'source-missing';

export type AgentsMdRuleResult = {
  path: string;
  status: AgentsMdRuleStatus;
};

/**
 * 确保项目根 AGENTS.md 含 CodeGraph 代码检索规则。
 * @param projectPath 项目根目录
 * @param rulePath 规则模板源（缺省 assets/shared/context/CODE_GRAPH_RULE.md，测试可注入）
 */
export async function ensureAgentsMdCodegraphRule(
  projectPath: string,
  rulePath: string = defaultCodegraphRulePath(),
): Promise<AgentsMdRuleResult> {
  const agentsMdPath = path.join(projectPath, 'AGENTS.md');

  const rule = await fs.readFile(rulePath, 'utf-8').catch(() => null);
  if (rule === null) {
    return { path: agentsMdPath, status: 'source-missing' };
  }
  const ruleText = rule.trim();

  const existing = await fs.readFile(agentsMdPath, 'utf-8').catch(() => null);
  if (existing === null) {
    await fs.writeFile(agentsMdPath, `${ruleText}\n`, 'utf-8');
    return { path: agentsMdPath, status: 'created' };
  }

  // 幂等：规则原文已在文件中则跳过，重跑 init 不产生重复段落
  if (existing.includes(ruleText)) {
    return { path: agentsMdPath, status: 'already' };
  }

  // 追加：保留用户已有内容，规则以空行分隔置于文件末尾
  await fs.writeFile(agentsMdPath, `${existing.replace(/\s+$/, '')}\n\n${ruleText}\n`, 'utf-8');
  return { path: agentsMdPath, status: 'appended' };
}
