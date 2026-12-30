# coding 族独立评审 agent 的多轮重复审计

> 日期：2026-12-21 · 范围：`assets/zh/skills/coding/**` 中的**独立 subagent 评审**（`*-review-agent` / `openspec-ov-review-agent` / 独立代码评审）
> 状态：**§7 为最终裁定与总体方案**（全批次合并视图在 §7.5：①②③④⑤⑥⑦全部已落改——①已被④替换）；§2.1/§3/§4/§6.1 的「条件降级」路线已被 §7 推翻，仅存决策过程；§8 为落地前核对记录与问题清单；§9 为 OpenSpec 官方/社区对标记录

## 0. 与既有审计的边界

本报告只覆盖**独立评审 agent 之间的职责重叠与多轮重复**。两个相邻问题已有专门文档，此处不重复：

| 既有文档 | 覆盖范围 | 本报告不涉及 |
|---|---|---|
| [2026-10-16-plan-review-optimization-plan.md](./2026-10-16-plan-review-optimization-plan.md) | plan 主审的负载与分段派发、失败降级 | plan 5.2 分段/一次性、2500 行阈值 |
| [2026-11-26-coding-human-checkpoint-audit.md](./2026-11-26-coding-human-checkpoint-audit.md) | 人工检查点（decision-point）的数量、冗余、职责 | specify 8 阻塞点、plan 3.3 双重确认、review_mode 派生、premise 粒度 |

本文聚焦的是这两份都没碰的问题：**评审 agent 之间审了同一件事**，以及**修订触发的整链重跑**。

---

## 1. 独立评审 agent 全景（5 个）

| 阶段 | agent | 审的产物 | 关注点 |
|---|---|---|---|
| plan | `openspec-artifact-review-agent` | proposal / specs / design / tasks 四件套 | 沿 DAG 边的可追溯性（越界/遗漏/闲置/矛盾） |
| plan | `openspec-ov-review-agent`（OV） | 同上 + 主审报告 | 交叉挑战主审结论 |
| design | `detailed-design-review-agent` | detailed-design + 专项设计 | 实现方案、风险、测试策略、边界 |
| design | `openspec-ov-review-agent`（OV） | 同上 + 主审报告 | 交叉挑战 |
| tasks | `tasks-review-agent` | tasks.md | scope-challenge + 四节（架构/代码质量/测试/性能） |
| tasks | `openspec-ov-review-agent`（OV，仅 strict） | 同上 + 主审报告 | 交叉挑战 |
| verify | 独立代码评审（subagent） | diff + specs + tasks | 正确性/安全/规格一致性/幻觉模式/副作用/边界 |

另有三个**非独立**评审（不参与本报告的"重复"判定，但列全以免误判）：`openspec-artifact-mechanical-check-agent`（机械终检）、`tasks-lint.mjs` / `intention-validate.mjs`（lint）、主代理自审。

---

## 2. 反复评审的三个根源

### 2.1 跨阶段关注点重叠（真冗余）

> ⚠️ 本节「按 `runtime.design.status` 条件降级」的处方已被 §7 落点归位**取代**（删除条件机制，Section 1/2/4 无条件迁入 design 评审）。问题诊断仍有效，处方过时，保留作决策记录。

`tasks-review-agent` 的 [four-section-review.md](../../assets/zh/skills/coding/tasks/policies/four-section-review.md) 四节里，Section 1（架构）、Section 2（代码质量）、Section 4（性能）评的是**方案质量**，不是**计划质量**。

而方案质量在 design 已深化时已被 `detailed-design-review-agent` 审过一遍。于是同一批设计决策被评了两次：design 评审审"设计对不对"，tasks 评审又审一遍"架构/代码质量/性能"。

真正属于"计划评审"的只有 scope-challenge（0.1–0.6）+ Section 3（测试评审）+ 可执行性（Files/Interfaces/验证命令自洽）。**Section 1/2/4 应降级为"仅当 design 未深化时才有价值"**——判据是 `runtime.design.status`（`completed` / `skipped` 二选一），**不是** `workflow.mode`：

