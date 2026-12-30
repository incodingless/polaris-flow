---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}plan
description: "基于已锁定的 intention.md 生成 OpenSpec 四件套（proposal / specs / design / tasks）并经独立评审。由 intake 转交后执行本阶段；用户直接提出生成提案、写规格契约、产出 OpenSpec 四件套的诉求时，从入口技能（tweak / normal / strict）进入。"
version: 0.12
---

# Polaris 工作流 - 阶段：提案（plan）

<HARD-GATE>
- **禁止**未检查 `intention.md` 存在性就调用 `/opsx:propose` / 开始生成四件套
  - 文件存在 → 必须读取全文后再调用
  - 文件不存在 → 必须先走 Step 3.2 fallback 声明，方可继续（不得静默跳过检查）
- **禁止**主代理在调用 `/opsx:propose` / 生成 `design.md` / 生成 `tasks.md` 之前未读取对应产物模板（`./templates/design-template.md`、`./templates/tasks-template.md`）
- **禁止**跳过 `./policies/artifact-batch-generation.md`：须按 4.3 已选模式执行（`per_batch` → §3.1 逐批派发 `openspec-artifact-generate-agent` + §4 批内审查；`after_all` → §3.2 inline 生成、跳过 §4）；禁止硬编码四件套结构；禁止主代理自审冒充制品审查
- **禁止**在 `runtime.plan.generate_mode=subagent` 下由主代理撰写或改写四件套正文（含 policy §4.4 的修复动作）：一律派发 `openspec-artifact-generate-agent`；`generate_mode=inline`（含 per_batch 退化，退化时 state 必须同步）按 policy §3.2 / §4.4 由主代理生成与修复
- **禁止**把 5.3「是否跳过同行评审」交给 AI 自行判断：按 `workflow.mode` 查档位表，`strict` 档**不得**呈现跳过选项，`tweak` 档**不得**发起询问
- **禁止**在本阶段创建 worktree 或功能分支——两者由 `specify` Step 5（5.2 / 5.4 定分支、5.3 / 5.5 定工作位置并落盘 `work_dir`）确定，本技能只读取；也**禁止**通过 `superpowers:using-git-worktrees` 创建 worktree
- **禁止**跳过 Step 4.3 用户询问：未经用户显式选择，禁止写入 `workflow.artifact_review_mode`、禁止进入 Step 4.4
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]提案 - 进入提案阶段: 使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}plan 技能。`

## 标识约定

- 任务目录（运行态）：`.polaris/tasks/<task_id>/`（本阶段结束后通常仅留 `state.yaml`）
- 意图文档（入口暂存）：`.polaris/tasks/<task_id>/intention.md`
- 意图文档（迁入后唯一真相）：`openspec/changes/<task_id>/intention.md`
- OpenSpec 四件套：`openspec/changes/<task_id>/`
- OpenSpec 评审报告保存目录：`openspec/changes/<task_id>/reviews`
- OpenSpec 制品审查日志：`openspec/changes/<task_id>/logs/review-log.md`
- 制品撰写 subagent：`openspec-artifact-generate-agent`（入参模板 `./assets/generator-prompt.md`）
- 生成方式 / 批次游标：`state.yaml` 的 `runtime.plan.generate_mode` / `runtime.plan.next_batch`
- OpenSpec 制品主审报告：`openspec/changes/<task_id>/reviews/openspec-review-report.md`
- Outside Voice 报告（若运行）：`openspec/changes/<task_id>/reviews/openspec-outside-voice-review-report.md`
- workflow 游标：`.polaris/workflow.yaml` → `coding_tasks[].task_id`（写入一律走 `scripts/workflow-entry.mjs`）
- `$WORK_DIRS`：SessionStart 注入的 JSON map（task_id → work_dir 快照，定义见 `src/core/hooks/session-start.ts`）；查不到回退 state.yaml 顶层 `work_dir`

> **续跑**：若 `openspec/changes/<task_id>/intention.md` 已存在且 `.polaris/tasks/<task_id>/intention.md` 已不存在，视为 Step 4.5 已完成，不得再从 `.polaris` 读 intention。

## 流程（按顺序执行，每一步未完成不得进入下一步）

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

本阶段均以 `$LANG` 为主语言。

### Step 1：接收 `intake` 交接

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`work_dir` 一并取。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

### Step 2：定位工作位置（只读，无交互）

功能分支与隔离模式已由 `specify` Step 5（5.2 / 5.4 定分支、5.3 / 5.5 定工作位置）定好，本步只把它们读出来，供后续步骤决定命令在哪个目录执行：

**`$WORK_ROOT` 唯一来源 = state.yaml 顶层 `work_dir`**（worktree-create / specify 5.5 写入；worktree 模式 = worktree 根，工作目录模式 = 主仓根）。为空（历史任务 / specify 未到 5.5）时按下表回退推导，并与 `git.isolation` 交叉校验：

| 隔离模式（`state.yaml: git.isolation`） | 回退推导的工作根 `$WORK_ROOT` | `intention.md` 暂存位置 |
| ---- | ---- | ---- |
| `worktree` | Step 1 交接里的 `work_dir`；历史任务为空回退 `worktree_path`（= `state.yaml: git.worktree.path`） | `$WORK_ROOT/.polaris/tasks/<task_id>/intention.md` |
| `branch` | 主仓 `$REPO_ROOT`（主目录就检出在功能分支上） | `$REPO_ROOT/.polaris/tasks/<task_id>/intention.md` |

- 两者必须一致：`git.isolation=worktree` 但交接里的 `work_dir`（回退后）为空（或反过来）⇒ 按 H12 阻断，回 `intake` 重新进入（游标条目是任务位置的唯一来源，**不要**靠猜）
- **禁止**在本步创建 worktree / 建分支 / 切分支

输出 `[polaris-flow 开发]提案 - 工作位置：<worktree：<path> | 工作目录：$REPO_ROOT>，分支 <git.branch>。`

### Step 3：定位并校验 `intention.md`

##### 3.1 定位（按优先级）

1. 若 `openspec/changes/<task_id>/intention.md` 已存在 → 视为已迁入；本步仅确认可读，后续若四件套已齐可从中断点续跑到 Step 5
2. 否则读暂存：
   - worktree 模式：`$WORK_ROOT/.polaris/tasks/<task_id>/intention.md`
   - 工作目录模式：`$REPO_ROOT/.polaris/tasks/<task_id>/intention.md`

#### 3.2 检查文件存在性 + 完整性

检查`intention.md`内容，根据情况处理：
| 情况 | 处理 |
|---|---|
| **`.polaris` 与 `openspec` 目录下均无 intention.md** | fallback：把用户**直接进入本阶段**时的原始消息作为 plan 输入；输出 `[polaris-flow 开发]提案 - 未找到 intention.md，使用用户原始 prompt 作为 plan 输入。` 后跳到 Step 3.3 |
| **文件存在**（暂存或已迁入） | 逐节检查**必含节**均存在且非空：目标 / 任务范围 / 验收场景及标准 / 宪法对齐 / 前提 / 结论（架构 + 技术选型）/ 下游约束 / 待决问题 / 备选方案。缺节 → **阻断**，列出缺失节名，提示回到 specify 补全 |

#### 3.3 用户确认（仅 fallback 路径）

- **文件存在且完整**（3.2 已通过）→ 直接进 Step 4。specify 出口已整体确认并锁定 `intention.md`，本阶段只消费它，**不重复确认**。
- **fallback**（无 intention，以用户原始 prompt 为输入）→ 按 `./policies/ask-question-react.md` 询问 `A. 确认 / B. 暂停回到 specify`，仅 A 进入 Step 4。

### Step 4：创建 Change 结构 + 初始化状态

#### 4.1 创建 Change 结构

**立即执行：** 使用 Skill 工具加载 `opsx:new` / `openspec-new-change` 技能。禁止跳过此步骤。
技能加载后，按其指引创建 change 骨架（骨架已存在——续跑/重入——则跳过创建）；
change 骨架创建后立即初始化可恢复状态，不能等 artifacts 全部生成后再写 `.polaris/workflow.yaml`。

#### 4.2 组装派发输入

本步**不撰写产物**，因此也**禁止** `read_file intention.md` 全文。撰写规则与「intention 节 → 四件套」映射由 writer 自己读，**单源是 `./assets/generator-prompt.md`**，本文件不复制该表。

本步只准备四样派发输入：

| 输入 | 来源 | 说明 |
|---|---|---|
| `Intention` 路径 | Step 3 定位结果（暂存或已迁入） | 交给 writer 自己读；fallback 时改用 `SourcePrompt` |
| `SourcePrompt` | 用户进入本阶段时的原始消息 | **仅 fallback**（无 `intention.md`）时填，替代 intention 作为撰写输入 |
| `RequirementType` | `state.yaml` 的 `requirement.requirement_type`；`none` / 空（未落盘）按 `business` | 传给 writer，决定 specs 用「用户行为」还是 MUST / SHALL 契约措辞 |
| `Frozen` | 已冻结批次列表 | 每批派发时按实际取值，无则 `none` |

**`skip_specs` 判定（仅 `RequirementType=technical`）**：纯内部重构、无对外契约变化 → 允许跳过 specs，且**不为满足校验硬编 requirement**；其余技术建设（有对外契约）仍须落 specs。判据只取 intention 的两节，不读全文：

```bash
INTENTION="<Step 3.1 定位到的 intention.md 实路径>"   # 暂存位或已迁入位；4.2 先于 4.5 迁移
sed -n '/^## 任务范围/,/^## /p' "$INTENTION" | head -40
sed -n '/^## 结论/,/^## /p' "$INTENTION" | head -40
```

判定成立 → 在**已存在**的 `$WORK_ROOT/openspec/changes/<task_id>/.openspec.yaml` 里追加一行 `skip_specs: true`（其余字段原样保留；该文件是 OpenSpec 创建变更时生成的元数据，`schema` 为必填项，**禁止新建一个只含 `skip_specs` 的文件**）；文件不存在 → **不新建**，停下报告「变更目录未经 OpenSpec 创建」。
随后 `specs` 批**不派发**（§3.1 第 1 步之后直接推进游标），并在摘要标注 `specs: skipped(skip_specs)`；5.1 机械终检对 `specs/` 的存在性要求同步豁免（由 agent 按 `.openspec.yaml` 判定）。

#### 4.3 审查模式选择（阻塞，禁止自动决策）

本步是用户决策点：必须先回显判定依据与推荐，再暂停等用户选择。禁止用推荐直接写入 `workflow.artifact_review_mode` 或跳过询问。

发问前按顺序一次性回显三件事：

1. **判定依据**：基于 `intention.md`（或 fallback 原始 prompt）与 `state.yaml` `requirement` 节点的分级三字段（`complexity_level` / `risk_level` / `current_tier`），核对下方信号表，**只列出实际命中的信号**（未命中不列）。

  **推荐 A（`per_batch`）— 每批生成后立即审查**，命中任一即倾向 A：

  | 信号 | 说明 |
  |------|------|
  | 范围大 / 多模块 | Scope 跨 2+ 模块或子系统；或涉及多 capability / 多份 spec 预期 |
  | 需求与选型仍脆 | intention 中待决问题多、备选方案争议大、或结论依赖未验证假设 |
  | 高返工成本 | 后续批次强依赖前序决策（specs/design 易被 proposal 边界牵动）；希望尽早冻结，避免四件套齐了再大面积回滚 |
  | 复杂 / 关键变更 | `current_tier` 为 `critical`，或涉及权限、数据迁移、对外 API 契约、合规 |
  | 作者经验不足该域 | 主代理或用户对该领域不熟，需要分批纠偏 |

  **推荐 B（`after_all`）— 生成完成后再整体审查**，在未命中上表强信号且同时满足多项时倾向 B：
  | 信号 | 说明 |
  |------|------|
  | 变更小而清晰 | 单模块、目标与 Non-goals 清楚、待决问题少或已关闭 |
  | 低耦合四件套 | proposal→specs→design→tasks 预期改动面窄，跨批矛盾概率低 |
  | 速度优先且可接受一次齐套返工 | 用户明确要快推；或 trivial / 文档型 / 配置型变更 |
  | `current_tier` 为 `trivial` 或明确的小改 | 与上列一致时加强 B |

2. **推荐**：`审查模式推荐: A|B（per_batch|after_all）`，附 1–3 条命中信号。信号无法判定或冲突 → 推荐 A（分批审查成本高于事后大返工时更可控）。**推荐仅作回显，不代选。**

3. **选项**（按 `./policies/decision-point.md` 暂停询问，须带上推荐）：

 ```markdown
 即将按批次创建 OpenSpec 制品（顺序：proposal → specs → design → tasks）。
 是否在每一批生成后立即审查该批内容？
 建议: <A 或 B>（依据见上方）
 A. 是 — 每批生成后立即审查并冻结，再生成下一批（per_batch）
 B. 否 — 四件套全部生成完毕后，再在 Step 5.2 统一整体主审（after_all）
 ```
 停止等待用户选择。用户未回复前，禁止写入 `workflow.artifact_review_mode`、禁止进入 Step 4.4。

| 选项 | 写入 `state.yaml` | 后续 |
|------|-------------------|------|
| A | `workflow.artifact_review_mode: per_batch` | Step 4.4 走 policy §3.1（逐批派发 `openspec-artifact-generate-agent`）+ §4 批内审查 → 4.5 → 5.1 机械终检 → **仍进** Step 5.2 齐套主审 |
| B | `workflow.artifact_review_mode: after_all` | Step 4.4 走 policy §3.2（主代理 inline 生成，**跳过 §4**）→ 4.5 → 5.1 机械终检 → Step 5.2 为**唯一**制品主审 |

用脚本写入 `workflow.artifact_review_mode` 与 plan 主审游标（**禁止**直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --kind coding \
  --repo-root "$REPO_ROOT" --task-id "$task_id" \
  --set workflow.artifact_review_mode=<per_batch|after_all> \
  --set runtime.plan.review_round=0 \
  --set "runtime.plan.review_log_file=<openspec/changes/<task_id>/logs/review-log.md|skipped:after_all>"
```

