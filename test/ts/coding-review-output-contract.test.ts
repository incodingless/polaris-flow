/**
 * coding 评审报告直接落盘契约测试。
 *
 * 评审 SubAgent 必须自写 output_path；主 Agent 只回读和消费。
 * plan 分段主审的最终跨段报告仍是主 Agent 汇总产物的唯一例外。
 */
import path from 'path';
import { execSync } from 'child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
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
    const expectedVersions = { plan: '0.12', design: '0.7', tasks: '0.13' };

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
        // plan 的目录准备已前移到 5.0 初始化报告目录小节，断言切片随之分开
        prepStart: '#### 5.0 初始化报告目录',
        prepEnd: '#### 5.1 机械终检',
        start: '#### 5.2 主审',
        end: '#### 5.3 同行评审',
        agent: 'openspec-artifact-review-agent',
        // 报告名已从 openspec-artifact-review-report.md 改为 openspec-review-report.md
        report: 'openspec-review-report.md',
        resultField: 'Verdict',
      },
      {
        skill: 'design',
        prepStart: '#### 5.1 主审',
        prepEnd: '#### 5.2 Outside Voice',
        start: '#### 5.1 主审',
        end: '#### 5.2 Outside Voice',
        agent: 'detailed-design-review-agent',
        report: 'design-review-report.md',
        resultField: 'Verdict',
      },
      {
        skill: 'tasks',
        prepStart: '#### 7.1 主审',
        prepEnd: '#### 7.2 Outside Voice',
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

      // 目录准备断言落在 prep 切片；prep 与 review 重合时保留"先建目录后派发"的顺序断言
      const prep = section(content, testCase.prepStart, testCase.prepEnd);
      expect(prep, `${testCase.skill} 缺少目录准备`).toContain('mkdir -p');
      if (testCase.prepStart === testCase.start) {
        expect(prep.indexOf('mkdir -p')).toBeLessThan(prep.indexOf('load_skill'));
      }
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

      expect(outsideVoice).toContain('由 `openspec-ov-review-agent` 直接写入完整报告');
      expect(outsideVoice).toContain('除写入 `output_path` 指定的评审报告外');
      expect(outsideVoice).toContain('OV-4 回读实际报告并执行可信度门禁');
      expect(outsideVoice).toContain('主代理不得代写、补写或覆盖 OV 报告');
      expect(outsideVoice).not.toContain('通过可信度门禁后写入');
    }
  });

  it('plan 一次性禁止主代理写最终报告，分段保留跨段汇总例外', async () => {
    const content = await readAsset(skillPaths.plan);
    const review = section(content, '#### 5.2 主审', '#### 5.3 同行评审');
    const once = section(review, '4.A **派发（一次性）**', '4.B **派发（分段');
    const segmented = section(review, '4.B **派发（分段', '5. **失败降级**');
    const readback = section(review, '6. **回读校验与落盘边界**', '主审回读校验通过');

    expect(once).toContain('由 `openspec-artifact-review-agent` 直接写入完整报告');
    expect(once).toContain('openspec-review-report.md');
    expect(readback).toContain('**一次性**');
    expect(readback).toContain('报告只能由 `openspec-artifact-review-agent` 写入');
    expect(readback).toContain('**分段**');
    expect(readback).toContain('只核对该段 `change_id` / `Segment` 与本段 findings');
    // 分段的跨段汇算是主代理唯一保留的落盘例外，报告名同一次性
    expect(readback).toContain('主代理从三份报告提取 findings、合成最终 Verdict');
    expect(readback).toContain('openspec/changes/<task_id>/reviews/openspec-review-report.md');
    expect(readback).toContain('此最终汇总是主代理保留的落盘例外');
    expect(segmented).toContain('openspec-review-report-<stage>.md');
    expect(segmented).toContain('每段 SubAgent 只产出本段 findings，不产出跨段结论');
  });

  it('plan 批内审查由子代理落盘，有效回读后才写日志和计轮次', async () => {
    const content = await readAsset(batchReviewPolicyPath);
    const dispatch = section(content, '### 4.2 派发并回读批内审查者', '### 4.3 追加');
    const reviewLog = section(content, '### 4.3 追加', '### 4.4 修复');

    expect(dispatch.indexOf('mkdir -p')).toBeGreaterThanOrEqual(0);
    expect(dispatch.indexOf('mkdir -p')).toBeLessThan(dispatch.indexOf('load_skill'));
    expect(dispatch).toContain('`task_type`: `doc_review`');
    expect(dispatch).toContain(
      'output_path: $WORK_ROOT/openspec/changes/<change_id>/reviews/openspec-<batch>-review-report.md',
    );
    expect(dispatch).toContain('由 `openspec-artifact-review-agent` 直接写入完整报告');
    expect(dispatch).toContain('除写入 `output_path` 指定的评审报告外');
    expect(dispatch).toContain('dispatch.status=dispatched');
    expect(dispatch).toContain('result.status=FAILED');
    expect(dispatch).toContain('artifact_path');
    expect(dispatch).toContain('read_file');
    expect(dispatch).toContain('review-glance:start');
    expect(dispatch).toContain('禁止** `read_file` 报告全文');
    expect(dispatch).toContain('不要求总体 Verdict');
    expect(dispatch).toContain('主代理禁止代写、补写、格式化或覆盖报告');
    expect(dispatch).toContain('不得追加 `review-log.md`、不得增加 `round`、不得冻结本批次');
    expect(dispatch).toContain('沿用当前 `Round`');

    expect(reviewLog).toContain('§4.2 回读校验通过后');
    expect(reviewLog).toContain('主代理必须将实际报告中的发现摘要');
    expect(reviewLog).toContain('openspec-<batch>-review-report.md');
    expect(reviewLog).toContain('回读校验通过 **且** 已向 `review-log.md` 追加');
    expect(reviewLog).toContain('tail -n 20');
    expect(reviewLog).toContain('禁止** `read_file` 整份日志后 `Write` 覆写');
    expect(reviewLog).not.toContain('同时将完整报告写入');
    expect(reviewLog).not.toContain('或本轮报告路径');
  });

  it('plan 主审 agent 强制首部速览块，供调用方只读摘要回读', async () => {
    const agent = await readAsset('assets/zh/agents/openspec-artifact-review-agent.md');

    expect(agent).toContain('<!-- review-glance:start -->');
    expect(agent).toContain('<!-- review-glance:end -->');
    expect(agent).toContain('不得超过 20 行');
    expect(agent).toContain('verdict: <通过|有条件通过|不通过|n/a>');
    expect(agent).toContain('reviewed');
    expect(agent).toContain('counts');
  });

  it('共享 Outside Voice 删除代写和修改主审报告的通道', async () => {
    const content = await readAsset(outsideVoicePath);
    const decision = section(content, '## Step OV-2', '## Step OV-3');
    const readback = section(content, '## Step OV-4', '## 用户主权铁律');

    expect(decision).toContain('不得**为记录跳过而修改主审报告');
    expect(decision).not.toContain('主审报告 Completion');
    expect(readback).toContain('报告只能由 `openspec-ov-review-agent` 自写 `output_path`');
    expect(readback).toContain('result.artifact_path');
    expect(readback).toContain('Meta.change_id');
    expect(readback).toContain('禁止**主代理代写、补写、格式化或覆盖报告');
    expect(readback).not.toContain('若回报为全文则主代理代写入');
    expect(readback).toContain('CODE READING PLAN');
    expect(readback).toContain('CODE READING AUDIT');
    expect(readback).toContain('每条 finding 有溯源标签');
    expect(readback).toContain('兜底搜索次数 ≤3');
  });

  it('plan 4.2 只组装派发输入，映射表单源在 writer prompt', async () => {
    const skill = await readAsset(skillPaths.plan);
    const input = section(skill, '#### 4.2 组装派发输入', '#### 4.3 审查模式选择');

    expect(input).not.toContain('`read_file` `.polaris/tasks/<task_id>/intention.md`');
    expect(input).toContain('generator-prompt.md');
    expect(input).toContain('SourcePrompt');
    expect(input).toContain('RequirementType');

    const prompt = await readAsset('assets/zh/skills/coding/plan/assets/generator-prompt.md');
    expect(prompt).toContain('## Reframe 历程');
    expect(prompt).toContain('## 备选方案');
    expect(prompt).toContain('RequirementType');

    // skip_specs 只能写进已存在的变更元数据，不得新建
    expect(input).toContain('openspec/changes/<task_id>/.openspec.yaml');
    expect(input).toContain('禁止新建一个只含 `skip_specs` 的文件');
    expect(input).toContain('不新建**，停下报告');
  });

  it('plan 5.1 终检派发 openspec-artifact-mechanical-check-agent，主代理只读速览块', async () => {
    const skill = await readAsset(skillPaths.plan);
    const step = section(skill, '#### 5.1 机械终检', '#### 5.2 主审');
    const agent = await readAsset('assets/zh/agents/openspec-artifact-mechanical-check-agent.md');

    // 主代理侧：不读产物正文、不读报告全文
    expect(step).toContain('openspec-artifact-mechanical-check-agent');
    expect(step).toContain('`doc_review`');
    expect(step).toContain('<!-- final-check-glance:start -->');
    expect(step).toContain('禁止 `read_file` 报告全文');
    expect(step).toContain('不得凭子代理的返回文本代判');
    expect(step).not.toContain('`read_file ./templates/design-template.md`');

    // agent 侧：命令项以命令输出为依据，速览块受行数约束
    expect(agent).toContain('<!-- final-check-glance:start -->');
    expect(agent).toContain('<!-- final-check-glance:end -->');
    expect(agent).toContain('不得超过 20 行');
    expect(agent).toContain('- result: <PASS | FAIL>');
    for (const cmd of [
      'find "$CH/specs" -name \'*.md\' -size +0c',
      "'### 0.1 核心架构决策清单'",
      "sed -n '/^### 5\\.1 /,/^### 5\\.2 /p'",
      "sed -n '/^### 4\\.11 /,/^### 4\\.12 /p'",
      "sed -n '/^### 4\\.12 /,/^## 5\\. /p'",
      "sed -n '/^## 模板正文/,/^## 强制规则/p'",
      'node "$TasksLint" "$CH/tasks.md"',
    ]) {
      expect(agent).toContain(cmd);
    }
  });

  // 整段脚本会启动 node 跑 tasks-lint，四次执行合计超过默认 5s
  it('openspec-artifact-mechanical-check-agent 的命令段在合规四件套上逐项 OK', async () => {
    let bash: string | undefined;
    try {
      bash = execSync('command -v bash', { encoding: 'utf-8' }).trim();
    } catch {
      bash = undefined;
    }
    if (!bash) return;

    const agent = await readAsset('assets/zh/agents/openspec-artifact-mechanical-check-agent.md');
    const block = agent.match(/## 第一步[^]*?```bash\n([^]*?)```/);
    expect(block).not.toBeNull();
    const script = block?.[1] ?? '';

    const tmp = await mkdtemp(path.join(tmpdir(), 'final-check-'));
    const changeDir = path.join(tmp, 'openspec', 'changes', 't1');
    await mkdir(path.join(changeDir, 'specs', 'auth'), { recursive: true });
    await mkdir(path.join(tmp, 'tpl'), { recursive: true });
    const template = await readAsset('assets/zh/skills/coding/plan/templates/design-template.md');
    await writeFile(path.join(tmp, 'tpl', 'design-template.md'), template, 'utf-8');

    // 用模板正文造一份合规 design.md：占位符替换为表格行 / 关键词
    const body = template
      .split('## 模板正文\n')[1]
      .split('## 强制规则')[0]
      .split('```markdown\n')[1];
    const design = body
      .slice(0, body.lastIndexOf('```'))
      .replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
        if (key === 'CANDIDATE_COMPARISON_MATRIX') {
          return [
            '| 方案 | 性能 | 成本 | 复杂度 | 交付周期 | 运维门槛 |',
            '| --- | --- | --- | --- | --- | --- |',
            '| A | 1 | 1 | 1 | 1 | 1 |',
            '| B | 2 | 2 | 2 | 2 | 2 |',
            '推荐 A',
          ].join('\n');
        }
        if (key === 'RISKS_AND_FALLBACK')
          return '过度设计风险：无；首版遗漏风险：无；最可能重构的部分：无';
        if (key === 'BUSINESS_TECH_MAPPING') return '| 组件 | 场景 | 价值 |';
        if (key === 'CORE_DECISIONS' || key === 'CORE_RISKS') return '| a | b | c | d |';
        return 'x';
      });
    await writeFile(path.join(changeDir, 'design.md'), design, 'utf-8');
    await writeFile(
      path.join(changeDir, 'proposal.md'),
      '## Why\n背景\n## Goals\n目标，范围，非目标\n',
      'utf-8',
    );
    await writeFile(path.join(changeDir, 'tasks.md'), '## 1. a\n- [ ] t\n', 'utf-8');
    await writeFile(path.join(changeDir, 'specs', 'auth', 'spec.md'), 'x\n', 'utf-8');

    const env = {
      ...process.env,
      workDir: tmp,
      Change: 't1',
      TemplateDir: path.join(tmp, 'tpl'),
      TasksLint: path.join(projectRoot, 'scripts/tasks-lint.mjs'),
    };
    const scriptPath = path.join(tmp, 'final-check.sh');
    await writeFile(scriptPath, script, 'utf-8');
    const output = execSync(`${bash} ${scriptPath}`, { env, encoding: 'utf-8' });

    expect(output).toContain('1 存在性: OK');
    expect(output).toContain('2 proposal: OK');
    expect(output).toContain('3 design 必含节: OK');
    expect(output).toContain('4.3 对比矩阵: OK');
    expect(output).toContain('4.4 风险关键词: OK');
    expect(output).toContain('4.5 业务映射表: OK');
    expect(output).toContain('6 design 节序: OK');
    expect(output).not.toMatch(/: FAIL/);

    // skip_specs：变更目录 .openspec.yaml 声明后，specs/ 不存在不再判 FAIL
    const metadataPath = path.join(changeDir, '.openspec.yaml');
    const run = () =>
      execSync(`${bash} ${scriptPath}`, { env, encoding: 'utf-8' })
        .split('\n')
        .find((line) => line.startsWith('1 存在性'));
    await writeFile(metadataPath, 'schema: spec-driven\nskip_specs: true\n', 'utf-8');
    await rm(path.join(changeDir, 'specs'), { recursive: true, force: true });
    expect(run()).toBe('1 存在性: OK (specs: skipped)');

    // 已声明 skip_specs 却仍有 spec 文件：与 OpenSpec 的冲突校验同口径
    await mkdir(path.join(changeDir, 'specs', 'auth'), { recursive: true });
    await writeFile(path.join(changeDir, 'specs', 'auth', 'spec.md'), 'x\n', 'utf-8');
    expect(run()).toContain('FAIL specs/(已声明 skip_specs 却存在文件)');

    // 未声明 skip_specs 且 specs/ 缺失：仍然 FAIL
    await rm(path.join(changeDir, 'specs'), { recursive: true, force: true });
    await rm(metadataPath, { force: true });
    expect(run()).toBe('1 存在性: FAIL specs/');
  }, 30_000);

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