| `runtime.design.status` | Section 1/2/4 |
|---|---|
| `completed`（detailed-design.md 已由 design 评审覆盖） | 跳过，重复劳动 |
| `skipped`（无 detailed-design.md） | 保留，这是唯一的方案质量评审 |

- `normal` / `tweak` 档无 design 阶段 → 恒为 `skipped` → 恒保留。
- `strict` 档 design 可在 plan 6.1 被用户选 B 跳过；**唯一例外**是 `risk_level=critical` 时 plan 6.1 只保留 A（深化），必为 `completed` → 必跳过。

复杂度三档（`trivial` / `standard` / `critical`）对一个任务互斥、3 选 1，故 `critical` 只走"强制深化"这一条边，不存在"既 completed 又 skipped"的中间态。

### 2.2 修订触发整链重跑，OV 无增量机制

三处主审的修订循环都是"改产物 → 重跑整条链"：

| 阶段 | 修订后重跑范围 |
|---|---|
| plan 5.4 | 重跑 5.1 机械终检 + 重跑 5.2 主审（最多 3 轮）+ **再询 OV** |
| design 5.3 | 重跑 5.1 主审（最多 3 轮）+ **再询 OV** |
| tasks Step 8 | 重跑 lint + 重跑 7.1 主审（最多 3 轮）+ **再询 OV** |

主审已做增量核验（`PriorFindings` 只核验修订点），但 **OV 重跑是整份重新挑战，无任何增量机制**。这是"改一个小点 → 又冒出一轮完整交叉评审"的直接来源。strict 档下一次修订会触发「机械终检 + 主审 + OV」三连。

### 2.3 BLOCKED 与 NEEDS_CONTEXT 未分流

tasks-review-agent 的 STATUS 有 `BLOCKED` / `NEEDS_CONTEXT` 两态，但 [tasks/SKILL.md Step 8](../../assets/zh/skills/coding/tasks/SKILL.md) 对两者处置相同：「改 tasks → lint → 重跑 7.1」。`NEEDS_CONTEXT` 的本义是"派发前材料没给全"，应回填信息，不是改产物再重审——当前把"信息不足"和"真缺陷"同样对待，造成"信息不足 → 改 → 重审 → 又信息不足"的空转。

---

## 3. 逐项必要性判定

| 评审 | 判定 | 理由 |
|---|---|---|
| lint / 机械终检 | 必要，保留 | 机械校验，零成本，防结构性错误 |
| 各阶段独立主审 agent | 必要，保留 | 生成方自审看不见自己的洞，是流程命门 |
| tasks 评审 Section 1/2/4 | 冗余，**归位**（原判「降级」已被 §7 取代） | design 已审过方案质量；tasks 应只审可执行性；规则无条件迁入 design 评审 agent |
| Outside Voice | 保留但改触发 | 交叉评审有价值，但"每次修订整份重跑"过度 |
| 主审"最多 3 轮" | 必要但联动 STATUS | 反复常因 NEEDS_CONTEXT 被当 BLOCKED 空转 |
| normal 档 OV | 默认跳过 | 中等需求无专项设计，交叉评审边际价值低 |

---

## 4. 优化建议（按性价比排序）

1. **tasks 评审收缩关注点**：`strict` 档（design 已深化）下，Section 1/2/4 跳过或降为"仅核对 detailed-design 是否已覆盖"，保留 scope-challenge + 测试评审 + 可执行性。省掉 strict 档一轮实质重复。（⚠️ 处方已被 §7 落点归位取代：不做条件收缩，直接迁移归属）

2. **OV 改增量触发**：主审 PASS 且无 Critical 时，OV 只核验"修订点是否引入新问题"；主审 BLOCK 时才整份交叉。当前"每改必整份反审"是反复评审的最大成本来源。

3. **BLOCKED / NEEDS_CONTEXT 分流处置**：`NEEDS_CONTEXT` → 回填材料，不重跑整条评审链；`BLOCKED` → 才走"改产物 → 重审"。

4. **normal 档 OV 默认跳过**（现为"询问"，建议改为不执行），并强化 build/verify 的"去重"从软声明变硬口径：verify 只审 build 之后新增的 diff。

---

## 5. 落点（批次①②③已执行，明细已并入 §7.5 合并视图）

