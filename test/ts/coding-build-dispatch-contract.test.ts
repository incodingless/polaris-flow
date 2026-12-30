/**
 * coding build 技能 SubAgent 派发契约测试。
 *
 * build 的 implementer 不经 subagent-dispatch，靠最终汇报文本返回结果（H13 许可的宿主直派路径）。
 * 本测试守住四件事：派发层失败有规则可循且不得静默重试、状态词表与 dispatch 词表的映射显式、
 * 单批派发与逐批派发同样有出口强校验、Step 3 退化转 inline 时 state 同步改写。
 */
import path from 'path';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

const buildSkillPath = 'assets/zh/skills/coding/build/SKILL.md';
const implementerPromptPath = 'assets/zh/skills/coding/build/assets/implementer-prompt.md';

/** 读取仓库内文本资产。 */
async function readAsset(relativePath: string): Promise<string> {
  return readFile(path.join(projectRoot, relativePath), 'utf8');
}

/** 提取指定章节，避免其他章节的合法写法干扰断言。 */
function section(content: string, start: string, end: string): string {
  const startIndex = content.indexOf(start);
  const endIndex = content.indexOf(end, startIndex + start.length);
  expect(startIndex, `缺少章节起点：${start}`).toBeGreaterThanOrEqual(0);
  expect(endIndex, `缺少章节终点：${end}`).toBeGreaterThan(startIndex);
  return content.slice(startIndex, endIndex);
}

