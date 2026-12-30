# coding 工作流 Outside Voice 收敛优化方案

## 1. 摘要

coding 工作流「反复评审」的最大结构性冗余是 **Outside Voice（OV）在 plan / design / tasks 三个阶段各自跑一遍**。OV 的定位是「挑战主审」的第二意见，但主审本身已是独立 subagent（非主代理自审），OV 的边际价值已经减半；对三个阶段的产物各做一次「对评审的评审」是过度应用。

本方案**收敛 OV 到 plan 一个阶段**：

- 保留 plan Step 5.3 OV（`tweak` 不跑 / `normal` 询问 / `strict` 必须，档位分流不变）
- 移除 design Step 5.2 OV（仅 `strict` 有 design）
- 移除 tasks Step 7.2 OV（`normal` / `strict` 档）

主审（plan `openspec-artifact-review-agent` / design `detailed-design-review-agent` / tasks `tasks-review-agent`）**全部保留不动**——它们是审不同粒度产物，不冗余。

## 2. 现状分析

[COMPUTED] 一个 `strict` 档 change 的完整评审链路含 6 个 subagent 评审 + ~15 个用户决策点：

| 层 | plan | design | tasks |
|---|---|---|---|
| 主审 | `openspec-artifact-review-agent`（+机械终检） | `detailed-design-review-agent` | `tasks-review-agent` |
| Outside Voice | `openspec-ov-review-agent` | `openspec-ov-review-agent` | `openspec-ov-review-agent` |

[INFERRED] OV 冗余的依据：

1. `openspec-ov-review-agent` 自身定义写明「主审已 PASS 且无新证据 → 不重复」「烂工作比没工作糟，无发现写 NO-FINDINGS」——默认承认 OV 大概率空转。
2. OV 挑战的「主审」已是独立 subagent，不是主代理自审；「第二意见」的收益已折半。
3. plan 是决策最重、四件套刚成型的时点，OV 在此价值最高；design/tasks 的主审已足够细（design 审 S1–S5 五维、tasks 审 S0–S6 七维 + scope-challenge + four-section），再叠 OV 收益递减。

[INFERRED] 不砍主审的原因：plan 主审（四件套一致性）、design 主审（detailed-design 是否越界/可实施）、tasks 主审（细计划可执行性/测试覆盖）审的是**不同粒度的产物**，各自必要。

> 已修正上轮误判：原「design 主审 S2 一致性降级」**不成立**——S2 审的是 plan 从未见过的新产物 detailed-design 是否越界/矛盾，不冗余，本方案剔除。

## 3. 变更方案

### 3.1 `assets/zh/skills/coding/design/SKILL.md`

改动点（version 0.7 → 0.8）：

1. **HARD-GATE**：删除 `禁止跳过 Step 5 Outside Voice 询问（按 ./policies/outside-voice.md；用户可选跳过 OV，但不得由 AI 代决）` 这一条。
2. **标识约定**：删除 `Outside Voice 报告（若运行）：openspec/changes/<task_id>/reviews/openspec-review-report.md` 一行。
3. **Step 5 设计评审**：删除整个 `#### 5.2 Outside Voice（询问后可选）` 小节。
4. **重编号**：`#### 5.3 消化` → `#### 5.2 消化`，并删除其内部 OV 分支：
   - 删除 `2. 若有 OV：与主审 tension / P0/P1 按 outside-voice 用户主权逐条决策；禁止自动改设计。`
   - 把 `3. 修订 detailed-design.md / 专项后 → 重跑 5.1（最多 3 轮）；主审重跑后再询 OV。` 改为 `2. 修订 detailed-design.md / 专项后 → 重跑 5.1（最多 3 轮）。`
5. **Step 5.1.3 回读校验**：`重跑与轮次沿用 5.1 / 5.3 的现有规则` → `重跑与轮次沿用 5.1 / 5.2 的现有规则`。
6. **Step 6 完成**：删除两条 `--set`：
   - `--set "runtime.design.outside_voice=<ran|skipped:<reason>|not_run:<reason>>"`
   - `--set runtime.design.outside_voice_report=openspec/changes/<task_id>/reviews/openspec-review-report.md`
7. **退出条件**：删除 `Outside Voice 已询问并完成（ran / 用户跳过 / 宿主无法运行已标注）` 一条。
8. **上下文压缩恢复**：
   - 重载清单里删除 `reviews/openspec-review-report.md（若有）`
   - `停在 Step 5.1 / 5.2 → 先完成 5.3 消化（未消化 Critical 不得完成）` → `停在 Step 5.1（主审） → 先完成 5.2 消化（未消化 Critical 不得完成）`

### 3.2 `assets/zh/skills/coding/tasks/SKILL.md`

改动点（version 0.9 → 0.10）：

1. **HARD-GATE**：删除 `禁止跳过 Step 7 Outside Voice 询问（…）—— ⚠️ 随 Step 7 一并仅在 normal / strict 档适用` 这一条。
2. **HARD-GATE 档位分叉表**：`独立主审 + Outside Voice（Step 7）` 单元格改为 `独立主审（Step 7）`。
3. **标识约定**：删除 `Outside Voice 报告（若运行）：openspec/changes/<task_id>/reviews/openspec-review-report.md` 一行。
4. **Step 7 主审**：删除整个 `#### 7.2 Outside Voice（询问后可选）` 小节（含末尾「宿主无 subagent 时主审已在 6.1 阻断…」）。
5. **Step 8 消化**：删除 OV 引用：
   - `DONE` 行 `处理 OV（若有）后进 Step 9` → `进 Step 9`
   - `DONE_WITH_CONCERNS` 行删除 `再询 OV`
   - 删除 `若有 OV：与主审 tension / P0/P1 按 outside-voice 用户主权逐条决策；禁止自动改 tasks。` 一整段。
