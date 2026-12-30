---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}tasks
description: "把已锁定的需求/设计拆解为可执行任务清单 tasks.md（含 TDD 标注）。由 intake 转交后执行本阶段；用户直接提出写实施计划、拆解任务、细化 tasks.md 的诉求时，从入口技能（tweak / normal / strict）进入。不要用于：澄清需求（走 specify）、生成提案四件套（走 plan）、写代码（走 build）。"
version: 0.13
---

# Polaris 工作流 - 阶段：任务规划（tasks）

<HARD-GATE>
本 skill **仅**负责：以**本档的规划依据**为唯一输入，覆写可执行的 `openspec/changes/<task_id>/tasks.md`，
经校验（`normal` / `strict` 档另加独立主审）后放行 build。

**档位分叉**（读 `state.yaml` 的 `workflow.mode`；本技能是**档位消费者**，**只读不覆盖**。本表是档位差异的**唯一源**，正文各 Step 按此执行、不再复述）：

| 项 | `strict` | `normal` | `tweak` |
|---|---|---|---|
| 规划依据（Step 2） | 四件套 + `detailed-design.md`（若深化） | 四件套 | 🔻 **仅 `intention.md`** |
| design 状态前置（Step 1） | **必查** | ⛔ **不查**（`design` 不在本档序列） | ⛔ **不查** |
| TDD 策略（Step 3） | 🔻 **不询问**，档位派生 `prefer_tdd` | 用户决策点 | 🔻 **不询问**，档位派生 `prefer_tdd` |
| 独立主审（Step 7.1） | **不可跳过**；宿主无 subagent → **阻断** | **不可跳过**；宿主无 subagent → **阻断** | 🔻 **本档豁免**（**非缺失**，勿补回） |
| Outside Voice（Step 7.2） | 🔻 **强制执行**（不呈现跳过选项；宿主无 subagent → 阻断，提示换平台或用户显式降档） | ⛔ **不执行** | 🔻 **本档豁免** |
| 定稿确认（Step 9.0） | ⛔ 不加（由主审 + 消化承担） | ⛔ 不加 | 🔻 **必做**（人工确认） |

