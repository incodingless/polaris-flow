/**
 * coding 评审报告直接落盘契约测试。
 *
 * 评审 SubAgent 必须自写 output_path；主 Agent 只回读和消费。
 * plan 分段主审的最终跨段报告仍是主 Agent 汇总产物的唯一例外。
 */
import path from 'path';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

const skillPaths = {
  plan: 'assets/zh/skills/coding/plan/SKILL.md',
  design: 'assets/zh/skills/coding/design/SKILL.md',
  tasks: 'assets/zh/skills/coding/tasks/SKILL.md',
} as const;

const outsideVoicePath = 'assets/zh/policies/outside-voice.md';
const dispatchExecutePath = 'assets/zh/skills/subagent-dispatch/references/dispatch-execute.md';
const batchReviewPolicyPath = 'assets/zh/skills/coding/plan/policies/artifact-batch-generation.md';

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

describe('coding 评审报告直接落盘契约', () => {
  it('plan / design / tasks 技能版本按 minor 升级', async () => {
    const expectedVersions = { plan: '0.6', design: '0.4', tasks: '0.5' };

    for (const [skill, relativePath] of Object.entries(skillPaths)) {
      const content = await readAsset(relativePath);
      expect(content).toMatch(
        new RegExp(`^version: ${expectedVersions[skill as keyof typeof expectedVersions]}$`, 'm'),
      );
    }
  });

  it('三处主审均在派发前准备目录，并只回读子代理报告', async () => {
    const cases = [
      {
        skill: 'plan',
        start: '#### 5.2 主审',
        end: '#### 5.3 同行评审',
        agent: 'plan-review-agent',
        report: 'plan-review-report.md',
        resultField: 'Verdict',
      },
      {
        skill: 'design',
        start: '#### 5.1 主审',
        end: '#### 5.2 Outside Voice',
        agent: 'design-review-agent',
        report: 'design-review-report.md',
        resultField: 'Verdict',
      },
      {
        skill: 'tasks',
        start: '#### 7.1 主审',
        end: '#### 7.2 Outside Voice',
        agent: 'tasks-review-agent',
        report: 'tasks-review-report.md',
        resultField: 'STATUS',
      },
    ] as const;

    for (const testCase of cases) {
      const content = await readAsset(skillPaths[testCase.skill]);
      const review = section(content, testCase.start, testCase.end);

      expect(review.indexOf('mkdir -p'), `${testCase.skill} 缺少目录准备`).toBeGreaterThanOrEqual(
        0,
      );
      expect(review.indexOf('mkdir -p')).toBeLessThan(review.indexOf('use_skill'));
      expect(review).toContain(testCase.report);
      expect(review).toContain(`由 \`${testCase.agent}\` 直接写入完整报告`);
      expect(review).toContain('除写入 `output_path` 指定的评审报告外');
      expect(review).toContain('dispatch.status=dispatched');
      expect(review).toContain('result.status=FAILED');
      expect(review).toContain('artifact_path');
      expect(review).toContain('read_file');
      expect(review).toContain(testCase.resultField);
      expect(review).toContain('禁止代写、补写、格式化或覆盖');
      expect(review).not.toContain('将完整 **Design Review Report** 写入');
      expect(review).not.toContain('将完整 **Plan Review Report** 写入');
    }
  });

  it('三处 Outside Voice 均由子代理自写并引用共享回读门禁', async () => {
    const cases = [
      { skill: 'plan', start: '#### 5.3 同行评审', end: '#### 5.4 消化' },
      { skill: 'design', start: '#### 5.2 Outside Voice', end: '#### 5.3 消化' },
      { skill: 'tasks', start: '#### 7.2 Outside Voice', end: '### Step 8：消化评审结论' },
    ] as const;

    for (const testCase of cases) {
      const content = await readAsset(skillPaths[testCase.skill]);
      const outsideVoice = section(content, testCase.start, testCase.end);

      expect(outsideVoice).toContain('由 `openspec-review-agent` 直接写入完整报告');
      expect(outsideVoice).toContain('除写入 `output_path` 指定的评审报告外');
      expect(outsideVoice).toContain('OV-4 回读实际报告并执行可信度门禁');
      expect(outsideVoice).toContain('主代理不得代写、补写或覆盖 OV 报告');
      expect(outsideVoice).not.toContain('通过可信度门禁后写入');
    }
  });

  it('plan 一次性禁止主代理写最终报告，分段保留跨段汇总例外', async () => {
    const content = await readAsset(skillPaths.plan);
    const review = section(content, '#### 5.2 主审', '#### 5.3 同行评审');
    const once = section(review, '4. **派发（一次性）**', '5. **派发（分段');
    const segmented = section(review, '5. **派发（分段', '6. **失败降级**');
    const readback = section(review, '7. **回读校验与落盘边界**', '> 整体主审消化上限');

    expect(once).toContain('由 `plan-review-agent` 直接写入完整报告');
    expect(readback).toContain('**一次性**');
    expect(readback).toContain('报告只能由 `plan-review-agent` 写入');
    expect(segmented).toContain('主代理从三份报告提取 findings、合成最终 Verdict');
    expect(segmented).toContain('reviews/plan-review-report.md');
    expect(segmented).toContain('此最终汇总是主代理保留的落盘例外');
    expect(readback).toContain('**分段**');
    expect(readback).toContain('不要求跨段 Verdict');
  });

  it('plan 批内审查由子代理落盘，有效回读后才写日志和计轮次', async () => {
    const content = await readAsset(batchReviewPolicyPath);
    const dispatch = section(content, '### 4.2 派发并回读批内审查者', '### 4.3 追加');
    const reviewLog = section(content, '### 4.3 追加', '### 4.4 主代理修复');

    expect(dispatch.indexOf('mkdir -p')).toBeGreaterThanOrEqual(0);
    expect(dispatch.indexOf('mkdir -p')).toBeLessThan(dispatch.indexOf('use_skill'));
    expect(dispatch).toContain('`task_type`: `doc_review`');
    expect(dispatch).toContain(
      'output_path: openspec/changes/<change_id>/reviews/openspec-<batch>-review-report.md',
    );
    expect(dispatch).toContain('由 `plan-review-agent` 直接写入完整报告');
    expect(dispatch).toContain('除写入 `output_path` 指定的评审报告外');
    expect(dispatch).toContain('dispatch.status=dispatched');
    expect(dispatch).toContain('result.status=FAILED');
    expect(dispatch).toContain('artifact_path');
    expect(dispatch).toContain('read_file');
    expect(dispatch).toContain('不要求总体 Verdict');
    expect(dispatch).toContain('主代理禁止代写、补写、格式化或覆盖报告');
    expect(dispatch).toContain('不得追加 `review-log.md`、不得增加 `round`、不得冻结本批次');
    expect(dispatch).toContain('沿用当前 `Round`');

    expect(reviewLog).toContain('§4.2 回读校验通过后');
    expect(reviewLog).toContain('主代理必须将实际报告中的发现摘要');
    expect(reviewLog).toContain('reviews/openspec-<batch>-review-report.md');
    expect(reviewLog).toContain('回读校验通过 **且** 已向 `review-log.md` 追加');
    expect(reviewLog).not.toContain('同时将完整报告写入');
    expect(reviewLog).not.toContain('或本轮报告路径');
  });

  it('共享 Outside Voice 删除代写和修改主审报告的通道', async () => {
    const content = await readAsset(outsideVoicePath);
    const decision = section(content, '## Step OV-2', '## Step OV-3');
    const readback = section(content, '## Step OV-4', '## 用户主权铁律');

    expect(decision).toContain('不得**为记录跳过而修改主审报告');
    expect(decision).not.toContain('主审报告 Completion');
    expect(readback).toContain('报告只能由 `openspec-review-agent` 自写 `output_path`');
    expect(readback).toContain('result.artifact_path');
    expect(readback).toContain('Meta.change_id');
    expect(readback).toContain('禁止**主代理代写、补写、格式化或覆盖报告');
    expect(readback).not.toContain('若回报为全文则主代理代写入');
    expect(readback).toContain('CODE READING PLAN');
    expect(readback).toContain('CODE READING AUDIT');
    expect(readback).toContain('每条 finding 有溯源标签');
    expect(readback).toContain('兜底搜索次数 ≤3');
  });

  it('仅 doc_review 放开报告写权限，code_explore 仍保持只读', async () => {
    const content = await readAsset(dispatchExecutePath);
    const docReview = section(content, '### doc_review', '### data_analysis');
    const codeExplore = section(content, '### code_explore', '### command_exec');

    expect(docReview).toContain(
      'The only file you may write is the review report at the output path',
    );
    expect(docReview).not.toContain('Do not modify any files.');
    expect(codeExplore).toContain('Do not modify any files.');
  });
});