> ⚠️ 批次①的「条件降级」机制已被 §7 最终裁定**替换**（落点归位，删除条件跳过，见 §7.5 批次④）；批次②③不受影响，继续生效。

仅中文版（`assets/zh/skills/`）；英文版暂不处理，未同步前不写 Changelog。

---

## 6. 后续复审裁定：条件降级 vs 落点归位（2026-12-21 复审）

### 6.1 裁定结论（⚠️ 已被 §7 二次复审推翻，仅存档）

**批次①的条件降级机制保留**（`runtime.design.status` 驱动 Section 1/2/4 跳过，现状不动）。
「落点归位」备选方案记录于 §6.3，待后续裁定后再议。
→ **2026-12-21 二次复审裁定：采纳落点归位，删除条件降级机制，见 §7。**

### 6.2 复审论点（支持归位的证据，已被 §7 采纳）

- **收益矩阵**：条件机制的唯一收益是 strict-completed 场景去重；normal 档（design 恒为 `skipped`）**恒执行** 1/2/4，而架构清单（扩展性/单点故障/N+1）对一份 tasks.md 无可答项——产出要么 N/A 刷屏、要么评审者臆造架构，信号弱。
- **成本**：`design_status` 需穿透派发链（tasks SKILL Step 7.1）；同一评审 agent 的标准随运行时分叉，测试与审计变难；与档位体系（`workflow.mode`）平行的第二个评审深度控制面。
- **下游补偿**：normal 档高层方案合理性由 plan 主审 D4/U1 承担（审 design.md，有真方案可审）；实现层架构/性能问题由 verify 独立代码评审兜底（审实际 diff，信号强于审任务清单）。
- **取舍显式化**：strict 档 plan 6.1 选 B 跳过深化 ⇒ 本变更不做方案质量主审——这应是决策文案里的显式后果声明，而非评审规则内的隐藏条件（`risk_level=critical` 时 6.1 本就不给 B，敞口有界）。

### 6.3 落点归位方案（✅ 已采纳，并入 §7 总体方案）

归位后各阶段评审范围：plan = 意图转换 + 全链一致性 + 高层方案合理性；design = 深化正确性 + **方案质量清单（原 Section 1/2/4 迁入）**；tasks = 纯计划质量（范围挑战 + 测试评审 + 可执行性 + 批次拓扑）。

| # | 改动 | 文件 |
|---|---|---|
| 1 | 删 Section 1/2/4 与跳过条件头；Section 3 并入 `test-review-methodology.md` 后删除本文件（「四节」名不副实） | `tasks/policies/four-section-review.md` |
| 2 | 删报告 Section 1/2/4 节与 S6 性能维；必读标准减为三份；S2 增批次拓扑标准；输入不再需要 `design_status` | `agents/tasks-review-agent.md` |
| 3 | 新增 S6「方案质量」维，清单取自原 Section 1/2/4（架构边界/耦合/单点、N+1/缓存、DRY/技术债、分发架构、生产失败场景），适配设计文档语境 | `agents/detailed-design-review-agent.md` |
| 4 | Step 7.1 task_description 删 `design_status` 行及跳过注释 | `tasks/SKILL.md` |
| 5 | strict 选 B 的后果显式化：「跳过深化 ⇒ 本变更不做方案质量主审」 | `plan/SKILL.md` 6.1 |
| 6 | 本文档批次①落点表修订 + CHANGELOG | 本文档等 |

### 6.4 复审确认的新缺口：批次拓扑无评审关口（✅ 已裁定，并入 §7 批次⑤）

执行批次（`## N.`）是 build 逐批派发 subagent 的边界，但批次规则目前**只存在于 writer 侧**（tasks SKILL 5.2/5.3），三道关口均不覆盖：

| 关口 | 现状 |
|---|---|
| `tasks-review-agent` S0–S6 | 仅 S2.2 符号级 Consumes/Produces 链、S4.1 模块依赖方向；无「拓扑无环 / 单批 ≤8 / TDD 任务不跨批 / 技术项独占最早批」 |
| 自审 6.1 五项 | 无批次拓扑项 |
| `tasks-lint.mjs` | 仅查 Constitution Audit / git commit / superpowers header / 代码块占比 / Documentation Sync / TDD 五步结构 |