- **禁止**未完整阅读本档规划依据（Step 2）就开始写计划（禁止凭对话记忆 / 口头一句话 / 只看粗骨架 tasks 拆任务）
- **禁止**未确认 design 状态就开始写计划（仅 `strict`；条件见 Step 1 入口校验）
- **禁止**跳过 Superpowers `writing-plans`（不可用则阻断；落地必须按 `./policies/plan-writing.md` §1 骨架模式）
- **禁止**未 `read_file ./templates/tasks-template.md` 就覆写 `tasks.md`
- **禁止**另写第二份实施计划（`docs/superpowers/plans/*.md` / `.polaris/tasks/*/implementation-plan.md` 等）——唯一主产物 = `openspec/changes/<task_id>/tasks.md`（覆写）
- **禁止**跳过 `tasks-lint.mjs` 或脑补核对
- **禁止**跳过 Step 7 主审 / 7.2 OV（档位适用性见上表；禁止主代理自审冒充独立主审）
- **禁止**在本阶段编写业务实现代码 / 调用 `/opsx:apply`（那是 build）
- **禁止**借机重写 `proposal.md` / 高层 `design.md` 的范围与架构结论；缺口只进 review 消化或回 design，不在本阶段静默改 Scope
- **禁止**写出规划依据中不存在的需求 / 模块 / 验收场景（YAGNI；多出来的任务 = 失败）
- **禁止** `normal` 档未获得用户对 TDD 策略的明确选择（decision-point）就进入 Step 5（`strict` / `tweak` 档位派生，不询问）
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]任务规划- 进入阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}tasks 技能。`

> **阅读模型**：本 SKILL.md 只承载入口、HARD-GATE、步骤骨架与跨阶段衔接；撰写细则在 `./policies/plan-writing.md` 与 `./policies/tdd-policy.md`，评审派发通用协议在 `./policies/review-dispatch.md`，到对应 Step 再读。

## 标识约定

| 项 | 路径 |
|----|------|
| **主产物（覆写）** | `openspec/changes/<task_id>/tasks.md` |
| 计划主审报告（Step 7.1 落盘） | `openspec/changes/<task_id>/reviews/tasks-review-report.md` |
| Outside Voice 报告（若运行） | `openspec/changes/<task_id>/reviews/tasks-ov-review-report.md` |
| 设计评审（只读，若有） | `openspec/changes/<task_id>/reviews/design-review-report.md` |
| 运行态 | `.polaris/tasks/<task_id>/state.yaml` |
| workflow 游标 | `.polaris/workflow.yaml`（写入走 `scripts/workflow-entry.mjs`） |

- `$WORK_DIRS`：SessionStart 注入的 JSON map（task_id → work_dir 快照，定义见 `src/core/hooks/session-start.ts`）；查不到回退 state.yaml 顶层 `work_dir`。
- **链路**：`tweak`：`specify → **tasks** → build → verify → ship`（无 plan / design）；`normal`：`specify → plan → **tasks** → …`；`strict`：`specify → plan → design(可选) → **tasks** → …`。plan 的 tasks 只是输入粗骨架，细计划 = f(四件套, detailed-design 若有)。

## 流程（按顺序执行；任一步未完成不得进入下一步）

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。本技能所有提问与产出物均采用 `$LANG`。

### Step 1：接收 `intake` 交接

| 情形 | 动作 |
| ---- | ---- |
| 有 `task_id`（intake Step 4 / 阶段出口自动衔接给出） | **采纳**；`work_dir` 一并取（**工作目录唯一值**：非空 ⇒ 后续读产物 / 跑命令一律以它为仓库根；为空回退交接 `worktree_path` 非空 → worktree 根，否则主仓根）。中断续跑按文末恢复表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」 |

**入口校验**（失败 → 阻断；适用档见 HARD-GATE 档位表）：

| 检查 | 适用档 | 条件 |
|------|--------|------|
| 深度设计状态 | 仅 `strict` | 二选一：`runtime.design.status=completed` 且 `detailed-design.md` 非空（frontmatter 含 `role: technical-design`）；或 `runtime.design.status=skipped`（plan 已确认跳过深化） |
| 四件套存在 | `normal` / `strict` | `proposal.md` / `design.md` / `tasks.md` 非空，`specs/` 至少一非空文件（`.openspec.yaml` 的 `skip_specs: true` 时 specs 检查豁免）。`tweak` 不要求（四件套由 ship 的 artifact-backfill 事后补齐） |
| 设计评审 | 任意档（存在才查） | `reviews/design-review-report.md` Verdict=`BLOCK` / 未消化 Critical → 阻断，回 design |
| 已有细计划 | 任意档 | `runtime.tasks.status=completed` 且 `tasks.md` 已细计划 → 询问 A 修订覆写 / B 退出（禁止静默覆盖） |

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase tasks
```
输出：`[polaris-flow 开发]任务规划: task_id=<task_id> ; phase=tasks`

### Step 2：读取规划依据（**按档**）

#### 2.0 准备变更目录（🔻 仅 `tweak` 档）

`tweak` 档没有 `plan` ⇒ `openspec/changes/<task_id>/` 还没被创建（`normal` / `strict` 由 plan Step 4.5 建目录并迁入 intention）。本档补做**同一件事**（迁入后 `.polaris` 侧不保留副本；`mv` 与 `--set` **成对执行，不得只做其一**）：

```bash
mkdir -p "$REPO_ROOT/openspec/changes/<task_id>/reviews"
mv "$REPO_ROOT/.polaris/tasks/<task_id>/intention.md" \
   "$REPO_ROOT/openspec/changes/<task_id>/intention.md"
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.specify.intention_path=openspec/changes/<task_id>/intention.md
```

执行后核对 state 的 `runtime.specify.intention_path` 已为 openspec 新路径。输出：`[polaris-flow 开发]任务规划: intention moved to openspec/changes/<task_id>/intention.md（tweak 档无 plan，本步补建目录）`

#### 2.1 必读全文（勿用摘要替代；读完再进 Step 3）

| 档 | 必读（路径均相对 `openspec/changes/<task_id>/`） |
|----|------|
| `normal` / `strict` | ① `proposal.md`（Why / Scope / 非目标）② `design.md`（高层架构与选型）③ `specs/**/*.md`（每个非空 spec；`skip_specs: true` 时不存在，跳过）④ `tasks.md`（plan 粗骨架，仅结构参考，**不是**范围真理）⑤ `detailed-design.md`（仅 `strict` 且 `runtime.design.status=completed`；`skipped` 时不存在，跳过） |
| `tweak` | 🔻 仅 `intention.md`（2.0 迁入的那份）——**必读全文**，本档唯一范围真理；四件套不存在，不要去找 |

