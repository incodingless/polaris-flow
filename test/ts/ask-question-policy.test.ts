/**
 * 询问策略契约测试。
 *
 * 守住 policies/ask-question-react.md 与 policies/decision-point.md 的两条降级纪律：
 * 注册表命中时必须先发出真实调用、失败后才降级，且降级须写明触发原因；
 * 条件依赖的子问题必须分两轮询问。
 */
import path from 'path';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

const askPolicyPath = 'assets/zh/policies/ask-question-react.md';
const decisionPolicyPath = 'assets/zh/policies/decision-point.md';
const flowCommandPath = 'assets/zh/commands/flow.md';

/** 读取仓库内文本资产。 */
async function readAsset(relativePath: string): Promise<string> {
  return readFile(path.join(projectRoot, relativePath), 'utf8');
}

describe('询问策略降级纪律', () => {
  it('ask-question-react：注册表命中时不得凭预判降级，须先发出真实调用', async () => {
    const policy = await readAsset(askPolicyPath);

    expect(policy).toContain('**先发出一次真实调用**');
    expect(policy).toContain('不得凭「本会话大概没有这个工具」');
    expect(policy).toContain('未发出调用不得降级');
    // 旧的「无询问工具 → 直接降级」自判分支必须移除
    expect(policy).not.toMatch(/\| 无询问工具 \|/);
  });

  it('ask-question-react：降级只认「已调用且失败」与「选项超限」两种触发', async () => {
    const policy = await readAsset(askPolicyPath);
    const start = policy.indexOf('### 失败 / 超限降级');
    const end = policy.indexOf('#### 文本降级模式格式', start);

    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const degrade = policy.slice(start, end);

    expect(degrade).toContain('**且仅限这些情况**');
    expect(degrade).toContain('**已发出调用且失败**');
    expect(degrade).toContain('**有效选项 > 4，或总选项数（含「其他」）> 5**');
    expect(degrade).toContain('未发出调用就降级 = 违规');
  });

  it('ask-question-react：降级必须先写明触发原因并附错误原文', async () => {
    const policy = await readAsset(askPolicyPath);

    expect(policy).toContain('**先写明触发原因**');
    expect(policy).toContain('须附宿主返回的错误原文');
    expect(policy).toContain('不得只写「无询问工具」「不支持」');
  });

  it('ask-question-react：条件依赖的子问题不得塞进同一次调用', async () => {
    const policy = await readAsset(askPolicyPath);

    expect(policy).toContain('| 条件依赖 |');
    expect(policy).toContain('不得把 B 与 A 塞进同一次调用');
  });

  it('ask-question-react：工具名优先读会话注入的 ASK_TOOL_NAME，取不到再用安装器展开的说明', async () => {
    const policy = await readAsset(askPolicyPath);
    const flow = await readAsset(flowCommandPath);

    // 第 1 条通道：会话注入（高频动作不读文件）
    expect(policy).toContain('**优先读会话注入的 `ASK_TOOL_NAME`**');
    expect(flow).toContain('**优先取会话注入的 `ASK_TOOL_NAME`**');
    // 第 2 条通道：安装期展开进正文的兜底说明
    expect(policy).toContain('{{TOOL:ask_user}}');
    expect(flow).toContain('询问工具：{{TOOL:ask_user}}');
    // 顺序：注入在前，展开在后
    expect(policy.indexOf('`ASK_TOOL_NAME`')).toBeLessThan(policy.indexOf('{{TOOL:ask_user}}'));
    expect(flow.indexOf('`ASK_TOOL_NAME`')).toBeLessThan(flow.indexOf('{{TOOL:ask_user}}'));
    // 源文件不自带平台清单，也不写死宿主工具名
    for (const text of [policy, flow]) {
      expect(text).not.toContain('resolveAskToolName');
      expect(text).not.toContain('AskUserQuestion');
    }
  });

  it('ask-question-react：宿主不提供 = 直接降级且不计违规；宿主未登记 = 先对应再调用', async () => {
    const policy = await readAsset(askPolicyPath);

    expect(policy).toContain('按「询问工具」的顺序取不到工具名，且展开的是「本宿主不提供」，不发出调用');
    // 「未发出调用就降级 = 违规」只约束有工具的场景
    expect(policy).toContain('有工具却未发出调用就降级 = 违规');
    // 没有登记信息不等于宿主没有：必须先按宿主工具清单对应
    expect(policy).toContain('**宿主未登记且对应不到**');
    expect(policy).toContain('「宿主未登记」→ 按宿主自带工具清单对应结构化询问工具');
  });

  it('decision-point：技能侧具备与 flow.md 对等的「禁止文本代替工具调用」硬约束', async () => {
    const policy = await readAsset(decisionPolicyPath);
    const flow = await readAsset(flowCommandPath);

    expect(policy).toContain('❌ 禁止用文本罗列选项代替真实的询问工具调用');
    expect(policy).toContain('❌ 禁止未发出调用就判定「工具不可用」并降级');
    expect(policy).toContain('**条件依赖的子问题分两轮问**');
    // flow.md 内联口径与策略文件保持一致：不再以「工具不可用」作为降级触发
    expect(flow).toContain('询问工具**已调用且失败**时');
    expect(flow).not.toContain('询问工具不可用时');
  });
});