- `workflow.artifact_review_mode`：选 A → `per_batch`；选 B → `after_all`。🔴 **本字段是 plan 出口的硬校验项**：`complete-phase plan` 会核对它已落盘（模板缺省空串，漏跑本步会在阶段推进时被阻断），**不得**跳过写入直接进 4.4
- `runtime.plan.review_round`：plan 主审轮次，从 0 起；每次 5.2 落盘后 +1
- `runtime.plan.review_log_file`：选 A → `openspec/changes/<task_id>/logs/review-log.md`（Mode A 批内日志路径）；选 B → `skipped:after_all`（无批内日志）

#### 4.4 按模式执行分批生成

**前置**：读 `workflow.artifact_review_mode`；为空 ⇒ 4.3 未完成（写入被跳过），**回 4.3** 补询问与写入，**禁止**按缺省 `per_batch` 兜底继续。

先落生成方式与批次游标（**禁止**直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.plan.generate_mode=<subagent|inline> \
  --set runtime.plan.next_batch=proposal
```

- `generate_mode`：`per_batch` → `subagent`（每批派发 `openspec-artifact-generate-agent`）；`after_all` → `inline`。派发退化时按 policy §3.1 第 2 步改回 `inline` —— **state 记的方式必须等于实际执行方式**
- `next_batch`：批次游标，初值 `proposal`；policy 每批完成后写下一批名，末批写 `done`（中断续跑与压缩恢复按它定位）

`read_file ./policies/artifact-batch-generation.md`，按 4.3 已选模式执行（勿在本 skill 内另写一套循环)

执行后（无论 ok / failed）用脚本落盘：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --kind coding \
  --repo-root "$REPO_ROOT" --task-id "$task_id"  \
  --set runtime.plan.opsx_propose_status=<ok|failed>
```