建议：`tasks-review-agent` S2 增批次拓扑标准（拓扑无环、批次边界符合 5.2 规则、Consumes 引用不跨未完成批次）。可独立于 §6.3 先行落地。状态：**已裁定，见 §7 批次⑤（含 lint 机判项与自审补项）**。

---

## 7. 最终裁定与总体方案（2026-12-21 二次复审，覆盖 §6.1）

### 7.1 裁定

**采纳落点归位，删除条件降级机制。** 核心原则一句话：**评审规则跟产物走，评审深度跟档位走。**

- 哪个阶段产出的产物，其评审规则就无条件放在该阶段的评审者内；不允许用运行时条件（`design_status`）在下游阶段开关上游阶段的评审规则。
- 评审深度不足的问题由**档位机制**表达（normal 无 design 阶段、`risk_level=critical` 强制深化），不由 tasks 评审兼任设计评审来兜底。
- 与本仓库工程约定一致（AGENTS.md：不留兼容层 / fallback、组件职责清晰分离）：§6.1 保留的条件跳过本质是给「Section 1/2/4 放错归属地」打的补丁，归位后补丁与被补丁的问题一起消失。

### 7.2 裁定依据

1. **跳过前提无判据背书**：`four-section-review.md` 跳过条件声称「方案质量评审由 design 阶段承担」，但 `detailed-design-review-agent` S1–S5 只评完备性/一致性/可实施性，**没有方案质量维度**——strict+深化路径上，DRY/代码组织、N+1/缓存/热点、架构边界/单点故障在深化评审中无对应维度（失败场景仅 S5.1/S5.2 部分覆盖主失败模式与迁移回滚，不构成方案质量维度）。条件机制掩盖了真缺口。
2. **间接评审信号弱**：tasks 阶段产物是 tasks.md，让评审者从任务清单反推架构/性能再做判断（§6.2 已论证：N/A 刷屏或臆造架构），本就是低可靠度评审。
3. **契约耦合**：`design_status` 穿透派发链，同一评审 agent 的标准随运行时分叉，测试与审计困难；与档位体系平行的第二个评审深度控制面应当消除。
4. **三类条件须区分**（归位只删第一类，后两类保留）：

| 条件类型 | 例子 | 处置 |
|---|---|---|
| 规则开关条件（按上游阶段状态启停评审规则） | `design_status=completed` → 跳过 Section 1/2/4 | ❌ 删除 |
| 材料存在性条件（有输入才对照） | 若有 detailed-design.md 则核对模块覆盖（S1.2） | ✅ 保留 |
| 档位条件（按风险裁剪流程） | tweak 豁免主审、strict 强制 OV | ✅ 保留，单源于各 skill 档位分叉表 |

### 7.3 显式代价与护栏（决策记录，防回塞）

归位后，**normal 档与 strict+跳过深化路径上，详细级方案质量不再有专门主审**，由两层既有机制兜底：

- 高层方案合理性：plan 主审 D4/U1（审 design.md，有真方案可审）；
- 实现层架构/性能：verify 独立代码评审（审实际 diff，信号强于审任务清单）。

**接受此代价**：评审深度与风险档位成正比是既有设计哲学；`risk_level=critical` 时 plan 6.1 本就不给 B（敞口有界）。**若日后发现漏审造成实际事故，修的是 specify 判档信号表（`risk-signals.md`），禁止把设计评审规则塞回 tasks。** strict 选 B 的后果须在 plan 6.1 决策文案中显式声明（批次④第 5 项）。

### 7.4 归位后各阶段评审范围

| 阶段 | 评审产物 | 无条件拥有的规则 |
|---|---|---|
| plan | 四件套 + intention | 意图对齐 / 全链一致性（越界/遗漏/闲置/矛盾）/ 防幻觉 + **高层**方案合理性（D4 保留——design.md 是 plan 自己的产物，评它不属错位） |
| design | detailed-design + 专项 | 现有 S1–S5 + **新增 S6 方案质量**（承接原 Section 1/2/4：架构边界/耦合/单点、生产失败场景、DRY/过度工程、N+1/缓存/热点、分发架构） |
| tasks | tasks.md | 范围挑战 + 覆盖一致性 + 可执行性 + **批次拓扑** + TDD 标注 + 测试评审（原 Section 3） |

