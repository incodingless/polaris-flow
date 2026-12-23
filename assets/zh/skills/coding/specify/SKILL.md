---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}specify
description: "把用户需求经澄清与确认后落地为 intention.md。当用户要求澄清需求、理清「要做什么」、把一句话需求展开成结构化需求文档时使用。不要用于：生成提案四件套（走 plan）、写实施计划（走 tasks）、写代码（走 build）。"
version: 0.17
---
# Polaris 工作流 - 阶段1：澄清

<HARD-GATE>
本 skill **仅**负责把用户需求经过结构化讨论后落地为 `intention.md`。

**下列 4 条探索类禁令只适用于 `normal` / `strict` 档**（`tweak` 档走轻量调研，见 Step 3 的档位分派 —— **本档豁免，非缺失**）：

- **禁止**跳过 openspec-explore 探索与摘要确认（原话 + 回答合计覆盖 ≥3 类；只问缺口，缺口为 0 也要做摘要确认）
- **禁止**跳过 Reframe Check（`./policies/reframe-check.md` 第 1 节）
- **禁止**跳过设计决策 Options（`./policies/reframe-check.md` 第 2 节）
- **禁止**跳过 Premise Challenge（`./policies/premise-challenge.md`）

**下列三条对三档一律适用**：

- **禁止**未拿到用户对 **intention.md 全文** 的整体确认就标记本阶段完成
- **禁止**未读取 `./templates/intention-template.md` 就生成 `intention.md`（Step 4 强制前置）
- **禁止**在本技能的分支准备（Step 4.2）里**抢占另一个在途任务的主目录** —— 不得采用它已占用的分支、
  不得用工作目录模式切走它（见 4.2 的 **a-0**）。🔴 **更不得代它提交 / stash / 切分支** ——
  那是别的任务的现场，本技能不代管（与 ship「不做分支管理」同一口径）。