- 取值：`ok` = 四件套全部生成并通过本步校验；`failed` = 任一失败；如本步未执行写 `n/a`
- ⚠️ 路径是 `runtime.plan.*` —— `propose` 是**旧阶段名**，早已改名 `plan`，**不存在**以旧名命名的命名空间

#### 4.5 迁入 `intention.md`（唯一真相）

Step 4.4 生成完成（Mode A 含批内审查）后执行。**禁止**在 `.polaris` 保留 intention 副本。

1. 确认 `openspec/changes/<task_id>/` 目录存在。
2. 若暂存位置（Step 2 表）的 intention.md 存在：

```bash
mv "$WORK_ROOT/.polaris/tasks/$task_id/intention.md" "$WORK_ROOT/openspec/changes/$task_id/intention.md"
```
确认 `.polaris/tasks/<task_id>/intention.md` 已不存在；目标路径存在且非空。

3. **必须**用脚本把 intention 路径字段同步为 `openspec/changes/<task_id>/intention.md`——`--set` 与上面 `mv` **成对执行，不得只做其一**（漏写则 `intention_path` 指向已删除的 `.polaris` 旧路径，成为失效引用）：

   ```bash
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
     --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
     --set runtime.specify.intention_path=openspec/changes/<task_id>/intention.md
   ```

   执行后核对：state 中 `runtime.specify.intention_path` 已为 openspec 新路径（仅第 4/5 条两种情形可豁免）。