tasks 侧现有 S 表去留：S4.1（依赖方向）/ S4.2（粒度）/ S4.3（失败模式的测试与错误处理**落点**）评的是任务图本身，属计划质量，**保留**；S6 性能是变相设计判断，**删除**（迁入 design）。

### 7.5 总体落点表（批次①—⑦合并视图）

#### 批次①（✅ 已落改，机制已被批次④替换）

tasks 评审 Section 1/2/4 按 `runtime.design.status` 条件收缩（completed 跳过 / skipped 保留）。该机制由下方批次④落点归位替换，执行明细存档于 §5。

#### 批次②③（✅ 已落改，继续生效）

| 批次 | 改动 | 文件 |
|---|---|---|
| ② | OV 增量触发（OV-3 只核「修订点是否引入新问题」）+ `NEEDS_CONTEXT` 分流（回填材料，不改产物不重跑） | `tasks/SKILL.md` Step 7/8、`design/SKILL.md` Step 5、`plan/SKILL.md` Step 5.3/5.4 |
| ③ | normal 档 OV 默认跳过（不询问、不派发） | `plan/SKILL.md` 5.3、`tasks/SKILL.md` 7.2 |

#### 批次④：落点归位（替换批次①机制，✅ 已落改 2026-12-21）

| # | 改动 | 文件 |
|---|---|---|
| 1 | Section 3 并入 `test-review-methodology.md`——§8 已核对两者重复（7 步精简版 / 回归铁律 / 分类语言单源 / 单一产物原则在 methodology 均有完整版），**实际为纯删除**；仅 methodology 首行「在 Section 3『测试评审』中」去掉「Section 3」编号锚。随后**删除** `four-section-review.md`（「四节」名不副实） | `tasks/policies/four-section-review.md`、`tasks/references/test-review-methodology.md` |
| 2 | 必读标准四份减为三份（scope-challenge / engineering-mindset / test-review-methodology）；删 S6 性能维与报告 Section 1/2/4 节；输入契约删 `design_status`；STATUS 硬约束表同步（DONE 条件去掉 S6）；S4 保留并注明「计划层面」；连带：前置失败表「四份标准文件」行改三份、执行流程 Step 2/5 去 four-section 引用、报告模板「## Section 3 测试评审」节名改「## 测试评审」（编号失锚） | `agents/tasks-review-agent.md` |
| 3 | 新增 S6「方案质量」维（清单取自原 Section 1/2/4，适配设计文档语境；无性能触及时允许 N/A）；Verdict 硬约束表同步（S6 FAIL → APPROVE_WITH_CONCERNS 档） | `agents/detailed-design-review-agent.md` |
| 4 | Step 7.1 `task_description` 删 `design_status` 行及跳过注释；materials 删 `four-section-review.md` 条目 | `tasks/SKILL.md` |
| 5 | 6.1 B 分支后果显式化：「跳过深化 ⇒ 本变更不做方案质量主审（高层方案已由 plan D4/U1 评审）」，同步 B 分支 `runtime.design.review_report` 的 skipped 理由文案；顺带修 B 选项笔误「详细任何规划阶段」→「详细任务规划阶段」 | `plan/SKILL.md` |
| 6 | **版本升级契约**：plan / tasks SKILL frontmatter `version` minor +1，并同步 `coding-review-output-contract.test.ts` 的 `expectedVersions`（漏改必挂 CI）；design SKILL 本批不动、版本不变（agent 文件无版本字段，不涉及）。⚠️ ⑤已落地后 tasks 基线为 **0.11**，④落改时 tasks/plan 各再 +1 并同步测试 | `assets/zh/skills/coding/{plan,tasks}/SKILL.md`、`test/ts/coding-review-output-contract.test.ts` |

#### 批次⑤：批次拓扑评审关口（✅ 已落改 2026-12-21）