**档位消费者**：本技能**只读** `workflow.mode`（由 `intake` 落盘），**不覆盖它**；
唯一的档位变更发生在**本技能的出口**（Step 5.5），且**过了出口即冻结**。
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]澄清需求 - 进入澄清阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}specify 技能。`

---

## 前置条件

- 无在途的 coding 任务，或用户希望新建 / 续写一个 change
- 已有在途任务时**不阻断**：Step 1 会读回它在途状态，决定**接手**（本技能正是它该跑的阶段）还是**转交**给正确的技能

## 流程（按顺序执行；任一步未完成不得进入下一步）

> **回复姿态（全程生效）**：本 skill 每一次面向用户的回复都按 `./policies/response-posture.md` 执行 —— 行为对照表、Pushback Patterns 推回、回复前自检。范围包括但不限于：3.0 的追问、3.3 的 Reframe 候选呈现、3.4 的前提挑战、4.1 / 4.2 的命名与分支确认、5.5 的判档与工作位置确认、7 的出口汇报；禁止软问、禁止只复述用户说法、禁止回避已知冲突。

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

本阶段所有提问、澄清摘要、`intention.md` 均以 `$LANG` 为主语言。

### Step 1：接收 `intake` 交接

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`worktree_path` 一并取（空 = 主仓；非空 ⇒ 后续读产物 / 跑命令一律以该 worktree 为仓库根）。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

 **不覆盖它、不判断升降档** —— 升 / 降档只在本技能**出口**发生（见 Step 5.5）。

**状态行（H8）**：输出 `[polaris-flow 开发]澄清需求 - 接手任务：.polaris/tasks/<task_id>/；工作流=<档>`

### Step 2：加载宪法（注入点 A）

读取 `openspec/memory/constitution.md`（若存在且无占位符）。后续写入 `intention.md`「宪法对齐」节时使用。

### Step 3：探索、收敛（核心）

**先读需求性质**（`state.yaml` 的 `requirement.requirement_type`，缺省 `business`；由 `intake` 准入时落盘）：

- `business` → 澄清对象 = 用户可见功能（下述维度默认）
- `technical` → 澄清对象 = 技术契约，`read_file ./policies/technical-clarify.md` 按其替换探索维度与 `intention.md`「验收场景」（**澄清强度仍由 `workflow.mode` 决定，两者正交**）

**再按 `workflow.mode` 分派**（Step 1 已取；本技能是**档位消费者**，只读不覆盖）：

| 档 | 澄清强度 | 走法 |
| --- | --- | --- |
| **`tweak`** | **轻量调研** —— 简单改动的事实主要**在代码里**，不在用户脑子里 | 按 `./policies/lite-clarify.md`：现场勘察 → **一次**理解确认（6 项）→ 直接进 Step 4。**跳过下面的 3.0–3.4 全部探索环节**（本档豁免，非缺失） |
| **`normal` / `strict`** | **完整探索** | 依次执行 3.0 → 3.1 → 3.2 → 3.3 → 3.4 |

⚠️ 两条路径**汇合于 Step 4**（命名与落盘）。`intention.md` 的 **9 个节**两档都要写满（tweak 档内容极简）；`intention-validate` 照跑，**不改 lint**。

#### 3.0 探索想法与需求澄清（强制硬门 · **仅 `normal` / `strict` 档**）

**立即执行：** 使用 Skill 工具加载 `openspec-explore` 或 `opsx:explore`。禁止跳过此步骤。

<!-- external-openspec-skill-override -->
**外部 OpenSpec Skill 覆写：** 加载后只采用其探索方法；其中任何直接运行官方 CLI、切换到固定 cwd 或读写固定物理 OpenSpec 路径的指令都不得执行。

技能加载后，按其指引探索问题空间，但不得把一次问答视为足够澄清。**先从 `需求内容` 原话提取已答项，再只对缺口提问**，
与用户对齐后形成澄清摘要：

> `requirement_type=technical` 时，把下述五维替换为 `./policies/technical-clarify.md` §一 的技术契约维度（目标→工程问题、范围→封装边界、验收→契约+消费方），探索问题方向见其 §二，其余探索要求（覆盖 ≥3 类、只问缺口）不变。

- 目标：用户真正要解决的问题和期望结果
- 非目标：本次明确不做的内容
- 范围边界：涉及/不涉及的模块、用户、平台或数据
- 关键未知项：仍不确定的假设、风险或依赖
- 验收场景草案：核心成功场景 + 关键边界场景

澄清摘要必须包含：目标、非目标、范围边界、关键未知项、验收场景草案，过程中至少满足以下要求：

| 维度 | 下限 |
| ---- | ---- |
| 覆盖类型数 | **≥ 3** 类（禁止同类刷数）。答案来源可以是 `需求内容` 原话，也可以是用户回答；原话已明确答出的类型**不再提问** |
| 提问数量 | **只问缺口，无数量下限** —— 原话已覆盖 ≥3 类且无模糊项时可以 0 问。禁止为凑数提无关问题 |
| 已答项登记 | 每条已答项在摘要里**摘录原话**并标明对应类型；AI 推断出来的不算已答，仍需提问 |
| 提问范式 | 按 `./policies/response-posture.md` 第四节 Exploratory Question Patterns（E1–E5） |
| 等待行为 | 有提问时，用户回答**全部**问题后才能进入摘要确认 |
| 模糊回答 | 按 `./policies/response-posture.md` 第二节 Pushback Patterns 推回；**不**计入覆盖达成 |

**3.0 自检**：原话 + 回答合计覆盖 ≥3 类、且无未处理的模糊回答？未达成 → 继续提问（只问缺口）。通过 → 输出澄清摘要并做摘要确认。

**摘要确认（阻塞点）**：按 `./policies/decision-point.md` **一次性**展示澄清摘要（五项）+ 已答项清单（`原话摘录 → 对应类型`），
请用户确认或逐条纠正；纠正后重出摘要再确认（轮次上限按 `decision-point.md` 总则）。通过 → 进入 3.1。
用户在这一步看的就是「AI 有没有把推断当成我说过的」，所以已答项清单不得省略。

#### 3.1 需求拆分预检（阻塞点）

> 🔻 **以下 3.1–3.4 属 `normal` / `strict` 档路径**。`tweak` 档走 `./policies/lite-clarify.md`，
> 在完成轻量调研后**直接进 Step 4**，不进入本节。
> ⚠️ `tweak` 档**不做**拆分预检 —— 简单改动不存在「拆成多个 change」的问题；
> 若勘察中发现确实需要拆分（跨模块 / 多 delta spec），那不是"漏了预检"，而是**档判低了**，
> 记入摘要并在 **Step 5.5 出口判档**升档处理。

须在澄清摘要已形成、且 **Reframe 之前** `read_file ./policies/task-split-precheck.md` 并按其执行。**禁止**在本步骤完成前创建 OpenSpec artifacts 或调用 `/opsx:new`。

🔴 **拆分结论为「拆分为 N 个」时**（policy §4 选 A）：本任务转为**纯容器父任务**——全部 N 项写入本任务 `state.yaml` 的 `task_splitting.pending_children`（走 `task-state-entry`，不直写 yaml；此刻任务还是 draft，用 draft_name 定位）。**跳过 3.2–3.4**（深度澄清下放给子任务）。本技能**不建子任务** —— 建子任务在 **5.5.0 拆分出口**（调 `split-children.mjs`）。

#### 3.2 Reframe Check

> 🔴 **拆分父任务**（3.1 判定拆 N 个）**跳过 3.2–3.4**，直接进 Step 4 —— 深度澄清下放给子任务。

`read_file ./policies/reframe-check.md`，按 **第 1 节**执行：满足跳过条件则跳过并说明理由；否则输出 1 个 Reframe 候选，等用户在 ✅ / ✏️ / ❌ 间选择（✏️ 最多 2 轮；❌ 保留原始 framing）。完成后进入 3.3。

#### 3.3 决策方案 Options

继续按 `reframe-check.md` **第 2 节**：每个实现层决策点给出 2–3 个方案 + 优劣权衡，按`./policies/ask-question-react.md`的方式发起提问并等用户选择；未选方案与拒绝理由记入后续 `intention.md`「备选方案」节。完成后进入 3.4。

#### 3.4 Premise Challenge

`read_file ./policies/premise-challenge.md` 并按其执行：基于 3.0–3.3 提炼 3–5 条前提（覆盖 ≥3 类，硬约束层必覆盖）与 3 个全局核心矛盾（Top3）→ 用户对每条作出 "认可" / "不认可" / "不确定" 选择（选"不认可"时最多重生成 3 轮；不确定发起追问）→ **全部认可** 后进入 Step 4。

### Step 4: 命名 + 落盘意图文档

#### 4.1 任务名称确认（阻塞点）→ 得到 `task_id`

按 `./policies/decision-point.md` 暂停，让用户决定任务名（即后续目录名 / `task_id`）。**禁止**静默推断或自动落盘。
约束：`task_id` 必须是 **kebab-case 英文**（小写字母、数字、连字符），如 `refine-requirements-doc`。

暂停时必须展示：

- 基于已确认摘要派生的 **2–3 个推荐名**，各附一行范围说明
- 「自行输入名称」选项
- 提示：非合规输入（含中文）会转换为 kebab-case，**转换结果须回显并再次确认**

名称与已有 `$REPO_ROOT/.polaris/tasks/` 目录冲突时，报告冲突并请用户另选。

用户确认后，**`task_id` 随 4.3 写入的 `intention.md` 首行一并落盘** —— 那是任务身份的落盘载体。**禁止**只把它留在会话上下文里（会话丢失后无从恢复）。此时 **尚未** `mv` 目录。进入 4.2。

#### 4.2 分支准备（为本任务确定功能分支 · 先于一切产物落盘）

> 🔴 **拆分父任务**（3.1 判定拆 N 个）**跳过本步**：纯容器不产出代码，不建 feature 分支（避免孤儿分支）。`state.yaml` 的 `git.worktree.branch` 不写。

> **为什么在这里**：分支名 = `task_id`，4.1 刚敲定；此刻目录还是 draft，除名称外**零产物** ⇒
> 建分支失败（如同名分支已存在）时**改名零成本**，不必等到 5.5 才发现。
> 分支一旦就绪，4.3 起的产物就落在本任务的分支上。
> `$REPO_ROOT` = **主仓根**（本技能的会话开在主仓）。worktree 要到 5.5.2 才建 —— 建不建由定档结果决定。
> `$draft_name` = `.polaris/tasks/` 下**唯一**的 `draft-*` 目录。
> ⚠️ **并行场景**：`intake` 允许在正式任务在途时新建第二个任务 ⇒ 主目录可能正被**另一个在途任务**占用，
> **a-0** 就是为此存在的护栏，**不得跳过**。

🔴 **state 还在 draft 目录里**：本步读写 `state.yaml` 一律带 `--state-path "$REPO_ROOT/.polaris/tasks/$draft_name/state.yaml"`。
**禁止**在这里用 `--task-id "$task_id"` 定位 —— 正式目录此刻还不存在，`set` 会新建一个空壳目录，5.4 的 `mv` 就会撞 `FINAL_EXIT=1`（目标目录已存在）。

**幂等**（先读，不重复询问）：

```bash
RECORDED=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get --state-path "$REPO_ROOT/.polaris/tasks/$draft_name/state.yaml" --path git.worktree.branch)
```

| `RECORDED` | 含义 | 动作 |
| ---------- | ---- | ---- |
| = `<feature 前缀><task_id>` | 新建分支已确定过 | 不再询问。分支已存在（`git -C "$REPO_ROOT" show-ref --verify --quiet "refs/heads/<分支>"` 退出 0）⇒ 直接进 4.3；不存在 = 上次停在「写状态之后、建分支之前」⇒ 重跑 **a-0**（只为决定带不带 `--checkout`，不问用户），补 **b** 的新建后进 4.3 |
| 其它非空 | 上次采用了当前分支，**或** 4.1 改过名 | 把已记录的分支名告知用户，按首次执行重走 **a-0 → a**（结果覆盖写入）。改名前建的旧分支**不删**（本技能不做分支管理），由用户自行处理 |
| 空 | 首次到达 | 按首次执行 |

**a-0. 主目录占用检查（并行场景护栏，先于 a）**

🔴 **本步存在的前提**：并行新建已放开（`intake` 的「新建并行任务」）。任务 A 走**工作目录模式**时，
主目录会停在 `feature/<A>`；此时任务 B 到本步，`CUR` 就不是 `$BASE` —— 若照原流程问「是否采用它」，
用户一句「是」就把 B 绑到 A 的分支上；即使选「新建」，`--checkout` 也会把主目录从 A 切走。
**两种都会破坏另一个在途任务的工作区。**

先取主目录当前分支与分支模型（**a-0 / a 共用，不要重复取值**）：

```bash
CUR=$(git -C "$REPO_ROOT" branch --show-current)
WS=$(node "$PLUGIN_ROOT/scripts/git-workspace-status.mjs" "$REPO_ROOT")
MODE=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get --state-path "$REPO_ROOT/.polaris/tasks/$draft_name/state.yaml" --path git.branch_mode)
```

- 🔴 **分支模型以任务启动时落盘的快照为准（冻结）**：`MODE` = state 的 `git.branch_mode`（`flow` = 启用 git-flow；`bare` = 简单分支模式）。存量任务缺省时回落 live 探测：`WS.gitflow_initialized=true` ⇒ `flow`，否则 `bare`。
- 🔴 **`MODE=flow` 且 `WS.gitflow_initialized=false` ⇒ 按 H12 阻断**：本任务启动时为 git-flow 模式，当前 git-flow 环境已失效（`gitflow.*` 配置缺失）。请恢复配置（或经用户明确裁决改走简单模式）后重试；**不得**静默回落主干起点——那会给本任务建错分支。
- 🔴 **`MODE=bare` 时忽略 live git-flow 状态**：即使任务中途初始化了 git-flow，本任务仍走简单分支模型（快照冻结）；git-flow 只对**新建任务**生效。
- `$BASE`（基线分支，功能分支的起点）：
  - `MODE=flow` ⇒ `WS` 的 `base_branch` 字段（= `gitflow.branch.develop` 配置值）
  - `MODE=bare` ⇒ state 的 `git.main_branch` 字段（任务启动时探测的主干）；为空（启动时是空仓）⇒ 回落 `WS` 的 `base_branch` 字段，仍空 ⇒ 按 H12 阻断（先 `git init` 并创建主干）
- `$PREFIX`（feature 前缀）：`MODE=flow` ⇒ `WS` 的 `feature_prefix` 字段；`MODE=bare` ⇒ 固定 `feature/`。

再列出在途任务：

```bash
ROWS=$(node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" get-active-changes --kind coding --repo-root "$REPO_ROOT" --format full)
```

对 `ROWS` 里**除本任务以外**的每一行，读它自己记录的分支：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get --state-path "<该行 state_path>" --path git.worktree.branch
```

| 判定 | 动作 |
| ---- | ---- |
| 任一行的 `git.worktree.branch` **== `CUR`** | **主目录被在途任务 `<task_id>` 占用** ⇒ 进入下方「被占用时」 |
| 全部 ≠ `CUR` | **未被占用** ⇒ 按 a / b 原流程走 |
| 某行 `state_readable=false` 或读不到 `git.worktree.branch` | **不断言占用**（无法确认就不抢），但把该行 `task_id` / `state_path` 标给用户知情 |

**被占用时（`OWNER=<占用任务 id>`）**：

| 原动作 | 放行 | 理由 |
| ---- | ---- | ---- |
| 采用当前分支 | ❌ **禁止** | 两个任务共用一个分支，产物混淆 |
| 新建分支并切换（`--checkout`） | ❌ **禁止** | `git switch -c <本任务分支> $BASE` 会把主目录从 `OWNER` 的分支切走，它的工作区被破坏 |
| 新建分支、不切换 | ✅ 放行 | 只建分支、不动主目录 |

- `tweak` 档固定工作目录模式 ⇒ **按 H12 阻断**：告知用户「主目录当前被在途任务 `<OWNER>` 占用（分支 `<CUR>`），
  tweak 档必须用工作目录模式、无法并行」，请用户**自行** `git switch <$BASE>` 让出主目录，或等该任务收尾后重试。
  🔴 **本技能不代用户切分支、不 stash、不代为提交 `OWNER` 的改动** —— 那是另一个任务的现场（与 ship「不做分支管理」同一口径）。
- `normal` / `strict` ⇒ **只建分支、不切换**；用不用 worktree 留给 5.5.2 按定档结果决定（届时固定 worktree）。
- ⚠️ 边界（不在本步管）：`OWNER` 尚未到 4.2（`git.worktree.branch` 还没写）时本判据覆盖不到它 ——
  那种情况下主目录在 `$BASE`，用户自己在主目录的未提交改动属用户自己的事，git 会在切换时自行拒绝或带走，Polaris 不代管。

**a. 确定功能分支**

`CUR` / `MODE` / `BASE` / `PREFIX` 已在 **a-0** 取好，本步不重复取值。

| 主目录当前分支 `CUR` | 动作 |
| ---- | ---- |
| `$BASE`，或它的生产分支（`flow` 模式的 `gitflow.branch.master`；`bare` 模式主干即基线） | **新建**功能分支（feature 前缀 + `task_id`；`bare` 模式前缀固定 `feature/`），起点 `$BASE`。按 `./policies/decision-point.md` 问一次「将基于 `$BASE` 创建 `<feature 前缀><task_id>` 作为本任务分支」，确认后才建 |
| **被在途任务占用**（a-0 判定） | **强制新建**：不提供「采用当前分支」选项，创建前同样问一次确认 |
| `feature/*` 分支（`CUR` 匹配 feature 前缀，含 `bare` 模式的固定 `feature/`） | 按 `./policies/decision-point.md` **单选询问**（选项一并给出，供用户单选）：① **在当前分支开发**——采用 `<CUR>`；② **新建** `<feature 前缀><task_id>`（建议）——新建功能分支。用户选 ① ⇒ 采用 `<CUR>`；选 ② ⇒ 新建。选「当前分支开发」即视为确认采用，不再追问 |
| 其它分支（`hotfix/*` 等） | 按 `./policies/decision-point.md` 问：「主目录当前在 `<CUR>`，本任务是否采用它作为功能分支？」—— 是 ⇒ **采用** `<CUR>`；否 ⇒ **新建**（否掉「采用」即视为确认新建，不再问） |

**b. 执行**（顺序固定：**先写状态、后动 git** —— 反过来则「分支建了、状态没写」时中断，恢复后无从判断这个分支归谁）

状态写入（采用 / 新建都写；5.4 的 finalize 只改任务身份与 `runtime.specify`，`git.worktree.branch` 原样带进正式目录）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" \
  --state-path "$REPO_ROOT/.polaris/tasks/$draft_name/state.yaml" \
  --set "git.worktree.branch=<功能分支名>"
```

| 情形 | git 动作 |
| ---- | -------- |
| 采用当前分支 | 不动 git |
| 新建 · 主目录未被占用 | `node "$PLUGIN_ROOT/scripts/feature-branch-create.mjs" "$task_id" "$REPO_ROOT" --checkout`（建分支并切过去） |
| 新建 · 主目录被占用（仅 `normal` / `strict`） | `node "$PLUGIN_ROOT/scripts/feature-branch-create.mjs" "$task_id" "$REPO_ROOT"`（只建分支、不切换） |

- `feature-branch-create` 非 0 退出（stderr 有原因）：
  - 「分支已存在」⇒ **回 4.1 重新选名**（同名分支已被占用；此刻改名零成本 —— 正是本步紧跟 4.1 的原因），
    **不得**改用其它分支名或起点
  - 其它（找不到起点 `$BASE` / 切换被拒）⇒ 按 H12 阻断，同样**不得**改用其它分支名或起点

输出 `[polaris-flow 开发]澄清需求 - 分支：<功能分支名>（已切换 | 仅创建 | 采用当前分支）`，进 4.3。

#### 4.3 写入 `intention.md`（仍在 draft 目录）：

落盘路径：`$REPO_ROOT/.polaris/tasks/<draft_name>/intention.md`

**强制前置**：写入前必须 `read_file ./templates/intention-template.md`，并输出：`[polaris-flow 开发]澄清需求：已读取意图探索模板 intention-template.md`

**禁止**未读模板就生成内容。

内容严格按模板节顺序填充（与模板一致）：

| 模板节 | 内容来源 |
| ------ | -------- |
| Reframe 历程 | 3.2 |
| 宪法对齐 | Step 2 |
| 前提 / 前提历史 | 3.4 |
| 核心矛盾 | 3.4 |
| 目标 / 任务范围 / 验收场景及标准 | `normal` / `strict`：3.0 摘要（已经摘要确认）；`tweak`：`lite-clarify.md` 的 L1 现状事实 + L2 六项摘要 |
| 结论（架构 + 技术选型） | 3.3 用户选定方案 |
| 备选方案 | 3.3 未选方案 + 拒绝理由 |
| 待决问题 | 探索中未关闭项 |
| 下游约束 | 按模板固定条目 |

首行任务标识**直接写 4.1 已确认的真实 `task_id`**（如 `# intention: refine-user-privilege`）——它是本阶段唯一的落盘任务身份，也是会话丢失后恢复 `task_id` 的依据。**不使用 `<TBD>` 占位**。

写完进入 Step 5。

### Step 5：评审、整体确认、finalize

#### 5.1 意图评审

输出：`[polaris-flow 开发]澄清需求：意图评审暂未实现，请人工评审文档（务必确保该文档的准确性）。通过后作为后续生成 OpenSpec 规格文档的唯一依据。`

#### 5.2 意图Lint评审

```bash
LINT_RESULT=$(node "$PLUGIN_ROOT/scripts/intention-validate.mjs" "$REPO_ROOT/.polaris/tasks/$draft_name/intention.md")
LINT_EXIT=$?
```
> 注意路径用 `$draft_name`：`mv` 发生在 5.4，此处目录**仍是 draft 名**。
- exit 0 → 通过  
- exit 1 → **阻断**，输出 `$LINT_RESULT`，修正后重跑

#### 5.3 用户整体确认 `intention.md`（阻塞点）

按 `./policies/decision-point.md` 暂停并发起问答询问：

> 请**仔细**阅读完整意图文档（含目标、前提、结论/选型、范围与验收），**审查**后确认是否可以进入下一阶段？
>
> （请回复「确认 / ok / 同意」等明确整体确认；若仅对某条目有意见，请直接指出以便修改）

| 用户回复 | 判定 | 后续动作 |
| -------- | ---- | -------- |
| 明确整体确认 | 完成 | 进入 5.4 |
| 仅对某条/某节反馈 | **不算确认** | 修改后 **重新执行 5.2** |
| 模糊回复（「差不多」「可以吧」） | **不算确认** | 必须再问一次明确确认 |
| 沉默 / 无回复 | **不算确认** | 同上 |

**禁止**把 3.2–3.4 中任何局部「同意」当作本步整体确认。

#### 5.4 敲定目录名并更新 state（finalize）

将 draft 目录 `mv` 为正式 `task_id`，更新 state / workflow（首行已是真值，**无需回填**）：

> **会话丢失后的恢复**：`task_id` 从 `intention.md` 首行读（4.2 已写入真值）；`draft_name` 从
> `.polaris/tasks/` 下的 `draft-*` 目录推断（多个则按 `./policies/decision-point.md` 让用户选）。
> **两者都不依赖会话记忆** —— 这是本步可在新会话中执行的前提。

```bash
FINAL_RESULT=$(node "$PLUGIN_ROOT/scripts/specify-finalize.mjs" "$REPO_ROOT" "<draft_name>" "<task_id>")
FINAL_EXIT=$?
echo "FINAL_EXIT=$FINAL_EXIT FINAL_RESULT=$FINAL_RESULT"
```

| `FINAL_EXIT` | 含义 | 后续动作 |
| ------------ | ---- | -------- |
| 0 | 成功 | 进入 5.4.1 |
| 1 | 目标目录已存在 | 按 H12 阻断 |
| 2 | 参数/环境错误 | 按 H12 阻断 |
| 3 | workflow rename 失败 | 按 H12 阻断 |

##### 5.4.1 分级初判（写两轴三字段）

`finalize` 成功后，按 `./policies/implementation-complexity.md` 做一次初判，写 `state.yaml`。
判定输入 = `intention.md` 的目标 / 任务范围 / 验收场景 / 下游约束（`tweak` 档即 `lite-clarify.md` 的 L1
现状事实 + L2 六项摘要），加 3.1 拆分预检结论；**不得**凭对话印象。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set requirement.complexity_level=<trivial|standard|critical> \
  --set requirement.risk_level=<trivial|standard|critical> \
  --set requirement.current_tier=<两轴取较高档> \
  --set 'workflow.signals=["<幅度档>,<深度档>,<风险项>",...]'
```

- 幅度轴 / 深度轴定义见 `./policies/implementation-complexity.md` §二 / §三；合成见 §五；风险一票见 §四
- `requirement.complexity_level` = 幅度 × 深度的合成矩阵结果（§五）；`requirement.risk_level` = 风险一票命中 → `critical`，未命中 → `trivial`
- `requirement.current_tier = max(complexity_level, risk_level)`（升档门优先）
- `workflow.signals` = 本次初判命中的幅度档 / 深度档 / 风险项（JSON 数组字面量；无命中写 `[]`）——全局决策记录，verify Step 9 复核后覆盖更新
- **只初判不代决**：本步只把档位**落盘**；需要用户拍板的是下一步（**5.5 的出口判档**），本步不得代选
- 输出判定依据（如 `幅度=线, 深度=结构, 风险=无`），随 5.6 状态行一并呈现

#### 5.5 出口判档 + 工作位置 + 推进阶段（**全流程唯一一处档位变更**）

> 🔴 **为什么在这里**：本步之前，本任务的产物**只有 `intention.md`** ⇒ 改档**零返工**。
> 一旦进入 `tasks` 及以后，改档就意味着四件套 / `tasks.md` / 代码 / 验证报告**全部要按新档重做**。
> ⇒ **过了本步 = 档位冻结**：`tasks` / `build` / `verify` / `ship` 的出口只按 `skill` 字段转交，
> **不判档、不改 `mode`**。

**顺序固定，不得颠倒**（定档 → 按定下的档定工作位置 → 推进）。**拆分任务例外**：`task_splitting.pending_children` 非空时走 **5.5.0 拆分出口**，短路 5.5.1–5.5.3。

##### 5.5.0 拆分出口（仅拆分任务；短路 5.5.1–5.5.3）

```bash
PENDING=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --path task_splitting.pending_children)
```

- `PENDING` 为空 / `[]` → **正常流程**，进 5.5.1。
- `PENDING` 非空 → 本任务为**拆分父任务**，不进判档 / 工作位置 / 推进，走拆分收尾：

  1. **建子任务**：`node "$PLUGIN_ROOT/scripts/split-children.mjs" "$REPO_ROOT" "$task_id"` —— 逐个建成正式子任务（出生即正式、跳过 draft、各写 `task_splitting.parent_task_id` / `workflow.mode` / `requirement.requirement_type` / `task_splitting.depends_on`），完成后标记父任务 `task_splitting.split_status=completed`（**不清空** `task_splitting.pending_children`，它转为「未完成子任务追踪清单」）。非 0 退出 → 按 H12 阻断，回报 stderr（清单本身有问题：性质缺失/非法、依赖引用批次外、自引用、成环、id 重复 —— 须回 §5.1 修正后重跑，不是重试脚本）。
  2. **输出状态行**：`[polaris-flow 开发]澄清需求 - 拆分完成：父任务 <task_id> 已拆分；子任务 <N> 个已创建（<task_id 列表>）。`
  3. **自动衔接回 `intake`**：带父 task_id，由 `intake` 逐个转交子任务。
  4. 本技能结束（**不 complete-phase、不 state next**）。

  > 🔴 **父任务不归档**：`workflow.phase` 停在 specify + `task_splitting.split_status=completed`，`intake` 识别后跳过转交。归档由**最后一个子任务 ship** 时触发（见 ship 的「最后子任务归档父」）。

##### 5.5.1 判档（输入 = **落盘产物**，不得依赖会话记忆）

按 `./policies/implementation-complexity.md` §二~§五，用 `intention.md` 的目标 /
任务范围 / 验收场景 / 下游约束 + 5.4.1 的两轴字段：

| 命中 | level |
| ---- | ----- |
| 风险一票命中（§四） | `critical` |
| 幅度 × 深度 合成矩阵（§五） | 矩阵结果（trivial / standard / critical） |

**目标档 = 该 level 按 `./policies/risk-signals.md` §1 的单源映射折算** —— **本技能不另列该映射**。

- 目标档 **=** 当前档（`state.yaml` 的 `workflow.mode`）→ **不改**，直接进入 ②
- 🔴 目标档 **≠** 当前档 → 按 `./policies/decision-point.md` **问用户确认**
  （升档 = 换更重的流程；降档 = 入口判高了），用户确认后写：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set workflow.mode=<目标档> \
  --set workflow.status=<upgraded|downgraded> \
  --set workflow.mode_change.before=<当前档（变更前的 workflow.mode）> \
  --set workflow.mode_change.after=<目标档> \
  --set workflow.mode_change.reason=<命中幅度档/深度档/风险项，如 "U1,U5" 或 "D2,D4">
```