4. 若本轮为 fallback（从未有过 intention 文件）→ **跳过**本步，不造空 `intention.md`。
5. 若 openspec 侧已有 `intention.md` 且 `.polaris` 侧已无 → 视为已迁入，输出 `[polaris-flow 开发]提案 - 意图：已在 openspec，跳过迁入。`

输出：`[polaris-flow 开发]提案 - 意图：moved to openspec/changes/<task_id>/intention.md（.polaris 无备份）`

### Step 5：机械终检 + 提案整体评审（阻塞点）

#### 5.0 初始化报告目录
执行终检前先初始化日志及报告目录（一次性与分段派发共用以下目录准备）：

```bash
  mkdir -p "$WORK_ROOT/openspec/changes/$task_id/reviews"
  mkdir -p "$WORK_ROOT/openspec/changes/$task_id/logs"
```

#### 5.1 机械终检（两种模式共用，派发 `openspec-artifact-mechanical-check-agent`）

四件套已按 Step 4.4 落盘后（Mode A 另须批内 §4/冻结流程结束）执行。**主代理不读产物正文**：可用命令判定的项由 subagent 跑命令，语义项由 subagent 读 `design.md` 判断，主代理只消费带依据的速览块。通过后方可进入 5.2。

1. **能力**：读 SessionStart 注入（`SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`；清单见 `$SUBAGENT_PROBE_CACHE`）
   - `PLATFORM_DEGRADATION=inline|unsupported`，或 probe 后无 `openspec-artifact-mechanical-check-agent` → 改为**主代理按 `openspec-artifact-mechanical-check-agent` 的同一清单 inline 执行**（命令项照跑命令，语义项自己读），摘要标注 inline；agent 缺失时另提示 `polaris-flow init/update`
   - `SUPPORTS_SUBAGENT=true` → **仍须 probe（H10）**：调用 `polaris{{SKN_SPR}}subagent-probe`（传 `platform`）
