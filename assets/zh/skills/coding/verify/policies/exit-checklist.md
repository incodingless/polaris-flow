# 收口清单 — 轻量 6 项 / 完整 7 项与规格漂移（verify 私有）

> 本文随 `verify` 安装（落在 `coding/verify/policies/`），不注入其他技能。
> 消费方：`verify/SKILL.md` Step 14。清单选择表在 SKILL.md；规格漂移 A/B/C 选项在本文 §3；本文承载两份清单逐项内容。
> 各检查项的口径唯一出处是对应 Step（编译 Step 4、测试 Step 7/11–13、意图 Step 5、评审 Step 15），本清单只引用不重复展开。

## 1. 轻量验证（14.1，6 项）

1. `tasks.md` 全部 `[x]`
2. 改动文件与 tasks 描述一致（`git diff --stat` / cached / `<base-ref>...HEAD` 对照）
3. 编译/构建通过 —— 结论见 Step 4
4. 测试执行与判读 —— 结论见 Step 7/11/12/13
5. 无明显安全问题（无硬编码密钥、无新增 unsafe）
6. 代码审查 —— 结论见 Step 15（= 「Step 15 已按 review_mode 处理完毕」）

**与 build 去重**：口径见 `./code-review.md` §1 范围条（聚焦 build 之后新增改动，不整份重审已审 diff）。
**跳过项**（轻量不做）：spec scenario 全覆盖、detailed-design 深度比对、纯 style 一致性、delta 与设计漂移检测。
**通过**：6 项全 OK，无 Critical/Major。**不通过** → 验证失败决策。报告：简表 6 项 + PASS/FAIL，写入 `verify-report.md`。

## 2. 完整验证（14.2，7 项）

若宿主提供 `openspec-verify-change`（或等价 OpenSpec 验证 skill）→ **必须**加载并按其指引执行；不可用则按下列清单内联验证（不得假装已加载）。

1. `tasks.md` 全部 `[x]`
2. 实现符合高层 `design.md` —— 结论见 Step 5
3. 实现符合 `detailed-design.md`（仅 `runtime.design.status=completed` 时检查；skipped 跳过）—— 结论见 Step 5
4. 能力规格场景可追溯通过（或明确记录未自动化项与手工结论）—— 结论见 Step 5
5. `proposal.md` 目标已满足 —— 结论见 Step 5
6. specs/detailed-design（若有）无未记录矛盾（Build 中改过 spec 的，detailed-design 须有对应记录）—— 结论见 Step 5
7. `detailed-design.md` 可定位且与当前 change 相关（仅 `runtime.design.status=completed` 时检查）

> 本 7 项是 verify 自身的检查表：normal/tweak 档无独立 exit-check 文件，其出口校验以各自 SKILL.md 退出条件为准；改本表项数不牵动它们。#2–#6 结论见 Step 5。本 7 项之外：编译见 Step 4、安全见 14.1 #5、测试见 Step 11–13、代码评审见 Step 15。

**不通过** → 验证失败决策。

## 3. 规格漂移（检查项 6，判定见 Step 5）

decision-point 单选，不得自动选：

| 选项 | 动作 |
|------|------|
| A | 在 `detailed-design.md` 追加 `## Implementation Divergence` 记录原因（本阶段允许产物；Step 2 只登记工作区状态，追加文件不构成失败）；`runtime.design.status=skipped` 时无此文件，改为在 `verify-report.md` 记录偏差 |
| B | 用户确认后回 build（或回 design/tasks，由用户选），更新设计与 specs |
| C | 确认偏差可接受，继续；报告中记录接受原因与影响 |