| # | 改动 | 文件 |
|---|---|---|
| 1 | S2 增批次拓扑标准：拓扑无环、批次按依赖分层（Consumes 为空 → 最早批）、单批顶层任务 ≤8、TDD 用例清单+五步不跨批、混合 change 技术项独占最早批且被业务任务 Consumes 显式引用 | `agents/tasks-review-agent.md` |
| 2 | 6.1 自审增第 6 项：批次划分自检（同上判据，writer 侧先自查） | `tasks/SKILL.md` |
| 3 | lint 增机判项：批次编号连续、单批顶层任务 ≤8。⚠️ 影响面：plan 5.1 机械终检对**粗骨架**跑同一 lint——粗骨架模板同为 `## N.` 结构，判据两态通用，落地时须用 plan 模板样例回归验证 | `src/core/hooks/tasks-lint.ts` |
| 4 | 扩展 tasks-lint 单测（现有覆盖在 `hooks-rest.test.ts`），补批次判据正反例 | `test/ts/hooks-rest.test.ts` |
| 5 | plan 粗骨架模板强制规则补「单批顶层任务 ≤8」——lint 对粗骨架/细计划两态同判、无档位概念，plan 侧现无此规则文档（§8 核对），不补则 plan 初稿被无文档依据的判据打回；已核对 plan 模板为 `## N.` 连续编号结构，机判可行 | `plan/templates/tasks-template.md` |

> 落地记录（2026-12-21）：⑤.2 触发版本契约，tasks SKILL `version` 升至 **0.11** 并同步契约测试；lint 新判据对无 `## N.` 数字组头的文档自动跳过（兼容旧格式，plan 模板样例已回归验证）；`format:check / lint / build / test`（869 用例）全绿。

#### 批次⑥：命名与引用清理（✅ 已落改 2026-12-21，与批次④同批落地）

> 落地记录（2026-12-21）：④⑥ 同批完成。tasks-review-agent 输出模板收口为 S0–S5（删 Section 1/2/4 节、S6 性能维与孤立 S6.2 残行，`## Section 3 测试评审`→`## 测试评审`，STATUS 硬约束 DONE=S0–S5 全 PASS，materials 重编号为 13 项）；detailed-design-review-agent 新增 S6 方案质量维（五条判据 + 整维 N/A 口径，前置失败「五维」→「六维」，Verdict 硬约束同步：S6 FAIL → APPROVE_WITH_CONCERNS 档）；plan/tasks SKILL 版本 bump 至 0.11/0.12 并与契约测试一致；plan 6.1 B 分支代价显式化 + skipped 理由文案同步；全族残留扫描（`four-section|design_status|Plan Review Report|plan skill 消化`）运行时资产零命中（其余命中为历史记录与契约测试反向防护断言）；fixture 改名 scope-challenge.md。`format:check / lint / build / test`（869 用例）全绿。

| # | 改动 | 文件 |
|---|---|---|
| 1 | 「由 plan skill 消化」「Plan Review Report」→ tasks skill / tasks-review-report；「再继续 Section 1-4」→ 测试评审 | `tasks/policies/scope-challenge.md` |
| 2 | S4 T3「细化归属 Plan 阶段」→「细化归属 tasks 阶段」 | `agents/openspec-artifact-review-agent.md` |
| 3 | 全族残留扫描扩展到测试目录：`grep -rn "Plan Review Report\|plan skill 消化\|four-section" assets/zh/ test/ts/`。§8 已核对 `test/ts/skills-install.test.ts` L473/481 的 four-section-review.md 仅为 fixture 文件名（临时文件，不读真实资产，删除不断测试）→ 顺带改名；`CHANGELOG.md`、`docs/plans/2026-10-14-*.md` 为历史记录**不改** | `assets/zh/skills/coding/**`、`assets/zh/agents/**`、`test/ts/**` |

#### 批次⑦：外部对标增补（✅ 已落改 2026-12-21）