2. **派发**：调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`（`agent` 取 probe 结果中 `id=openspec-artifact-mechanical-check-agent` 的项）

   - `task_type`: `doc_review`
   - `task_description`（原样填充）：

     ```text
     Change: <task_id>
     workDir: <$WORK_DIRS 按 task_id 查得的实值（= Step 2 的 $WORK_ROOT；查不到按 state.yaml `work_dir` 回退推导）>
     TemplateDir: <主仓根技能安装根下本技能 templates/ 目录绝对路径（类 A，不随 worktree；nested = $PLUGIN_ROOT/coding/plan/templates，flat = ${SKILLS_ROOT}/polaris-coding-plan/templates）>
     TasksLint: <$PLUGIN_ROOT/scripts/tasks-lint.mjs>
     Intention: <present | none>
     OutputPath: <$WORK_ROOT/openspec/changes/<task_id>/reviews/openspec-artifact-mechanical-check-report.md>
     Language: <$LANG>
     ```

   - `materials`（**只给路径**，主代理不先读；按 subagent-dispatch「路径锚定规则」构造——类 B 锚 workDir（`$WORK_DIRS` 查表）、类 A 锚主仓根技能安装根，每项为可直接读取的最终绝对路径）：四件套（`<workDir>/openspec/changes/<task_id>/` 下 `proposal.md` / `design.md` / `tasks.md` / `specs/`）、`intention.md`（若有）、`<TemplateDir>/design-template.md`
   - `constraints`：
     - `output_path` 即 `OutputPath`；报告由 `openspec-artifact-mechanical-check-agent` 直接写入，只回报 `status` / `report_path` / `result`
     - 除写入 `output_path` 外，禁止修改四件套及任何其它文件；逐项执行、一项不漏，命令项以命令输出为依据
   - `language`: `$LANG`

3. **回读**：只取速览块，**禁止 `read_file` 报告全文**

   ```bash
   sed -n '/<!-- final-check-glance:start -->/,/<!-- final-check-glance:end -->/p' \
     "$WORK_ROOT/openspec/changes/$task_id/reviews/openspec-artifact-mechanical-check-report.md"
   ```

   核对 `change_id` 与本任务一致、带 `- ` 的条目行共 14 行、含 `result` 行。速览块缺失、超 20 行或 `change_id` 不符 → 本次无效，重派一次；仍无效 → 阻断并报告，不得凭子代理的返回文本代判。

4. **处置**
   - `result: PASS` → 进 5.2。`WARN(fallback)` / `relaxed(fallback)` 仅在 `Intention: none` 时允许出现，摘要标 `(fallback)`
   - `result: FAIL` → 按速览块逐行回 Step 4.4 / policy §3 补齐（`per_batch` 下仍派发 `openspec-artifact-generate-agent` 修复），再重跑本步；**主代理不得代判通过、不得跳过任一项、不得 inline 改写产物**

> 终检清单（命令项、语义项、fallback 放宽范围、速览块格式）的唯一来源是 `agents/openspec-artifact-mechanical-check-agent.md`，本节不复制。

#### 5.2 主审 — OpenSpec 制品（`openspec-artifact-review-agent`）

本步派发主审 subagent。评审对象是**四件套 + intention**；禁止内联重写评审标准。
整体主审消化上限轮次由`workflow.artifact_max_round`决定（state 模板缺省 5）。

- **Mode A**：批内 §4 已完成；本步做**齐套跨批 Verdict**，不是重跑批内细则。
- **Mode B**：本步为**唯一**制品主审出口（policy 未跑 §4）。

1. **能力**：读 SessionStart 注入（`SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`；清单见 `$SUBAGENT_PROBE_CACHE`）。
   - `PLATFORM_DEGRADATION=inline|unsupported` → 标注并 decision-point：A 接受跳过 5.2（主审未落盘时 5.3 OV 一并跳过，落 `outside_voice=skipped:<reason>`），继续 5.4 / B 阻断。不得 inline 假评审。**不派发 → 不涉及 probe**。
   - `SUPPORTS_SUBAGENT=true` → **仍须 probe（H10）**：调用 `polaris{{SKN_SPR}}subagent-probe`（传 `platform`），随后派发固定 `openspec-artifact-review-agent`。
   - **缺注入** → 调用 `polaris{{SKN_SPR}}subagent-probe`（传入 `platform`；优先读 `$SUBAGENT_PROBE_CACHE`）。`inline` / `unsupported` → 同上 decision-point。

2. **派发方式判定（一次性 vs 分段，回显不自动决策）**

  先算主审 `materials` 合计行数 = proposal + specs（每个非空 spec）+ design + tasks + intention + review-log（若有）。**用命令数，判定派发方式时禁止 `read_file` 任何一份产物** —— 数行数不需要正文进上下文（分段模式下抽 `UpstreamSummary` 属派发前准备，按 4.B 的节选授权读取，不受本条限制）：

  ```bash
  cd "$WORK_ROOT"
  CH=openspec/changes/$task_id
  { cat "$CH/proposal.md" "$CH/design.md" "$CH/tasks.md" "$CH/intention.md" "$CH/logs/review-log.md" 2>/dev/null || true
    find "$CH/specs" -name '*.md' -size +0c -exec cat {} + 2>/dev/null || true
  } | wc -l
  ```

  - 缺失的文件（intention / review-log / specs）由 `2>/dev/null` 跳过、`|| true` 兜住非零退出（防 `set -e` / `pipefail` 误杀），不报错、不补空文件
  - 只把输出的**行数**写进回显，产物正文不进上下文

  | 情形 | 判定 |
  |------|------|
  | 合计 > **2500 行** | **强制分段**（超阈值是工程降级，分段是唯一不崩路径，直接执行并回显依据，不新增决策点） |
  | 合计 ≤ 2500 行 且 `after_all` | **分段**（唯一主审，单批质量 + 跨批对齐都做，负载最重） |
  | 合计 ≤ 2500 行 且 `per_batch` | **一次性**（批内已审，本步只做跨批 Verdict，负载轻） |

  判定结果与依据随派发一并回显：`[polaris-flow 开发]提案 - 主审派发方式：一次性|分段，依据：materials 合计 <N> 行 + 模式 <per_batch|after_all>`。

3. **派发前置**：`openspec-artifact-review-agent` 已安装（init 已装到 `.<platform>/agents/`）。缺失 → 阻断，提示 `polaris-flow init/update`。失败则不得派发

4.A **派发（一次性）**

   调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch` 执行派发（D-0 工具判定 → D-1 路径引用型 / D-2 内容注入型，见该技能 `references/dispatch-execute.md`）。传入 `platform`、`agent`（probe 结果中 `id=openspec-artifact-review-agent` 的项）、`task_spec`：

   - `task_type`: `doc_review`
   - `task_description`:
     ```text
     Change: <task_id>
     workDir: <$WORK_DIRS 按 task_id 查得的实值；查不到按 Step 2 工作位置表推导>
     Batch: all
     ReviewMode: <per_batch|after_all>
     Frozen: <Mode A 下已冻结批次列表；Mode B 为 none 或 all-unfrozen>
     PriorFindings: <仅 R2 增量核验时提供：R1 findings 清单（编号+严重度+一句话+修订点）；R1 首派省略此字段>
     ```
   - `materials`（**类 B 锚定**：按 subagent-dispatch「路径锚定规则」，主代理把 `<workDir>` 实值代入——根取 state.yaml `work_dir`（为空回退旧推导：worktree 模式 = worktree 根，否则主仓根）——每项须为可直接读取的最终绝对路径，subagent 端不做任何拼接）：
     1. `<workDir>/openspec/changes/<task_id>/proposal.md`
     2. `<workDir>/openspec/changes/<task_id>/design.md`
     3. `<workDir>/openspec/changes/<task_id>/specs/**/*.md`（每个非空文件；skip_specs 时省略）
     4. `<workDir>/openspec/changes/<task_id>/tasks.md`（粗骨架）
     5. 若有：`<workDir>/openspec/changes/<task_id>/intention.md`
     6. 若有（Mode A 常见）：`<workDir>/openspec/changes/<task_id>/logs/review-log.md`
   - `constraints`:
     - `output_path: <workDir>/openspec/changes/<task_id>/reviews/openspec-review-report.md`（由 `openspec-artifact-review-agent` 直接写入完整报告；只回报结构化结果与路径，不返回报告内容）
     - 只评审；除写入 `output_path` 指定的评审报告外，禁止修改评审对象、输入材料或其他任何文件；
   - `language`: 跟随主会话语言