describe('coding build 技能派发契约', () => {
  it('build 技能版本按 minor 升级到 0.12', async () => {
    const content = await readAsset(buildSkillPath);

    expect(content).toMatch(/^version: 0\.12$/m);
  });

  it('Step 2 按档位分派：normal 档 build_mode 直接取值，2.2 与 2.3 合并一轮', async () => {
    const content = await readAsset(buildSkillPath);
    const step2 = section(content, '### Step 2：选择执行方式', '#### 2.1 执行方式');

    // 档位表是档位差异唯一源；normal 档 build_mode 不询问、直接取工作流唯一合法值
    expect(step2).toContain('档位差异唯一源');
    expect(step2).toContain('直接取 **`subagent_dispatch`**');
    // review_mode 与 batch_dispatch 互不依赖 ⇒ 合并一轮（取代旧「分两轮、2.3 依赖 2.1」）
    expect(step2).toContain('2.2 `review_mode` 与 2.3 `batch_dispatch` 均适用且互不依赖');
    expect(step2).toContain('**合并一轮**');
    expect(step2).not.toContain('分**两轮**询问');
    expect(step2).not.toContain('不得与 2.1 同轮发出');
    // tweak / strict 档不询问，档位直接派生
    expect(step2).toContain('**不询问**');
    expect(step2).toContain('`build_mode=inline`');
    expect(step2).toContain('`review_mode=thorough`');
    // 答案到齐后再写；涉及询问的字段用户答复前不得预写（normal 档 build_mode 例外）
    expect(step2).toContain('答案到齐后再写');
    expect(step2).toContain('用户答复前不得预写对应字段');
  });

  it('4.A 入口声明收不到汇报时走派发层失败规则，且不得静默重试', async () => {
    const content = await readAsset(buildSkillPath);
    const dispatchIntro = section(content, '#### 4.A — `subagent_dispatch`', '##### 4.A.1');

    expect(dispatchIntro).toContain('派发层失败');
    expect(dispatchIntro).toContain('不得静默重试');
  });

  it('派发层失败规则：先核对磁盘实况，复用 pause_reason，经 decision-point 两选项', async () => {
    const content = await readAsset(buildSkillPath);
    const failure = section(content, '#### 派发层失败', '### Step 5');

    expect(failure).toContain('不是 `paused` / `errored`');
    expect(failure).toContain('不得静默重试，不得当作完成');
    expect(failure).toContain('`tasks.md` 勾选状态');
    expect(failure).toContain('core.quotepath=false status --porcelain');
    expect(failure).toContain('runtime.build.pause_reason=派发失败:');
    expect(failure).toContain('./policies/decision-point.md');
    expect(failure).toContain('A. 同模式重派续跑');
    expect(failure).toContain('B. 阻断交人工');
    expect(failure).toContain('不得自动连续重派');
  });

  it('派发层失败不提供中途切换派发模式：模式在 Step 2 一次确定，只认用户主动要求', async () => {
    const content = await readAsset(buildSkillPath);
    const failure = section(content, '#### 派发层失败', '### Step 5');

    expect(failure).toContain('**不改派发模式**');
    expect(failure).toContain('在 Step 2 一次确定');
    expect(failure).toContain('除非用户要求改模式');
    // 不得出现「切到 inline」或改写模式字段的通道
    expect(failure).not.toMatch(/inline 续跑|进 4\.B/);
    expect(failure).not.toMatch(/build_mode=|batch_dispatch=/);
  });

  it('派发层失败不得新造 state 字段，只复用既有 pause_reason', async () => {
    const content = await readAsset(buildSkillPath);
    const failure = section(content, '#### 派发层失败', '### Step 5');

    const setStateFields = Array.from(failure.matchAll(/--set "?(runtime\.build\.[a-z_]+)/g)).map(
      (match) => match[1],
    );

    expect(setStateFields.length).toBeGreaterThan(0);
    expect(new Set(setStateFields)).toEqual(new Set(['runtime.build.pause_reason']));
  });

  it('状态词表映射显式：completed/paused/errored ↔ DONE/BLOCKED/FAILED', async () => {
    const content = await readAsset(buildSkillPath);
    const pauseError = section(content, '#### apply 中途 pause / error', '#### 派发层失败');

    expect(pauseError).toContain('`completed` / `paused` / `errored`');
    expect(pauseError).toContain('`DONE` / `BLOCKED` / `FAILED`');
    expect(pauseError).toContain('两套词不混写');
  });

  it('implementer 返回契约沿用 build 自身词表，不混入 dispatch 词表', async () => {
    const prompt = await readAsset(implementerPromptPath);
    const contract = section(prompt, '# 返回契约', '# 边界');

    expect(contract).toContain('completed / paused / errored');
    expect(contract).not.toMatch(/\bDONE\b|\bBLOCKED\b|\bFAILED\b/);
  });

  it('单批派发与逐批派发都有出口强校验', async () => {
    const content = await readAsset(buildSkillPath);
    const single = section(content, '##### 4.A.1 单批派发', '##### 4.A.2 逐批循环');
    const batched = section(content, '##### 4.A.2 逐批循环', '#### 4.B — inline');

    expect(single).toContain('**出口强校验**');
    expect(single).toContain('不靠 implementer 自述');
    expect(single).toContain('与 4.A.2 第 3 步同口径');
    expect(single).toContain('无越界');
    expect(batched).toContain('**本批出口强校验**');
  });

  it('Step 6 完成数口径：续跑后以勾选状态为准，不按汇报相加', async () => {
    const content = await readAsset(buildSkillPath);
    const exitCheck = section(content, '### Step 6：出口校验 + 推进阶段', '**硬阻断**');

    expect(exitCheck).toContain('经续跑（paused 恢复 / 派发失败重派）');
    expect(exitCheck).toContain('**以 `tasks.md` 勾选状态为准**');
    expect(exitCheck).toContain('不按各次汇报相加');
  });

  it('Step 3 退化转 inline 同步改写 state：两个触发点共用一块落盘脚本', async () => {
    const content = await readAsset(buildSkillPath);
    const probe = section(content, '### Step 3：Subagent Probe', '### Step 4：执行');
    // section() 的切片不含终点标记，改写块位于 Step 3 末尾，直接从其标题截到末尾
    const blockTitle = '**退化转 inline 必须同步改写 state**';
    const blockStart = probe.indexOf(blockTitle);
    expect(blockStart, 'Step 3 缺少退化转 inline 的落盘块').toBeGreaterThan(0);
    const rewriteBlock = probe.slice(blockStart);

    // 覆盖范围写明：注入退化（第 1 条）与 probe 结论退化（表格行）共用
    expect(rewriteBlock).toContain('上方第 1 条与表格的 `inline` / `unsupported` 行共用');
    expect(rewriteBlock).toContain('--set runtime.build.build_mode=inline');
    expect(rewriteBlock).toContain('--set workflow.build_mode=inline');
    expect(rewriteBlock).toContain('--set runtime.build.batch_dispatch=false');
    // 落盘脚本须走 task-state-entry，不得直写 yaml
    const fenceStart = rewriteBlock.indexOf('```bash');
    expect(fenceStart, '落盘块缺少 bash 脚本').toBeGreaterThan(0);
    const script = rewriteBlock.slice(fenceStart, rewriteBlock.indexOf('```', fenceStart + 7));
    expect(script).toContain('task-state-entry.mjs');
    // 脚本只许写 inline，不得残留 subagent_dispatch（说明文字可提及，脚本不可）
    expect(script).not.toContain('subagent_dispatch');
    expect(script.match(/--set runtime\.build\.build_mode=\S+/g)).toEqual([
      '--set runtime.build.build_mode=inline',
    ]);
  });

  it('Step 6 校验 3 不再保留「退化转 inline」例外：state 不会带着 subagent_dispatch 走 inline', async () => {
    const content = await readAsset(buildSkillPath);
    const exitCheck = section(content, '### Step 6：出口校验 + 推进阶段', '**硬阻断**');

    expect(exitCheck).toContain('`subagent_dispatch` 时已做过 probe');
    expect(exitCheck).not.toContain('除非已退化 inline');
    expect(exitCheck).toContain('已在 Step 3 改写 state');
  });
});