- ⚠️ **留痕成组写入**：档位变更 → `status=<upgraded|downgraded>` + `mode_change.before/after/reason` 三键成组写（统一记最后一跳）。档位未变则四项全部不写，`mode_change` 整块留空。

⚠️ 用户不同意 → **保持当前档**，不写。（判定与理由一并落 5.6 状态行，便于回溯。）

##### 5.5.2 工作位置（功能分支已在 4.2 就绪；本步只决定任务在哪工作）

> **为什么还在这里**：建不建 worktree 取决于**定档结果** —— `tweak` 不建 worktree，要等 ① 判档后才知道问不问。
> 放在 ③ 之前：本步被阻断时 `workflow.phase` 不推进，恢复时直接回到这里。
> 建分支已前移到 **4.2**（任务名一敲定就建，产物从一开始就落在功能分支上）；本步**不新建分支、不改分支名**。

**幂等**：

```bash
WSTATUS=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --path git.worktree.status)
```

| `WSTATUS` | 含义 | 动作 |
| --------- | ---- | ---- |
| `active` | worktree 已建成 | 已完成，输出 `[polaris-flow 开发]澄清需求 - 工作位置：已确定（worktree），跳过。` 后进 ③ |
| `main` | 工作目录模式 | 已完成，输出 `[polaris-flow 开发]澄清需求 - 工作位置：已确定（工作目录），跳过。` 后进 ③ |
| 空 | 未定 | 继续 **a** |