4.B **派发（分段，沿 DAG 边 3 段链式）**

   同一 agent 定义（`openspec-artifact-review-agent`）**分三次独立派发**：每次派发一个**新的独立 subagent 任务**，段与段之间**零记忆**（subagent-dispatch 是无状态单次派发）——所以段 2/3 才需要主代理注入 `UpstreamSummary`，而非依赖它"看过上游"。每段只审一条边。未列入本段 materials 的上游不传全文，改由主代理抽取「上游决策摘要」注入 `UpstreamSummary`（scope / 非目标 / 需求标题清单 / 关键决策 / 待决问题，≤ 15 行）。

   **UpstreamSummary 抽取授权**：主代理按节选读取上游制品对应节（`sed` 定位：proposal 的交付范围 / 非目标、specs 的 Requirement 标题、design 的 0.1 表与待决问题节），**不整份 read_file 进上下文**——抽取读取仅限派发前所需节选，与「判定派发方式时禁止 read_file」不冲突。

   | 段 | 审的边 | 本段 materials（全量） | UpstreamSummary 来源 |
   |----|--------|----------------------|----------------------|
   | specs | proposal → specs | proposal.md + specs/**/*.md + intention.md | 无（proposal 全文在 materials，intention 即基线） |
   | design | proposal+specs → design | design.md + intention.md | proposal + specs 决策摘要 |
   | tasks | 全上游 → tasks | tasks.md + intention.md | proposal + specs + design 决策摘要 |

   **跳段规则**：`skip_specs=true` → 段 specs 整段跳过（proposal 即段 design 的唯一上游，其 UpstreamSummary 相应不含 specs）；本段制品文件缺失（如简单变更无 design.md）→ 该段跳过，UpstreamSummary 链相应缩短，下一段照常派发。

   本段 materials 一律取 `<workDir>/openspec/changes/<task_id>/` 下的对应文件，主代理按 subagent-dispatch「路径锚定规则」类 B 锚定（根取 state.yaml `work_dir`，为空回退旧推导）为最终绝对路径——subagent 端不做任何拼接。

   每段 `task_description`：

   ```markdown
   Change: <task_id>
   workDir: <$WORK_DIRS 按 task_id 查得的实值>
   Segment: <specs|design|tasks>
   ReviewMode: <per_batch|after_all>
   UpstreamSummary: <主代理抽取的上游决策摘要>
   PriorFindings: <仅 R2 增量核验时提供：R1 findings 清单（编号+严重度+一句话+修订点）；R1 首派省略此字段>
   ```

   每段 `output_path`：`<workDir>/openspec/changes/<task_id>/reviews/openspec-review-report-<stage>.md`（`<stage>` ∈ `specs|design|tasks`，与该段 `Segment` 同值），由该段 SubAgent 直接写入完整段报告。每段 SubAgent 只产出本段 findings，不产出跨段结论.

5. **失败降级**：任一派发失败 / 超时（如服务端 `-1`）或第 6 步回读校验失败 → **不整轮重跑**，按 `./policies/decision-point.md` 暂停：

   - A. 重跑（未分段改走 4.A 一次性重派；已分段仅重跑失败段）
   - B. 原样重试一次
   - C. 用户接受 SKIPPED（按现有协议）

6. **回读校验与落盘边界**：固定专用 agent 调用只接受 `dispatch.status=dispatched`；`result.status=FAILED`、`artifact_path` 未指向本次 `output_path`、文件缺失或为空，均为本次产出无效。
   - **一次性**：`read_file` 最终报告，只核对 `change_id`、全量审查范围、可判定的总体 Verdict 与 findings。报告只能由 `openspec-artifact-review-agent` 写入，主代理禁止代写、补写、格式化或覆盖。
   - **分段**：逐段 `read_file`，只核对该段 `change_id` / `Segment` 与本段 findings，三段报告均回读校验通过后，主代理从三份报告提取 findings、合成最终 Verdict，写入 `openspec/changes/<task_id>/reviews/openspec-review-report.md`。此最终汇总是主代理保留的落盘例外。