| # | 改动 | 文件 |
|---|---|---|
| 1 | 机械终检增 spec 级结构判据：`####` 场景头严格 4 个 `#`（官方明示 3 个 `#` 会**静默丢失场景**）、每个场景含 WHEN/THEN、Requirement 用 SHALL/MUST 措辞、新增 capability 的 Purpose 非空且非 TBD 占位（现有清单无任何 spec 级判据，§9 核对） | `agents/openspec-artifact-mechanical-check-agent.md` |
| 2 | plan 主审 S3 Design 表增判据：Open Questions 中影响 spec / 方案 / 拆解的问题必须已解决而非留白（对齐官方 design 指南；深化侧已有 S3.4，补高层侧） | `agents/openspec-artifact-review-agent.md` |

> 落地口径调整（2026-12-21）：SHALL/MUST 与 WHEN/THEN 随 `requirement_type`/语言而变（generator-prompt 明确 business 型用「用户行为」措辞），**不做机械判**、归语义主审（S2 正确性 / S4 歧义&可测）；`## Purpose` 本仓 spec 模板未强制，缺失不判 FAIL、存在时才查占位。机械判落地为两条：场景头恰 4 个 `#`（`### Scenario` 静默丢失）+ Requirement 数 ≤ Scenario 数。**顺带修复既有 bug**：速览块模板原 13 行，与 plan SKILL 校验的「共 14 行」存在 off-by-one——新增第 7 项后对齐，plan SKILL 无需改动。

#### 执行顺序与验证

- 顺序：批次①②③④⑤⑥⑦**全部已落改**（2026-12-21；①已被④替换，④⑥同批落地避免悬空引用）。
- 每批完成后：`pnpm format:check && pnpm lint && pnpm build && pnpm test`；`test/ts/coding-review-output-contract.test.ts` 涉及评审输出契约，④落地时同步核对。
- 仅改中文版（`assets/zh/`）；英文版暂不同步（沿用 §5 约定），未同步前不写 Changelog。
- 本文档 §5 已并入本合并视图（仅存批次①替换警示），§8 为落地前核对记录；批次④⑤⑥⑦落改后在各批次小节标注执行状态。

---

## 8. 落地前核对记录与问题清单（2026-12-21 综合更新）

### 8.1 已核实事实（逐项查证代码与测试）

| # | 核对项 | 结论 |
|---|---|---|
| 1 | `test/ts/coding-review-output-contract.test.ts`（L42-51） | **硬编码三技能版本号**（plan 0.10 / design 0.7 / tasks 0.10）；改 SKILL 必须同批 bump frontmatter `version` + 改测试 `expectedVersions`，漏改必挂 CI。对该测试其余断言（tasks 7.1 的 report 路径 / subagent 自写 / dispatch 门禁串）逐一核对，不涉及被删内容，归位改动不破坏契约 |
| 2 | `test/ts/skills-install.test.ts`（L471-484） | four-section-review.md 仅为 fixture 临时文件名，**不读真实资产**；删除真实文件不断测试，仅命名陈旧（批次⑥顺带改名即可） |
| 3 | `test-review-methodology.md` 与 four-section Section 3 重复度 | 7 步精简版、回归铁律、分类语言单源、单一产物原则在 methodology 均有完整版（L5 / L136-148 / L191-196）⇒ 批次④.1 实际为**纯删除** + methodology 首行去「Section 3」编号锚 |
| 4 | plan 粗骨架模板结构（`plan/templates/tasks-template.md`） | `## N.` 连续编号 ✓ 机械可判；但「单批顶层任务 ≤8」plan 侧无文档依据（现仅 tasks SKILL 5.2 有）⇒ 批次⑤.5 补模板规则；模板 L117 自述「可过 lint」与此一致 |
| 5 | `test/ts/hooks-rest.test.ts` | tasks-lint 用例在 L204 `describe('tasks-lint')`，批次⑤.4 落点正确 |
| 6 | agents frontmatter | 三个 review agent 均无 `version` 字段，agent 文件改动不触发版本契约 |

### 8.2 问题清单（均已并入批次④⑤⑥对应条目）