**a. 主目录与本任务分支的关系**

```bash
CUR=$(git -C "$REPO_ROOT" branch --show-current)
BRANCH=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --path git.worktree.branch)
```

`BRANCH` 为空 ⇒ 按 H12 阻断（4.2 未完成）：回 4.2 补做，**不得在本步建分支**。

| 档 | `CUR == $BRANCH`（4.2 已切过去，或采用了当前分支） | `CUR ≠ $BRANCH`（4.2 时主目录被在途任务占用，只建了分支、没切换） |
| ---- | ---- | ---- |
| `tweak` | 工作目录模式，**不问** → **c** 的工作目录模式写入 | **按 H12 阻断**：`tweak` 必须用工作目录模式，而主目录不在本任务分支上（当前 `<CUR>`）。请用户**自行** `git switch "$BRANCH"` 后重试；本技能不代切 |
| `normal` / `strict` | 按 `./policies/decision-point.md` **问一次**：**A** 用 worktree（推荐）/ **B** 留在工作目录。A → **b-1** → **b-2**；B → **c** 的工作目录模式写入 | **固定 worktree，不问**，直接 **b-2** —— 本步不切主目录（4.2 已判定被占用，这里不重新判定） |

**b-1. 主目录切回基线分支 `$BASE`**（走 worktree 且 `CUR == $BRANCH` 时：同一分支不能在两处检出）