**冲突裁决**：specs 定「做什么」；detailed-design 定「怎么拆怎么测」（`skipped` 时由四件套 `design.md` 推导）；高层 design.md / proposal 定边界；粗骨架 tasks 与三者冲突时以三者为准并覆写。`tweak` 档以 intention 的「目标 / 任务范围 / 验收场景及标准」为任务覆盖主清单。

读完输出：`[polaris-flow 开发]任务规划: 规划依据已读 — <本档依据清单>`

#### 2.2 可选只读参考（存在才读）

`reviews/design-review-report.md`（strict）、`*-design.md`（专项，排除四件套 design.md）、`intention.md`（normal/strict 只读参考，冲突以四件套 + detailed-design 为准）；tweak 档下若 ship 已补齐四件套则只读作参考，冲突仍以 intention 为准。

### Step 3：TDD 策略（**按档**，分派见 HARD-GATE 档位表）

- `tweak` → `read_file ./policies/tdd-policy.md`，按其 §1 选项走 decision-point 询问（推荐只能说明，不能代选；选定前禁止进 Step 4）。
- `normal` / `strict` → 档位派生 `prefer_tdd`，不询问，直接落盘后进 Step 4。

写入（走脚本，**禁止**直接编辑 `state.yaml`；就地落盘为让续跑读得到，Step 9.1 幂等重写）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.tasks.tdd_policy=<prefer_tdd|require_tdd|prefer_direct> \
  --set workflow.tdd_mode=<同 tdd_policy 值>
```

- `workflow.tdd_mode` = 全局决策记录（本步为**唯一写点**，与 `runtime.tasks.tdd_policy` 单向同步）；build 及后续阶段只写不读，每个 task 是否 TDD 由 `tasks.md` HTML 注释决定。
- 续跑按 `./policies/tdd-policy.md` §4；个别任务的例外清单按其 §3（例外必须写进标注，禁止留到 build 再改策略）。

输出：`[polaris-flow 开发]任务规划: tdd_policy=<值>`

### Step 4：加载 writing-plans + tasks 模板

#### 4.1 Superpowers `writing-plans`

**立即执行**：加载 Superpowers `writing-plans`；不可用 → 阻断并提示安装 superpowers。
落地方式 = `./policies/plan-writing.md` **§1 骨架模式**（强制改写表；禁止原样照抄每步贴完整实现代码 / 每任务 commit），并服从 Step 3 的 `tdd_policy`。
输出：`[polaris-flow 开发]任务规划 plan: 已加载 writing-plans（将按骨架模式落地）`

#### 4.2 强制重读模板

`read_file ./templates/tasks-template.md`
输出：`[polaris-flow plan] 已读取任务模板(tasks-template.md)`

### Step 5：文件地图 → 任务分解 → 覆写 tasks.md

**前置**：`read_file ./policies/plan-writing.md`，按其 §0–§6 执行（§0 有效 vs 无效默念一遍）。各子步对应关系：

- **5.1 从规划依据推导**（policy §2）：先完成覆盖表再写 checkbox；任一依据条目无对应任务 → 先补行。
- **5.2 文件结构地图**（policy §3）：锁定精确路径、模块边界、TDD 标注（规则唯一源 `./policies/tdd-policy.md` §2）、执行批次（单批 ≤ 8）、混合 change 技术项独占最早批且被 Consumes 显式引用。
- **5.3 任务粒度**（policy §4）：一个顶层任务 = 可独立验收的最小交付；脚手架折进消费任务；子步骤 TDD 5 步 / 非 TDD 3 步。
- **5.4 每条顶层任务必含字段**（policy §5）：Files / Interfaces（Consumes/Produces）/ 含命令与期望输出的子步骤；失败标志（TBD/TODO/占位符/无定位的空话/未定义符号）写入即不合格。
- **5.5 人工验证节点（HV）识别**（policy §6）：按 Feature 类型布点，落到 tasks.md 头部「人工验证节点」清单；HV 在 verify Step 16 统一签收，build 不为它暂停。
- **5.6 覆写落盘**：将完整计划**覆写** `openspec/changes/<task_id>/tasks.md`；`## N.` 的 N = 执行批次号（build 逐批派发的边界），按依赖拓扑连续编号；最后一组必须是 Documentation Sync（见模板）。

输出：`[polaris-flow 开发]任务规划: 已写 openspec/changes/<task_id>/tasks.md`

### Step 6：自审 + tasks-lint

#### 6.1 自审（主代理，writing-plans Self-Review）