6. **Step 9.1 完成**：删除两条 `--set`：
   - `--set "runtime.tasks.outside_voice=<ran|skipped:<reason>>"`
   - `--set runtime.tasks.outside_voice_report=openspec/changes/<task_id>/reviews/openspec-review-report.md`
   - 删除 `⚠️ outside_voice 与 outside_voice_report 成对写入（…）` 注释段；`tweak` 档注记里的 `outside_voice 写 skipped:tweak 档豁免独立主审`、`outside_voice_report 写 —` 一并删除。
7. **退出条件**：删除 `normal / strict 档：Outside Voice 已询问并完成（ran / 用户跳过）` 一条。
8. **上下文压缩恢复**：删除重载清单里的 `reviews/openspec-review-report.md（若有）`。

### 3.3 `assets/zh/policies/outside-voice.md`

收敛到 plan 单阶段：

1. 开头 `由 plan / design / tasks 在主审 subagent 报告落盘后执行` → `由 plan 在主审 subagent 报告落盘后执行`。
2. 「何时执行本协议」表格 3 行（plan/design/tasks 主审 agent + 主审报告）→ 仅保留 plan 一行。
3. Step OV-4 报告命名表 3 行 → 仅保留 plan 一行。
4. 「消化顺序」第 3 条 `阶段技能声明了档位表时按其执行（plan 5.3：strict 直接重派 / tweak 不跑）` 保留（plan 仍适用）。

### 3.4 `test/ts/coding-review-output-contract.test.ts`

1. 版本断言：`expectedVersions` 里 `design: '0.7'` → `'0.8'`、`tasks: '0.9'` → `'0.10'`。
2. 「三处主审均在派发前准备目录」用例：design 主审切片终点 `end: '#### 5.2 Outside Voice'` → `'#### 5.2 消化'`；tasks 主审切片终点 `end: '#### 7.2 Outside Voice'` → `'### Step 8：消化评审结论'`。
3. 「三处 Outside Voice 均由子代理自写…」用例：改为「一处 Outside Voice」，`cases` 仅保留 plan（`start: '#### 5.3 同行评审', end: '#### 5.4 消化'`），移除 design / tasks 两条。用例名同步改。

### 3.5 `docs/design/coding-workflow-flows.md`

仅收敛 OV 引用（该文档步骤号已陈旧，属既有问题，不在本次范围）：

- 删除 design 流程图的 `D41 --> D42["Step 4.2 Outside Voice（询问后可选）"]` 节点及其后续连线。
- 删除 tasks 流程图的 `K6 --> K62["Step 6.2 Outside Voice（询问后可选）"]` 节点及 `K62 --> KC7` 连线（改 `K6 --> KC7`）。
- 汇总表 `plan | 4.3 | Outside Voice 复杂度建议` 保留；`tasks | 7 | 独立主审 tasks-review-agent + Outside Voice 询问` → 删 `+ Outside Voice 询问`。
- 第 68 行「同上 + 可选 Outside Voice」→「同上」。

### 3.6 `CHANGELOG.md`

在未发布段加一条 `fix`/`refactor` 条目，说明 coding 工作流 OV 收敛到 plan 单阶段，design/tasks 移除 OV。

## 4. 假设与决策

- **strict 档仍保留 plan OV**：strict = 防御纵深，plan 是决策最重时点，OV 在此保留；只砍 design/tasks 的 OV。
- **主审全保留**：三个主审 agent 审不同粒度产物，不动。
- **`openspec-ov-review-agent` 文件与安装逻辑不动**：plan 仍用 OV，`src/core/hooks/session-start.ts` 的 `REVIEW_AGENTS` 名单、`agents-install`/`install-layout` 测试均不变。
- **`runtime.design.outside_voice` / `runtime.tasks.outside_voice` 类型字段保留**（`task-state.ts` 中为可选字段，无其他读取方），仅停止在 SKILL.md 写入；不删 TS 字段以最小化改动面。
- **英文版不处理**：`assets/en/skills/coding/{plan,design,tasks}` 不存在，仅中文版。
- **不新建 docs/plans/ 文档**：本方案本身是 SKILL.md 行为变更，CHANGELOG 记录即可。

## 5. 验证

```bash
npx vitest run test/ts/coding-review-output-contract.test.ts   # 先跑契约测试，确认 OV 断言与版本断言全绿
npx vitest run test/ts/agents-install.test.ts test/ts/install-layout.test.ts   # 确认 agent 安装不受影响
pnpm lint          # ESLint（本改动不涉及 src/，预期无告警）
```

手工核对项：

- `design/SKILL.md` 与 `tasks/SKILL.md` 全文 grep `Outside Voice` / `outside_voice` / `openspec-review-report` 应**零命中**（plan SKILL.md 仍保留）。
- `outside-voice.md` 的「何时执行本协议」与 OV-4 表格只剩 plan 一行。
- `docs/design/coding-workflow-flows.md` 中 design/tasks 流程图不再出现 OV 节点。

## 6. 实施顺序

1. 改 `design/SKILL.md`（3.1）与 `tasks/SKILL.md`（3.2）
2. 改 `outside-voice.md`（3.3）
3. 改测试（3.4）
4. 改 `docs/design/coding-workflow-flows.md`（3.5）
5. 改 `CHANGELOG.md`（3.6）
6. 跑 5 节验证命令，全绿后收尾
