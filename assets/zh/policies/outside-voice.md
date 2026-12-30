# 同行交叉评审（Outside Voice）协议

由 **plan** / **design** / **tasks** 在主审 subagent 报告落盘后执行。挑战主审结论的 subagent 固定为 `openspec-ov-review-agent`。

## 核心定位

- 同行交叉评审 **挑战主审报告 + 提案材料**，不是代码评审，也不是重做主审。
- 读代码仅用于验证材料中的引用或「复用现有能力」假设（见 agent 六道防线）。
- **默认询问用户**是否启动；AI 可按复杂度给建议，**不得代决跳过或强制启动**。
- **例外（档位优先）**：阶段技能按 `workflow.mode` 声明了档位表时，以该表为准 —— `plan` 5.3 即 `tweak` / `normal` 不执行（落 `skipped:tier=<档>`）/ `strict` 必须执行。本节 OV-1 / OV-2 的默认询问仅适用于**未声明档位表**的阶段。

## 何时执行本协议

主审已落盘且可读：

| 阶段 | 主审 agent | 主审报告 |
|------|------------|--------------------------|
| plan | `openspec-artifact-review-agent` | `openspec/changes/<change_id>/reviews/openspec-review-report.md` |
| design  | `detailed-design-review-agent`  | `openspec/changes/<change_id>/reviews/design-review-report.md` |
| tasks   | `tasks-review-agent`    | `openspec/changes/<change_id>/reviews/tasks-review-report.md` |

然后：`read_file` 本文件（或已安装的 `./policies/outside-voice.md`），按下列步骤。

## Step OV-1：复杂度建议（仅建议）

根据当前 change 材料判断，在决策点中写明建议强度：

| 信号 | 建议文案 |
|------|----------|
| 多模块 / 跨层架构 / 高风险接口 / plan 顶层任务数 ≥5 / design 含多项专项 | 强烈建议（变更范围大、交叉评审有助于发现盲区） |
| 单模块、中等任务量 | 建议（有一定复杂度） |
| 纯配置 / 文档 / 单文件小改 | 可跳过（交叉评审收益有限） |

## Step OV-2：用户决策点

按 `./policies/decision-point.md` 暂停：

```text
主审已完成。是否启动 独立同行交叉评审（openspec-ov-review-agent）？

建议: <上表文案>

A. 启动同行交叉评审
B. 跳过
```

- 选 **B** → 在既有阶段 state / 会话结论记录 `skipped:<reason>`，进入消化主审结论；**不得**为记录跳过而修改主审报告。
- 选 **A** → 进入 OV-3。
- 用户口头「跳过评审 / 跳过交叉评审 / 跳过同行评审 / skip outside voice」等 → 同 B。

**自动跳过（不必询问）仅当：**

- 宿主 `subagent-probe` 为 `inline` / `unsupported`（无独立 subagent）→ 标注 `同行交叉评审: 未运行（当前平台不具备子代理(subagent)派发能力`，**禁止 inline 假跑**。

> 此条**不适用于** `strict` 档：档位表要求必须执行时，无 subagent 由阶段技能（`plan` 5.3）阻断，不在此静默跳过。

## Step OV-3：派发

1. 按启动模板填充 `task_description`：
   - **tasks 阶段**：`skills/tasks/prompts/main-review-summary.tmpl.md`（五类结构化 findings 摘录）
   - **plan / design 阶段**：`templates/outside-voice-prompt.tmpl.md`（通用 findings 摘录）
2. 调用 `polaris{{SKN_SPR}}subagent-dispatch` 派发 `openspec-ov-review-agent`（init 已装到 `.<platform>/agents/`），`agent` 取 probe 结果中 `id=openspec-ov-review-agent` 的项；填充后的模板作为 `task_spec.task_description`。
3. `task_description` **必须**含：`Change`、`Stage`、`PrimaryReport`（主审报告路径）+ 主审 findings 摘录；`Materials` 由 `task_spec.materials` 数组承载（不含主审报告，因其已在 `PrimaryReport` 字段）。
4. **禁止**把用户对主审发现 findings 的采纳/拒绝决策喂给 challenger（保独立性）。
5. **增量模式（修订轮）**：主审因修订重跑而再次派 OV 时，`task_description` 追加一行 `RevisionScope: <本次修订点清单（修订的节 / 条目，逐条列出）>`；challenger 只核对「修订点是否引入新问题 + 修订是否波及未修订部分」，**不整份重新挑战**。首轮派发不带此行（整份挑战）。

## Step OV-4：回读与可信度门禁

报告只能由 `openspec-ov-review-agent` 自写 `output_path`（由调用方在 `constraints.output_path` 注入，**以各阶段技能 SKILL.md 的 `output_path` 为唯一来源，本节不复制其拼写**）。

主代理确认 `result.artifact_path` 指向本次 `output_path` 后 `read_file` 实际报告。路径不符、文件缺失或为空、SubAgent 以全文回报替代落盘，均视为无效 OV；**禁止**主代理代写、补写、格式化或覆盖报告。

采纳前先核对 `Meta.change_id` / `stage` / `primary_report` 与本次派发一致，再检查下列四项。任一项失败 → 整份 OV 作废，记录「Outside Voice 输出不符合防线要求，已跳过」：

1. 含 `CODE READING PLAN`（或明确「无代码读取计划」）
2. 含 `CODE READING AUDIT`
3. 每条 finding 有溯源标签；`[verified-by-code]` 含路径；`[verified-by-search]` 含 query
4. 兜底搜索次数 ≤3（能从 AUDIT 判断时）

## 用户主权铁律

- OV findings **不得**自动写回 `detailed-design.md` / `tasks.md` / 主审报告结论。
- 与主审冲突（tension）→ 父 skill 用 decision-point **逐条**展示双方立场，用户明示后才修订产物。
- 跨模型/双审一致 = 强信号，**不是**自动应用许可。

## 消化顺序

1. 先处理主审 STATUS / Verdict（BLOCK / Critical 等）
2. 再处理 OV 中与主审的 tension 及 P0/P1
3. 修订产物后若触及主审范围 → 重跑主审 agent；OV 是否重跑按**档位表 + 上一轮是否已运行**裁定（阶段技能 `plan` 5.4 / `design` 5.3 / `tasks` Step 8 的口径为准）：仅当上一轮 OV 已运行（`outside_voice=ran`）才再派，且走 **OV-3 增量模式**（`RevisionScope` 限定修订点，不整份重新挑战）；上一轮未运行（首轮跳过 / 档位未执行）→ 修订轮不补问。