按 `./policies/plan-writing.md` **§7 清单**逐项执行（① 依据覆盖 ② 占位符清零 ③ 接口一致 ④ TDD 标注合规 ⑤ 用例清单覆盖 ⑥ 批次划分），6 项全过才进 6.2。

#### 6.2 脚本校验（禁止脑补）

```bash
LINT_RESULT=$(node "$PLUGIN_ROOT/scripts/tasks-lint.mjs" "openspec/changes/$task_id/tasks.md")
LINT_EXIT=$?
```

exit 0 → 通过；exit 1 → **阻断**，输出 `$LINT_RESULT`，修正后重跑本步。

### Step 7：独立主审（阻塞点 · 仅 `normal` / `strict` 档）

> 🔻 **`tweak` 档本档豁免（非缺失，审计勿补回）**：跳过 Step 7 全部（含 7.2）与 Step 8，直接进 Step 9。
> 本档质量由 **6.1 自审 + 6.2 tasks-lint + Step 9.0 人工定稿确认**三道保证（依据见 HARD-GATE 档位表）。

#### 7.1 主审

按 `./policies/review-dispatch.md` 通用协议（R1–R6）执行，本步参数：

| 参数 | 值 |
|---|---|
| agent | `tasks-review-agent`（固定；评审标准在 agent 内，禁止主代理用自检清单冒充） |
| 降级策略 | **阻断**（计划无独立主审不得进 build；与 design 可跳过主审不同） |
| 轮次字段 | `runtime.tasks.review_rounds`（R3：缺失按 0，派发前 +1 写回）；上限 = `workflow.artifact_max_round`（state 模板缺省 5） |
| task_type | `doc_review` |
| output_path | `<workDir>/openspec/changes/<task_id>/reviews/tasks-review-report.md`（由 `tasks-review-agent` 直接写入完整报告；只回报结构化结果与路径，不贴正文） |
| language | 跟随主会话语言 |

`task_description`：

```text
Change: <task_id>
workDir: <$WORK_DIRS 按 task_id 查得的实值；查不到按 review-dispatch R2 回退推导>
tdd_policy: <prefer_tdd|require_tdd|prefer_direct>
```

`materials`（按 R2 锚定为最终绝对路径：类 A 锚 `$skillRoot` = 本 skill 安装根，类 B 锚 `$WORK_ROOT`）：

1. `<skillRoot>/policies/scope-challenge.md`
2. `<skillRoot>/references/engineering-mindset.md`
3. `<skillRoot>/references/test-review-methodology.md`
4. `<skillRoot>/references/test-case-checklist.md`
5. `<skillRoot>/templates/review-report-template.md`
6. `<workDir>/openspec/changes/<task_id>/tasks.md`
7. `<workDir>/openspec/changes/<task_id>/proposal.md`
8. `<workDir>/openspec/changes/<task_id>/design.md`
9. `<workDir>/openspec/changes/<task_id>/specs/**/*.md`（每个非空文件；`skip_specs: true` 时省略）
10. 若有（`runtime.design.status=completed`）：`<workDir>/openspec/changes/<task_id>/detailed-design.md`
11. 若有：`<workDir>/openspec/changes/<task_id>/reviews/design-review-report.md`
12. 若有：`<workDir>/openspec/changes/<task_id>/*-design.md`（专项；排除四件套 design.md）
13. 若有：`<workDir>/openspec/changes/<task_id>/intention.md`（只读参考，冲突以四件套 + detailed-design 为准）

`constraints`：除写入 `output_path` 指定的评审报告外，禁止修改评审对象、输入材料或其他任何文件。

派发前准备报告目录（R3，先于派发）：

```bash
mkdir -p "$WORK_ROOT/openspec/changes/$task_id/reviews"
```