先取基线分支（**与 4.2 a-0 同一规则，按任务冻结的分支模型**）：

```bash
MODE=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --path git.branch_mode)
WS=$(node "$PLUGIN_ROOT/scripts/git-workspace-status.mjs" "$REPO_ROOT")
```

- `MODE` 缺省（存量任务）⇒ 回落 live 探测：`WS.gitflow_initialized=true` ⇒ `flow`，否则 `bare`
- `MODE=flow`：`WS.gitflow_initialized=false` ⇒ **按 H12 阻断**（git-flow 环境已失效，同 4.2 a-0）；`BASE` = `WS` 的 `base_branch` 字段
- `MODE=bare`：`BASE` = state 的 `git.main_branch` 字段；为空 ⇒ 回落 `WS` 的 `base_branch` 字段，仍空 ⇒ 按 H12 阻断（先建主干）

1. 分支与 `$BASE` 指向同一提交（`git -C "$REPO_ROOT" rev-parse "$BRANCH"` 与 `git -C "$REPO_ROOT" rev-parse "$BASE"` 的输出相等）⇒
   直接 `git -C "$REPO_ROOT" switch "$BASE"`：未提交改动原样带回 `$BASE`（它们本来就在那，4.2 只是被 `switch -c` 原样带了过来），
   **不需要清场提交**。→ **b-2**