主审回读校验通过（分段还须最终汇总完成）后，用脚本把轮次 +1（取当前值加一；5.4 中重跑 5.2 时继续 +1）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.plan.review_round=<N>
```

#### 5.3 同行评审-Outside Voice（按档位分流）

主审已落盘（未整步跳过）后，**先按档位查表**，再决定问不问、跑不跑。**5.2 已被用户接受跳过 → 本步一并跳过**（`runtime.plan.outside_voice=skipped:reason=review_skipped`），直接进 5.4：

档位读 `state.yaml` 的 `workflow.mode`（`specify` 出口已冻结，本技能只读、不判档；缺失或未知值 → 按 `normal` 兜底并标注）。

| `workflow.mode` | 同行评审 | 本步动作 |
|---|---|---|
| `tweak` | **不执行** | 不问、不派发；`runtime.plan.outside_voice=skipped:tier=tweak`，直接进 5.4 |
| `normal` | **不执行** | 不问、不派发；`runtime.plan.outside_voice=skipped:tier=normal`，直接进 5.4 |
| `strict` | **必须执行** | **不呈现跳过选项**，直接进第 2 步；宿主无独立 subagent（`inline`/`unsupported`）→ 阻断，提示换平台或由用户显式降档（不接受静默跳过） |

> `tweak` 档通常**不进本技能**（`modePhases.tweak` 无 `plan`）；该行只对存量 / 回落任务（`workflow.mode=tweak` 且 `workflow.phase=plan`）生效，仍按「不执行」处理，不留询问。

步骤：

1. `read_file` `./policies/outside-voice.md`；`strict` 档跳过决策点（**不得**写成「已询问，用户选择跳过」）；`normal` / `tweak` 档不询问、不派发，直接落 `skipped:tier=<档>` 后进 5.4。
2. 填充 `./templates/outside-voice-prompt.tmpl.md`，派发 `openspec-ov-review-agent`（修订轮重派时按 outside-voice.md OV-3 增量模式追加 `RevisionScope` 修订点清单）。

   调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch` 执行派发（D-0 判定 → D-1 路径引用型 / D-2 内容注入型，见该技能 `references/dispatch-execute.md`）。传入 `platform`、`agent`（probe 结果中 `id=openspec-ov-review-agent` 的项）、`task_spec`：

   - `task_type`: `doc_review`
   - `task_description`: 填充后的 `./templates/outside-voice-prompt.tmpl.md`（`Change` / `workDir` / `Stage` / `PrimaryReport` + 主审 findings 摘录；`workDir` 按 task_id 从 `$WORK_DIRS` 查表填充，查不到按 Step 2 工作位置表推导。摘录从刚落盘的 `reviews/openspec-review-report.md` 提取，**不含**用户对 findings 的采纳决策。`PrimaryReport` 填锚定后的最终路径 `<workDir>/openspec/changes/<task_id>/reviews/openspec-review-report.md`）
   - `materials`（**类 B 锚定**，按 subagent-dispatch「路径锚定规则」，每项为可直接读取的最终绝对路径）:
     1. `<workDir>/openspec/changes/<task_id>/proposal.md`
     2. `<workDir>/openspec/changes/<task_id>/design.md`
     3. `<workDir>/openspec/changes/<task_id>/specs/**/*.md`（每个非空文件）
     4. `<workDir>/openspec/changes/<task_id>/tasks.md`
     5. 若有：`<workDir>/openspec/changes/<task_id>/intention.md`
   - `constraints`:
     - `output_path: <workDir>/openspec/changes/<task_id>/reviews/openspec-outside-voice-review-report.md`（由 `openspec-ov-review-agent` 直接写入完整报告；只回报结构化结果与路径，不贴正文）
     - 只评审；除写入 `output_path` 指定的评审报告外，禁止修改评审对象、输入材料或其他任何文件；挑战标准在 `openspec-ov-review-agent` 定义内（frontmatter 已载入）
   - `language`: 跟随主会话语言

3. 按共享 Outside Voice 协议的 OV-4 回读实际报告并执行可信度门禁；通过后才消费，失败按协议作废。主代理不得代写、补写或覆盖 OV 报告。
4. `normal` / `tweak` 档本步已整体跳过（5.3 档位表），不涉及宿主 subagent 能力；`strict` 档 → 按上方表格阻断。

#### 5.4 消化

1. 主审 `Verdict`：`BLOCK` / 未消化 Critical → **禁止**进 Step 6；修订四件套（必要时回 Step 4.4）→ **重跑 5.2 增量核验**（派发带 `PriorFindings`=R1 findings 清单 + 修订点，上限 `workflow.artifact_max_round` 轮；**分段模式下按修订点涉及的边重派对应段**——proposal/specs 修订 → 段 specs，design 修订 → 段 design，tasks 修订 → 段 tasks，未涉及段不重派）；修订后若动过四件套须先重跑 **5.1** 机械终检。
2. `APPROVE_WITH_CONCERNS` → decision-point 确认或修订。
3. OV tension / P0/P1 → 按 outside-voice 用户主权逐条决策；**禁止**自动改四件套。
4. 主审重跑后，OV 按 5.3 档位表重做：仅当**上一轮 OV 已运行**（`runtime.plan.outside_voice=ran`）时 `strict` 直接重派（增量核验：OV 只核对「本次修订点是否引入新问题」，见 outside-voice.md OV-3 增量模式）；上一轮 OV 未运行（首轮跳过 / `normal` / `tweak` 未执行）→ 修订轮**不补跑**。

### Step 6：完成 plan 阶段

校验通过、Step 4.5 完成、Step 5.1 机械终检通过、且 Step 5.2 已派发主审（或用户接受 SKIPPED）且无未消化 Critical → 用脚本更新 `state.yaml` 字段（`complete-phase` **不在本步执行**——统一延后到 6.2 按用户决策**执行一次**，避免二次覆盖 `finished_at`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set "runtime.plan.opsx_propose_status=<ok|failed>" \
  --set "runtime.plan.review_round=<N>" \
  --set "runtime.plan.review_log_file=<path|skipped:after_all>" \
  --set runtime.plan.review_report=openspec/changes/<task_id>/reviews/openspec-review-report.md \
  --set runtime.plan.review.skipped=false \
  --set runtime.plan.review.round=<N，与 review_round 同值> \
  --set runtime.plan.review.started_at=<主审派发成功时刻 ISO> \
  --set runtime.plan.review.finished_at=<主审完成时刻 ISO> \
  --set "runtime.plan.outside_voice=<ran|skipped:tier=tweak|skipped:<reason>|not_run:<reason>>" \
  --set runtime.plan.outside_voice_report=openspec/changes/<task_id>/reviews/openspec-outside-voice-review-report.md