派发：调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`，传入 `platform`、`agent`（probe 结果中 `id=tasks-review-agent` 的项）与上述 `task_spec`（R4）。

**回读校验**（R5）：只接受 `dispatch.status=dispatched`；`result.status=FAILED`、`artifact_path` 未指向本次 `output_path`、文件缺失或为空，均为本轮产出无效。`read_file` 实际报告，只核对 `change_id`、合法 `STATUS` 与 findings；主代理禁止代写、补写、格式化或覆盖报告。无有效报告不得进入 Step 8 / 9；合规报告中的 `BLOCKED` / `NEEDS_CONTEXT` 按 Step 8 表格处理，不误判为传输失败。

输出：`[polaris-flow 开发]任务规划: tasks-review-agent 已完成，报告已落盘`

#### 7.2 Outside Voice（档位分流见 HARD-GATE 表：仅 `strict` 执行）

1. `read_file ./policies/outside-voice.md` 并按其执行（修订轮重派按 OV-3 增量模式追加 `RevisionScope` 修订点清单）。
2. 填充本 skill 的 `prompts/main-review-summary.tmpl.md`，按 `./policies/review-dispatch.md` R4 派发——调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`，传入 `platform`、`agent`（probe 结果中 `id=openspec-ov-review-agent` 的项）、`task_spec`：
   - `task_type`: `doc_review`
   - `task_description`: 填充后的模板（`Change` / `workDir` / `Stage` / `PrimaryReport` + 主审 findings 五类摘录；workDir 按 R2 取值；摘录从刚落盘的 `reviews/tasks-review-report.md` 提取，**不含**用户采纳决策；`PrimaryReport` = `<workDir>/openspec/changes/<task_id>/reviews/tasks-review-report.md`）
   - `materials`（类 B 按 R2 锚定，根 = `<workDir>/openspec/changes/<task_id>/`）：`proposal.md`、`design.md`、`specs/**/*.md`（每个非空文件）、`tasks.md`、若有（`runtime.design.status=completed`）`detailed-design.md`
   - `output_path`: `<workDir>/openspec/changes/<task_id>/reviews/tasks-ov-review-report.md`（由 `openspec-ov-review-agent` 直接写入完整报告；只回报结构化结果与路径，不贴正文）
   - `constraints`: 除写入 `output_path` 指定的评审报告外，禁止修改评审对象、输入材料或其他任何文件；挑战标准在 agent 定义内
   - `language`: 跟随主会话语言
3. 按共享 Outside Voice 协议的 OV-4 回读实际报告并执行可信度门禁；通过后才消费，失败按协议作废。主代理不得代写、补写或覆盖 OV 报告。
4. 宿主无 subagent 时主审已在 7.1 阻断，不会到达本步。

### Step 8：消化评审结论（仅 `normal` / `strict` 档）

> 🔻 `tweak` 档无评审报告（Step 7 豁免）⇒ 直接进 Step 9。

读取 `reviews/tasks-review-report.md` 的 **STATUS**（`BLOCKED` 与 `NEEDS_CONTEXT` 分流域处置——后者是材料没给全，不是计划缺陷）：

| STATUS | 处理 |
|--------|------|
| `DONE` | 处理 OV（若有）后进 Step 9 |
| `DONE_WITH_CONCERNS` | decision-point 逐条决策；需改 tasks → 改写 → 6.2 lint →（触及测试/依赖）重跑 Step 7.1 → 按下方修订轮 OV 口径处理 |
| `NEEDS_CONTEXT` | **禁止**进 Step 9，也**不改 `tasks.md`**。核对 7.1 的 `task_spec`（materials 是否漏带 detailed-design / design-review-report / 专项 / intention；`tdd_policy` 是否填对），**补齐材料后原样重派 Step 7.1**（不改产物，跳过 lint）。重派仍 `NEEDS_CONTEXT` → 升级用户补上下文 |
| `BLOCKED` | **禁止**进 Step 9。按 Failure modes / 测试缺口改 `tasks.md` → 6.2 lint → **必须重跑 Step 7.1**（完整重组 task_spec）。轮次以 `runtime.tasks.review_rounds` 落盘值为准：**已达 `workflow.artifact_max_round`（缺省 5）仍 BLOCKED → 升级用户：回 design 或缩 Scope** |

- 修订轮 OV 口径：`strict` 首轮 OV 已强制运行，主审重跑后**直接重派 OV**（增量核验，OV-3）；`normal` / `tweak` 不执行 OV，修订轮无此步。
- 报告中「建议加入 tasks 的测试缺口」由本 skill 写入 `tasks.md` 再 lint；TDD/非 TDD 仍服从 `tdd_policy`。
- OV tension / P0/P1 按 outside-voice 用户主权逐条决策；**禁止**自动改 tasks。
- 未消化的 Critical / Important → 不得标记 tasks 完成。

### Step 9：完成 tasks 阶段

#### 9.0 🔻 `tweak` 档专属：`tasks.md` 定稿确认（阻塞点）