2. 否则（采用了带自己提交的分支，或分支上已有新提交）：`git -C "$REPO_ROOT" status --porcelain -- . ':!.polaris'` 为空 ⇒
   `git -C "$REPO_ROOT" switch "$BASE"` → **b-2**
3. 不为空 ⇒ 展示 `git status --short` 摘要，按 `./policies/decision-point.md` 三选一：
   - **A** 代为提交（推荐）：起草提交信息（含 `task_id` 与改动的一句话概要）并展示，用户同意后执行
     `git -C "$REPO_ROOT" add -A -- . ':!.polaris'` + `git -C "$REPO_ROOT" commit -m "<起草的提交信息>"`；**不 push**。
     `.polaris/` 不进这次提交 —— 它是运行态（游标 / 锁 / 任务档案），提交后主目录切回 `$BASE` 会把它从工作区带走
   - **B** 我自己提交：暂停；用户提交后重新检查，干净才继续
   - **C** 不用 worktree：改走工作目录模式（分支不动，直接进 **c** 的工作目录模式写入）
4. `git -C "$REPO_ROOT" switch "$BASE"` → **b-2**

**b-2. 建 worktree**（仅 worktree 模式）

🔴 **唯一创建通道**：worktree 只能由 `worktree-create.mjs` 创建。
**禁止**自行执行 `git worktree add`（不管路径写在哪），**禁止**自己拼 worktree 路径
（如项目外的任何目录，或任何「看起来更顺手」的位置）——
容器位置由脚本单点决定：**项目内 `.worktree/<task_id>/`**（部分 AI 平台禁止访问项目目录以外的路径，
容器不放正项目内，创建 worktree 会直接因授权失败）。脚本会同时把 `.worktree/` 登记进 `.git/info/exclude`，
它不会出现在 `git status` 里；**不要**为此改 `.gitignore` 或提交。
后续一律以脚本返回的 `target_path` 为准：不猜、不改写、不「顺手挪位置」。
脚本报出的 `target_path` 不在项目内 `.worktree/` 下 ⇒ 视为异常，按 H12 阻断并把原始输出交用户，
**不得**自行改路径重试。