```

- ⚠️ 嵌套 `runtime.plan.review.*` 与扁平 `review_round`/`review_report` **必须一致**（同一次主审执行态，本块是它的时间线；`review.round` = `review_round` 同值）。5.2 主审被用户批准跳过 → `review.skipped=true`、`round=0`、两个时间留空，且 `review_report` 记 `skipped:<reason>`。

任一项不满足 → 阻断并输出失败原因。

#### 6.1 深化设计决策点（阻塞）

plan 完成后，深度设计（design）是**可选**衔接阶段。**本决策点是否提供，由档位决定**
（读 `state.yaml` 的 `workflow.mode`；档位 → 阶段序列的唯一真相在代码表
`src/core/runtime/tasks/task-kind-layout.ts` 的 `modePhases`，本技能不内联）：

| 档（`workflow.mode`） | 本决策点 |
| --- | --- |
| `strict` | ✅ **提供** —— `design` 在它的阶段序列里 |
| `normal` | ⛔ **不提供** —— `design` **不在** `normal` 的序列里 ⇒ **直接落 `tasks`**（走 6.2 的 B 支，标 `design.status=skipped`） |
| `tweak` | — **不经过本技能**（`plan` 不在它的序列里），天然无此决策 |

> ⚠️ `normal` 档下**不要**把 A 支呈现给用户 —— 那会让 `workflow.phase` 落到一个不属于本档的阶段。
> 档位在 `specify` 出口就已冻结（`./policies/risk-signals.md` §5），本技能**不判档、不改 `mode`**。

按 `./policies/decision-point.md` 暂停，询问是否进入深度设计深化：

```text
四件套已锁定。是否需要把高层 design.md 深化为 detailed-design.md（含可选专项设计）？

A. 是 — 需要深化设计，下一步进入深化设计阶段
B. 否 — 不需要深化设计，下一步进入详细任务规划阶段
```

**推荐规则**（可附在选项旁，不强制）：涉及跨服务、数据模型、对外 API 契约、领域模型或高风险 → 推荐 A；四件套已把架构、模块、接口、数据流写清、无需专项展开 → 推荐 B。

**B 的代价（显式接受）**：跳过深化 ⇒ 本变更不做方案质量主审（架构边界/耦合/单点、生产失败场景、DRY/过度工程、热点、分发架构等维度不执行评审）；高层方案已由 plan 主审 D4（设计合理性）/ U1（风险与失败模式）覆盖。

**风险轴闸门（`risk_level=critical` 时）**：本决策点**只保留 A**，不呈现 B —— 高危变更必须深化设计，不得跳过。发问时须写明依据（如 `risk_level=critical（命中风险一票：安全 / 鉴权 / 权限）`）。降档须先由用户按 `./policies/decision-point.md` 显式下调 `requirement.risk_level`（两轴复核只升不降，`./policies/risk-signals.md` §4）。

#### 6.2 按决策推进阶段

**A（深化）** → 标记 `workflow.enable_deep_design=true`，推进 design 阶段（`complete-phase` **不带 `--next-phase`**：由脚本按代码表 `phasesForMode` 派生下一段，`strict` 档派生即 `design`，不内联第二张转移表）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set workflow.enable_deep_design=true

node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase plan
```

输出：`[polaris-flow 开发]提案 - 提案阶段完成：四件套已落盘；四件套产物已评审；intention.md 已迁入（tasks.md 为粗骨架，细计划由 `tasks` 阶段覆写）。`

**B（跳过深化）** → 标记 `workflow.enable_deep_design=false` 与 design 跳过，直接推进 tasks（显式传 `--next-phase tasks`：`strict` 档派生值是 design，与用户「跳过深化」决策分歧，此处单点覆盖；`normal` 档派生值即 tasks，传参与派生一致）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set workflow.enable_deep_design=false \
  --set runtime.design.status=skipped \
  --set "runtime.design.review_report=skipped:用户选择跳过深度设计（本变更不做方案质量主审；高层方案已由 plan 主审 D4/U1 评审）"

node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase plan --next-phase tasks
```

输出：`[polaris-flow 开发]提案 - 提案阶段完成：四件套已落盘；四件套产物已评审；intention.md 已迁入；已跳过深度设计。（tasks.md 为粗骨架，细计划由 `tasks` 阶段覆写）。`

**A / B 两分支共用同一出口**，运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。
状态行与「恢复」行取下方值（A 分支应得 `design`、B 分支应得 `tasks`，但以脚本输出为准）：

```text
[polaris-flow 开发]提案 - 阶段完成，状态已落盘。
恢复：先读 openspec/changes/<task_id>/ 的四件套与 reviews/openspec-review-report.md，再从下一步技能的 Step 0 开始。
```

## 退出条件

- 四件套存在且 Step 5.1 机械终检通过（含 `tasks-lint`）
- Step 4.5 intention 已迁入或合法跳过
- Step 5.2 主审已派发（或用户接受 SKIPPED）且无未消化 Critical
- Outside Voice 已按 5.3 档位表处理（`strict` 已运行 / `normal` 已标 `skipped:tier=normal` / `tweak` 已标 `skipped:tier=tweak`）
- Step 6.1 深化设计决策点已处理并记录（strict 档经用户选择；normal 档直接落 B 支）
- `workflow.phase=design`（深化）或 `workflow.phase=tasks` 且 `runtime.design.status=skipped`（跳过深化）

## 上下文压缩恢复

重载：`task_id`、`workflow.artifact_review_mode`、`runtime.plan.generate_mode`、`runtime.plan.next_batch`、`workflow.mode`、四件套路径、`review-log.md`（若有）、`reviews/openspec-review-report.md`、停在哪一步。
若停在 4.4 批间 → 按 `next_batch` 定位下一批，续派 `openspec-artifact-generate-agent`，**不要**从头重生成已冻结批次。
若停在 5.2/5.4 未消化 → 先完成评审消化，勿无故重跑 `/opsx:propose` 或整段 5.4。
若停在 5.1 未通过 → 先补齐四件套 / 修 lint，再进 5.2。
若停在 6.1 决策点 → 完成深化设计决策（A 深化 / B 跳过）后再按 6.2 推进 phase。