本档无独立主审 ⇒ 确认由**人**承担。覆写完成后、推进阶段前，按 `./policies/decision-point.md` 暂停，展示 `tasks.md` 关键节（任务清单 + 每条的 Files / 验证命令），请用户确认「范围与动作是不是就是要做的」：

| 用户回复 | 判定 | 后续 |
|---|---|---|
| 明确确认 | 完成 | 进入 9.1 |
| 仅对某条反馈 | **不算确认** | 改写 → 重跑 6.2 → **重新确认** |
| 模糊回复 / 沉默 | **不算确认** | 必须再问一次明确确认 |

#### 9.1 落盘与推进

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase tasks --next-phase build
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.tasks.status=completed \
  --set runtime.tasks.tdd_policy=<prefer_tdd|require_tdd|prefer_direct> \
  --set workflow.tdd_mode=<同 tdd_policy 值> \
  --set runtime.tasks.tasks_path=openspec/changes/<task_id>/tasks.md \
  --set runtime.tasks.review_report=openspec/changes/<task_id>/reviews/tasks-review-report.md \
  --set runtime.tasks.plan_review_status=<completed|skipped:<reason>> \
  --set "runtime.tasks.outside_voice=<ran|skipped:<reason>>" \
  --set runtime.tasks.outside_voice_report=openspec/changes/<task_id>/reviews/tasks-ov-review-report.md
```

- `outside_voice` 与 `outside_voice_report` **成对写入**（与 plan Step 6 / design Step 5 同构）：`ran` 时 report 必须为实际路径，不得留空。
- **`tweak` 档**：`review_report` 写 `—`、`plan_review_status` 与 `outside_voice` 写 `skipped:tweak 档豁免独立主审`、`outside_voice_report` 写 `—`；STATUS 恒为 DONE。

输出：

```
任务规划阶段完成：
  task_id     : <task_id>
  tdd_policy    : <值>（strict / tweak 档=prefer_tdd，档位派生）
  tasks.md      : openspec/changes/<task_id>/tasks.md（已覆写）
  review-report : openspec/changes/<task_id>/reviews/tasks-review-report.md（tweak 档：—）
  outside-voice : <ran | skipped:...>
  STATUS        : <DONE | DONE_WITH_CONCERNS>
```

执行方式：按 `tasks.md` 由 implementer 执行 `/opsx:apply`。

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。状态行与「恢复」行取下方值：

```text
[polaris-flow 开发]任务规划 - 阶段完成，状态已落盘。
恢复：先读 openspec/changes/<task_id>/tasks.md、reviews/tasks-review-report.md 与 .polaris/tasks/<task_id>/state.yaml 的 runtime.tasks，再从下一步技能的 Step 0 开始。
```

## 退出条件（按 Step 核对，不复述规则）

- Step 3：`runtime.tasks.tdd_policy` 已落盘（normal = 用户选择；strict / tweak = 档位派生）
- Step 5 / 6：`tasks.md` 已按模板覆写，`tasks-lint.mjs` exit 0
- Step 7 / 8（normal / strict）：主审 STATUS = `DONE` 或已消化的 `DONE_WITH_CONCERNS`；strict 档 OV = ran（宿主无能力时阻断或用户显式降档留痕）
- Step 9.0（tweak）：人工定稿确认已通过；Step 7 / 8 豁免不得判为退出条件未满足
- Step 9.1：state 已落盘且 `workflow.phase=build`

## 上下文压缩恢复

重载：`task_id`、`workflow.mode`、`runtime.tasks.tdd_policy`、`runtime.tasks.review_rounds`（normal / strict）、`detailed-design.md`（strict 若有）、当前 `tasks.md`、`reviews/tasks-review-report.md`（normal / strict）、`reviews/tasks-ov-review-report.md`（若有）、本 skill 停在哪一步。

- **恢复依据就是落盘产物**——`state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 **Step 2.0 未迁入**（tweak）→ 先补齐目录与 intention 迁入，再读依据
- 停在 **Step 3 未选定**（normal）→ 先完成 TDD 策略再写 tasks；strict / tweak 沿用档位派生值，不询问
- 停在 **`runtime.tasks.status=in_progress` 且 tasks 已写未评审** → normal / strict 从 Step 6.2 / 7 续（**评审报告已落盘但未消费 → 直接从 Step 8 续，不重派、轮次不 +1**；重派上限以 `runtime.tasks.review_rounds` 现值续算）；tweak 跳过 Step 7 直接从 Step 9 续。勿无故重写全部任务（除非用户要求改 `tdd_policy`，则重跑 Step 3→4）