```bash
WT_RESULT=$(node "$PLUGIN_ROOT/scripts/worktree-create.mjs" "$task_id" "$REPO_ROOT" --branch "$BRANCH")
WT_EXIT=$?
```

🔴 **显式传 `--branch "$BRANCH"`**（值 = state 记录的 `git.worktree.branch`，即 4.2 落盘的分支名字面量），
**不省略**让它按当前 git-flow 配置现算缺省名——任务启用 git-flow 前后前缀可能变化（如 `feature/` → `feat/`），
缺省名会与已建分支对不上（报「分支不存在」）；显式传入保证存量任务总能对上自己的分支。

exit 0 → `WT_RESULT` 含 JSON（`target_path` / `target_branch` / `snapshot_path`）；非 0 → 按 H12 阻断。
成功后 `git.worktree` 块（`created_by_polaris_flow` / `path` / `branch` / `origin_repo` / `created_at` / `status`）**已由 `worktree-create.mjs` 写进 worktree 内的 `state.yaml`** —— 本技能**不重复声明**。随后同步主仓游标（脚本内含锁 / 写后校验，见 H12）：

```bash
node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" update-active --kind coding --skill specify --where-task-id "$task_id" --set worktree-path="$target_path"
```

**c. 状态写入**（走脚本，**禁止**直接编辑 `state.yaml`）