1. **版本升级契约遗漏**（批次④新增第 6 项）：原方案未列 SKILL 版本 bump 与契约测试 map 同步——直接执行会挂 CI。
2. **「并入去重」实为纯删除**（批次④.1 修订）：无需真正合并内容，仅 methodology 首行措辞修正。
3. **tasks-review-agent 连带改动点不全**（批次④.2 补充）：前置失败表四份→三份、执行流程去 four-section 引用、报告节名去「Section 3」编号。
4. **plan 粗骨架缺 ≤8 规则文档**（批次⑤新增第 5 项）：lint 上线即会打回无文档依据的 plan 初稿。
5. **§7.2 依据 1 表述过强**（已修正）：「失败场景无人评审」不准确——design S5.1/S5.2 已覆盖主失败模式与迁移回滚；准确缺口是 DRY/代码组织、N+1/热点、架构边界/单点故障。
6. **批次⑥扫描范围漏 `test/ts/`**（批次⑥.3 扩展）：fixture 改名 + 历史文档显式排除（CHANGELOG、2026-10-14 审计，按约定不动）。
7. **plan/SKILL.md 6.1 既有笔误**（批次④.5 顺带修）：「详细任何规划阶段」→「详细任务规划阶段」。
8. **文档状态标注残留**（本次已修）：§2.1/§3/§4/§5/§6.2 的过时口吻与「暂不执行」标注统一更新，避免读者从 §2 进入拿到被推翻的处方。

---

## 9. OpenSpec 官方 / 社区对标记录（2026-12-21 检索）

来源：[官方 spec-driven schema](https://openspec.dev/docs/schemas/spec-driven)、[官方 Quickstart](https://openspec.dev/docs/quickstart)、[dev.to 实测](https://dev.to/remybuilds/openspec-tutorial-2026-spec-driven-development-in-claude-code-step-by-step-1k4p)、[DZone 实测](https://dzone.com/articles/spec-driven-development)、[Harness Hub 评估](https://www.harness-hub.org/projects/openspec)、[Qase 对比](https://www.qase.io/blog/openspec-vs-tiden/)。

### 9.1 获外部佐证的既有结论（不改方案）

| 外部实践 | 本方案对应 |
|---|---|
| 官方 `validate` 只查结构；社区共识「propose 与 apply 之间的语义 review 是 OpenSpec 替你做不了的一环」 | 三段独立主审 subagent 正是补此环，方向正确 |
| 跨制品矛盾（proposal/design/tasks 互斥）无工具拦截，属官方公开 feature request | 已实现：DAG 分段四查（越界/遗漏/闲置/矛盾）+ 机械终检，领先官方 |
| 四件套对单文件修复是纯开销，社区一致建议跳过（有团队实测慢约 10 倍、bug 数不变） | tweak 档无四件套、normal 档 OV 跳过；§7.3「评审深度跟档位走」与社区共识一致 |
| 社区红线：verify 由写代码的同一 AI 执行属非独立验证 | §7.3 兜底依赖的 verify **独立**代码评审必须保持独立 subagent，不得退化为同会话自审 |
| spec 漂移是头号失败模式（Purpose TBD 占位躺数月无人补） | DocSync 末组强制回写四件套 + verify 对照 specs + ship artifact-backfill 三重对冲 |

### 9.2 对标发现的缺口（新增批次⑦）

1. **spec 级机械判据缺失**：官方 validate 查 `####` 场景头（3 个 `#` 会静默丢场景）、WHEN/THEN、SHALL/MUST、Purpose 非占位；我们的机械终检清单**无任何 spec 级判据**（grep 核对仅命中 design 组件映射 1 项）→ 批次⑦.1。
2. **高层 design 的 Open Questions 判据缺失**：官方要求影响 spec/方案/拆解的 Open Questions 必须先解决而非留白；plan 主审 D 表无此项（深化侧 detailed-design S3.4 已有）→ 批次⑦.2。

### 9.3 有意偏离（记录，不改）

- **DocSync 集中末组** vs 官方「测试与文档归各组自带、禁止堆最后一组」：官方针对功能文档/测试；我们的 TDD 模式测试已逐任务内联（五步节奏），末组 DocSync 回写的是 openspec 产物本身，集中收口合理。
- **强制闸门** vs 官方「fluid not rigid、无阶段闸门」：属产品定位决策（polaris 是一站式工作流平台，非 CLI 壳），流程成本已由档位体系对冲。