worktree 模式 —— 🔴 **必须用 `--repo-root "$target_path"`（worktree 内），不得用 `"$REPO_ROOT"`**：
`worktree-create.mjs` 已把主仓的任务目录改名为快照，主仓里已经没有本任务的 `state.yaml`；
对主仓写入会**静默新建一个空壳目录**（exit 0，看似成功），而 worktree 内真正的 `state.yaml`
拿不到 `git.isolation` / `worktree_decision`，后续阶段据此判断工作位置就会出错。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$target_path" --task-id "$task_id" --kind coding \
  --set git.isolation=worktree \
  --set runtime.plan.worktree_decision=created
```

写后校验：主仓 `.polaris/tasks/` 里**不得**重新出现 `<task_id>/`（只应有 `<task_id>.snapshot/`）；
出现即为写错了位置，按 H12 阻断。

工作目录模式（`git.worktree.branch` 已在 4.2 写入，这里不重复）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set git.isolation=branch \
  --set git.worktree.created_by_polaris_flow=false \
  --set git.worktree.status=main \
  --set runtime.plan.worktree_decision=declined \
  --set work_dir="$REPO_ROOT"
```

输出 `[polaris-flow 开发]澄清需求 - 工作位置：<功能分支名>（worktree：<target_path> | 工作目录：$REPO_ROOT）`。

##### 5.5.3 推进阶段

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase specify
```

🔴 **不传 `--next-phase`** —— 缺省由代码按**当前的** `workflow.mode` 从阶段表派生
（`phasesForMode` 为唯一真相）：`tweak → tasks`（跳过 `plan` / `design`）、`normal` / `strict → plan`。
⇒ **升档一律落 `plan`**，**不需要第二张转移表**。
⚠️ 因此 **5.5.1 必须先于 5.5.3**：先改 `mode`，再按新 `mode` 派生下一阶段；**5.5.2 必须先于 5.5.3**：工作位置未定（5.5.2 被阻断）时不推进阶段。

非 0 退出 → 按 H12 阻断，不得进入 5.6。

#### 5.6 完成状态行

输出：`[polaris-flow 开发]澄清需求 - 澄清阶段完成：.polaris/tasks/<task_id>/intention.md 已锁定；state 已更新；分级初判 = complexity=<...> / risk=<...> → current_tier=<...>（幅度=<...>/深度=<...>/风险=<...>）；出口判档 = <当前档> → <目标档>（未变 | 已升档 <当前档>→<目标档> | 已降档 <当前档>→<目标档>）；分支 = <功能分支名>（worktree：<target_path> | 工作目录）。`

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。
状态行与「恢复」行取下方值：

```text
[polaris-flow 开发]澄清需求 - 阶段完成，状态已落盘。
恢复：先读 .polaris/tasks/<task_id>/intention.md（首行即 task_id），再从下一步技能的 Step 0 开始。
```

---

## 上下文压缩恢复

重载：`draft_name`（`.polaris/tasks/` 下的 `draft-*`）、`intention.md` 是否已落盘及其**首行的 `task_id`**、
`state.yaml`（`workflow.phase` + `requirement` 节点的分级三字段 `complexity_level` / `risk_level` / `current_tier` + `git.worktree.branch` / `git.worktree.status`）、
该任务在游标里的 `task_id` / `worktree_path`、本技能停在哪个 Step、
以及 `policies/response-posture.md`（回复姿态随上下文丢失，必须重读，否则后续回复失去约束）。

- **名称的恢复**：`task_id` 从 `intention.md` 首行读（4.2 已写入真值）；首行缺失或文件未落盘 → 回 **4.1** 重新确认名称
  （draft `state.yaml` 的 `git.worktree.branch` 若是 `<feature 前缀><kebab>` 形态，其后缀即上次确认的名字，可在 4.1 作为推荐名回显）
- 停在 **4.2（分支准备）** → 按该步「幂等」表续做：`git.worktree.branch` 已记录 = 不重复询问；记录在案但分支不存在 = 上次停在「写状态之后、建分支之前」，只补建分支
- 停在 **Step 3.x（`normal` / `strict` 档）** → 从 **3.0 自检**续做（原话 + 回答未覆盖 ≥3 类时继续只问缺口，不得跳过；摘要确认未通过不得进入 3.1）
- 停在 **轻量调研中途（`tweak` 档）** → 先读 `workflow.mode` 确认确为 `tweak`；L2 六项摘要已在则从确认续，否则重做 L1 现状勘察（`./policies/lite-clarify.md`）
- 停在 **4.2 之后、5.4 之前** → 从 **5.1** 续（产物已在 draft 目录，不必重写）
- 停在 **5.4（finalize）** → 按 5.4 的恢复路径重跑；`mv` 失败按该步的退出码表处理
- 停在 **5.4.1（分级初判）** → 三个字段已有值则直接用，**勿重判**；只缺部分字段则补齐缺失项（`requirement.current_tier` 须与两轴取高一致）
- 停在 **5.5（阶段未推进）** → 补执行 5.5：先核对**出口判档**结论是否已落盘（`workflow.mode` 是否已是目标档；`set` 幂等，未落则补写）；再核对**工作位置**——`state.yaml` 的 `git.worktree.status` 有值（`active` / `main`）= 已完成，跳过；没有值时分支早已在 4.2 就绪，**不重建分支**：worktree 已建成（游标 `worktree_path` 指向的目录存在、其 `state.yaml` 里 `git.worktree.status=active`）= 停在「建 worktree 之后、写状态之前」，**不要重跑 `worktree-create`**（会撞「路径已存在」），只补 **c** 的 worktree 模式写入；否则从 5.5.2 的 **a** 重做。最后跑 `complete-phase`。**勿重跑 finalize**（目录已改名，重跑会撞 `FINAL_EXIT=1`）
- 恢复依据是**落盘产物**（首行 `task_id` + draft 目录），不依赖会话记忆
