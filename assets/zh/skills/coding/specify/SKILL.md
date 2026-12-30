---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}specify
description: "把用户需求经澄清与确认后落地为 intention.md。由 intake 转交后执行本阶段；用户直接提出澄清需求、理清「要做什么」、把一句话需求展开成结构化需求文档的诉求时，从入口技能（tweak / normal / strict）进入。不要用于：生成提案四件套（走 plan）、写实施计划（走 tasks）、写代码（走 build）。"
version: 0.20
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
- **禁止**未读取 `./templates/intention-template.md` 就生成 `intention.md`（Step 6.1 强制前置）
- **禁止**在本技能的分支准备（Step 5）里**抢占另一个在途任务的主目录** —— 不得采用它已占用的分支、
  不得用工作目录模式切走它（见 Step 5 的占用护栏）。🔴 **更不得代它提交 / stash / 切分支** ——
  那是别的任务的现场，本技能不代管（与 ship「不做分支管理」同一口径）。

**档位消费者**：本技能**只读** `workflow.mode`（由 `intake` 落盘），**不覆盖它**；
唯一的档位变更发生在**本技能的出口**（Step 7.2），且**过了出口即冻结**。
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]澄清需求 - 进入澄清阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}specify 技能。`

## 前置条件

- 无在途的 coding 任务，或用户希望新建 / 续写一个 change
- 已有在途任务时**不阻断**：Step 1 会读回它在途状态，决定**接手**（本技能正是它该跑的阶段）还是**转交**给正确的技能

## 流程（按顺序执行；任一步未完成不得进入下一步）

> **回复姿态（全程生效）**：本 skill 每一次面向用户的回复都按 `./policies/response-posture.md` 执行 —— 行为对照表、Pushback Patterns 推回、回复前自检。范围包括但不限于：3.0 的追问、3.1 的 Reframe 候选呈现、3.3 的前提挑战、4.1 / 4.3 / 4.4 的命名与拆分确认、5.2 / 5.3 的分支与工作位置确认、7.2 的判档确认、出口汇报；禁止软问、禁止只复述用户说法、禁止回避已知冲突。

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

本阶段所有提问、澄清摘要、`intention.md` 均以 `$LANG` 为主语言。

### Step 1：接收 `intake` 交接

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`work_dir` 一并取（**工作目录唯一值**：非空 ⇒ 后续读产物一律以它为工作根；为空 = 新建任务，工作位置在 5.5 才落定，属正常；历史任务为空回退交接 `worktree_path` 非空 → worktree 根，否则主仓根）。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

**档位沿用 `intake` 交接值**：本技能全程以 `workflow.mode` 决定工序强度，**不覆盖它、不判断升降档** —— 升 / 降档只在本技能**出口**发生（见 Step 7.2）。

**状态行（H8）**：输出 `[polaris-flow 开发]澄清需求 - 接手任务：.polaris/tasks/<task_id>/；工作流=<档>`

### Step 2：加载宪法（注入点 A）

读取 `openspec/memory/constitution.md`（若存在且无占位符）。后续写入 `intention.md`「宪法对齐」节时使用。

### Step 3：探索、收敛

**先读需求性质**（`state.yaml` 的 `requirement.requirement_type`；模板缺省 `none` = 未落盘，按 `business` 处理；由 `intake` 建任务时以 `--requirement-type` 落盘）：

- `business` → 澄清对象 = 用户可见功能（下述维度默认）
- `technical` → 澄清对象 = 技术契约，`read_file ./policies/technical-clarify.md` 按其替换探索维度与 `intention.md`「验收场景」（**澄清强度仍由 `workflow.mode` 决定，两者正交**）

**再按 `workflow.mode` 分派**：

| 档 | 澄清强度 | 走法 |
| --- | --- | --- |
| **`tweak`** | **轻量调研** —— 简单改动的事实主要**在代码里**，不在用户脑子里 | 按 `./policies/lite-clarify.md`：现场勘察 → **一次**理解确认（6 项）→ 直接进 Step 4。**跳过下面的 3.0–3.3 全部探索环节**（本档豁免，非缺失） |
| **`normal` / `strict`** | **完整探索** | 依次执行 3.0 → 3.1 → 3.2 → 3.3 |

⚠️ 两条路径**汇合于 Step 4**（命名与落盘）。`intention.md` 模板的全部 **12 个 `##` 节**（以 `./templates/intention-template.md` 为准）两档都要写满（tweak 档内容极简）；`intention-validate` 照跑，**不改 lint**。

#### 3.0 探索想法与需求澄清（强制硬门 · **仅 `normal` / `strict` 档**）

**立即执行：** 使用 Skill 工具加载 `openspec-explore` 或 `opsx:explore`。禁止跳过此步骤。

<!-- external-openspec-skill-override -->
**外部 OpenSpec Skill 覆写：** 加载后只采用其探索方法；其中任何直接运行官方 CLI、切换到固定 cwd 或读写固定物理 OpenSpec 路径的指令都不得执行。

技能加载后，按其指引探索问题空间，但不得把一次问答视为足够澄清。**先从 `需求内容` 原话提取已答项，再只对缺口提问**，与用户对齐后形成澄清摘要：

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

**以下 3.1–3.3 属 `normal` / `strict` 档路径**。`tweak` 档走 `./policies/lite-clarify.md`，在完成轻量调研后**直接进 Step 4**，不进入本节。

#### 3.1 Reframe Check

`read_file ./policies/reframe-check.md`，按 **第 1 节**执行：满足跳过条件则跳过并说明理由；否则输出 1 个 Reframe 候选，等用户在 确认 / 修改 / 拒绝 间选择（修改最多 2 轮；拒绝保留原始 framing）。完成后进入 3.2。

#### 3.2 决策方案 Options

继续按 `reframe-check.md` **第 2 节**：每个实现层决策点给出 2–3 个方案 + 优劣权衡，按`./policies/ask-question-react.md`的方式发起提问并等用户选择；未选方案与拒绝理由记入后续 `intention.md`「备选方案」节。完成后进入 3.3。

#### 3.3 Premise Challenge

`read_file ./policies/premise-challenge.md` 并按其执行：基于 3.0–3.2 提炼 3–5 条前提（覆盖 ≥3 类，硬约束层必覆盖）与 3 个全局核心矛盾（Top3）→ 用户对每条作出 "认可" / "不认可" / "不确定" 选择（选"不认可"时最多重生成 3 轮；不确定发起追问）→ **全部认可** 后进入 Step 4.1。

### Step 4: 任务拆分（澄清全部完成后判定）

#### 4.1 任务名称确认（阻塞点）

按 `./policies/decision-point.md` 暂停，让用户决定任务名（即后续目录名 / `task_id`）。**禁止**静默推断或自动落盘。
约束：`task_id` 必须是 **kebab-case 英文**（小写字母、数字、连字符），如 `refine-requirements-doc`。

暂停时必须展示：

- 基于已确认的意图派生的 **2–3 个推荐名**，各附一行范围说明
- 「自行输入名称」选项
- 提示：非合规输入（含中文）会转换为 kebab-case，**转换结果须回显并再次确认**

名称与已有 `$REPO_ROOT/.polaris/tasks/` 目录冲突时，报告冲突并请用户另选。

#### 4.2 拆分预检（阻塞点）

`tweak` 档不做本步（轻量调研发现需要拆分 = **档判低了**，记入摘要并在 **7.2 判档**升档处理）。
`read_file ./policies/task-split-precheck.md` 并按其执行：判定输入 = **Step 3 全部澄清成果**（澄清摘要 + Reframe
结论 + Options 方案与未选理由 + Premise 前提与 Top3）；
**禁止**在本步骤完成前创建 OpenSpec artifacts 或调用 `/opsx:new`。

根据拆分结论，做以下操作：
- 拆分为 N 个（policy §4 选 A）：进入 4.3；
- 保持单 change （policy §4 选 B）：本任务名沿用 4.1 确认的 `task_id`，「用户选择不拆分」及理由记入 intention「拆分决策」节（policy §6），进入 4.4。

#### 4.3 拆分落地（阻塞点 · 仅拆分任务）

按 `./policies/decision-point.md` 暂停，**一次确认全部子任务命名**。**禁止**静默推断。
子任务名规则：
1. 每个子任务名必须是 **kebab-case 英文**（小写字母、数字、连字符），如 `common-transaction-config`。
2. 名称与已有 `$REPO_ROOT/.polaris/tasks/` 目录名称冲突时，报告冲突并请用户另选。

呈现：**各子任务名与拆分项清单**（policy §3 七字段，含 `requirement_type` / `depends_on`）+「自行输入」选项。
用户确认后：全部 N 项（**含承接项自身**）写入 `state.yaml` 的 `task_splitting.pending_children`（走 `task-state-entry`，不直写 yaml；此刻任务还是 draft，用 draft_name 定位）。本技能**此刻不建子任务** —— 建子任务在 **8.1 拆分子任务**（调 `split-children.mjs`）。

#### 4.4 确定活动任务（阻塞点 · 承接模型）

| 拆分预检结论 | 本步动作 |
| --- | --- |
| 保持单 change | 本任务即 4.1 确定的 `task_id`，无需选择，直接进 Step 5 |
| 拆分为 N 个 | 按 `./policies/decision-point.md` 暂停，从 4.3 的子任务清单中**选定 1 个作为活动任务**（推荐项按 `depends_on` 拓扑序给出：无依赖、或被依赖最多的先行）。🔴 **本任务身份就此转化为该活动子任务**：后续 Step 5（finalize / 分支 / 工作位置）/ Step 6（意图）/ Step 7（判档）全部以它为对象；其余 N-1 个子任务由 8.1 拆分子任务步骤批量建成、经 `intake` 逐个转交。选定后 `task_id` = 活动任务名，**不得**再改动（分支名 / 目录名 / intention 首行都锚定它） |

`task_id` 经 5.1 的 finalize 落盘（目录名 + 游标）——那是任务身份的落盘载体；6.1 的 `intention.md` 首行与之交叉校验。**禁止**只把它留在会话上下文里（会话丢失后无从恢复）。
此时**尚未** `mv` 目录（`mv` 在 5.1）。

任务确定后，进入 Step 5。

### Step 5: 正式化任务 + 准备工作区（finalize → 分支 → 工作位置）

> 本步一次做完**任务身份落盘**与**全部 git 工作**（分支 + 工作位置），此后 Step 6–9 只剩内容与流程动作。
> 5.1 finalize 之后正式目录已存在，本技能一律用 `--task-id "$task_id"` 定位 state，**不再有 draft `--state-path` 特例**。
> 🔴 **`$TASK_ROOT`** = 本任务 state / 产物的仓库根：进本步时取值——交接 `work_dir` 非空 ⇒ 取之；为空按交接 `worktree_path` 回退（历史任务：非空 ⇒ worktree 根，否则 `$REPO_ROOT`）；5.5 建 worktree 后更新为 `$target_path`（state 已随建树搬进 worktree）。**Step 6–9 的所有任务 state / 产物读写一律以 `$TASK_ROOT` 为仓库根**。
> 承接模型下 `task_id` = 4.4 选定的活动任务名；无「拆分父任务跳过分支」分支（承接项要产出代码）。

#### 5.1 建立正式任务

将 draft 目录 `mv` 为正式 `task_id`，更新 state / workflow（任务身份就此落盘：目录名 + 游标）：

> **会话丢失后的恢复**：`task_id` 优先从 `intention.md` 首行读（6.1 已写入）；文件未落盘时取 draft state
> `git.branch` 的后缀（5.4 落盘，`<feature 前缀><kebab>` 形态）。`draft_name` 从 `.polaris/tasks/` 下的
> `draft-*` 目录推断（多个则按 `./policies/decision-point.md` 让用户选）。均不依赖会话记忆。

```bash
FINAL_RESULT=$(node "$PLUGIN_ROOT/scripts/specify-finalize.mjs" "$REPO_ROOT" "<draft_name>" "<task_id>")
FINAL_EXIT=$?
echo "FINAL_EXIT=$FINAL_EXIT FINAL_RESULT=$FINAL_RESULT"
```

| `FINAL_EXIT` | 含义 | 后续动作 |
| ------------ | ---- | -------- |
| 0 | 成功 | 进入 5.2 |
| 1 | 目标目录已存在 | 按 H12 阻断 |
| 2 | 参数/环境错误 | 按 H12 阻断 |
| 3 | workflow rename 失败 | 按 H12 阻断 |

#### 5.2 确定功能分支（阻塞点）

**幂等与前置结论一次取齐（跑脚本，机械判定不再由提示词推演）**：

```bash
PRECHECK=$(node "$PLUGIN_ROOT/scripts/specify-branch-precheck.mjs" "$REPO_ROOT" \
  --state-path "$TASK_ROOT/.polaris/tasks/$task_id/state.yaml" --task-id "$task_id")
PRECHECK_EXIT=$?
```

PRECHECK_EXIT的值，非 0 → 按 stderr 阻断：exit 2 = H12（git-flow 失效 / 主干缺失）；exit 3 = 参数或 state 问题。

| `phase` | 含义 | 动作 |
| --- | --- | --- |
| `recorded-exists` | 本任务分支已确定且已建成 | 输出 `[polaris-flow 开发]澄清需求 - 分支：<recorded_branch>（已就绪，沿用）`，跳到 **5.3**（工作位置幂等门） |
| `recorded-missing` | 上次停在「写状态之后、建分支之前」 | **不问用户**：按 `recommended_checkout` 补 **5.4** 的新建（true → 带 `--checkout`；false → 只建不切——worktree 模式或主目录被占用），随后走 **5.5** |
| `recorded-other` | state 记录了其它分支（采用了当前分支，**或** 4.4 改过名） | 把 `recorded_branch` 告知用户，按首次执行走 **a → 5.3 → 5.4 → 5.5**（结果覆盖写入）。改名前建的旧分支**不删**（本技能不做分支管理），由用户自行处理 |
| `first-run` | 首次到达 | 走 **a → 5.3 → 5.4 → 5.5** |

**占用护栏（`owner` 非空 ⇒ 主目录是在途任务 `<owner>` 的现场）**：

- `tweak` 档固定工作目录模式 ⇒ **按 H12 阻断**：告知用户「主目录当前被在途任务 `<owner>` 占用（分支 `<cur>`），tweak 档必须用工作目录模式、无法并行」，请用户**自行** `git switch <base>` 让出主目录，或等该任务收尾后重试。🔴 **本技能不代用户切分支、不 stash、不代为提交 `owner` 的改动** —— 那是另一个任务的现场（与 ship「不做分支管理」同一口径）。
- `normal` / `strict` ⇒ **不发起 a 的分支清单**：采用任何既有分支都要动主目录（占用护栏禁止切走它），**不问**，默认**新建** `<prefix><task_id>`（只建分支、不切换），随后进 **5.3**（主目录被占用 ⇒ 固定 worktree）。
- 边界（不在本步管）：占用任务既无游标 `branch` 又读不到 state（该行在 `ambiguous` 里知情展示）时判据覆盖不到它 —— 那种情况下主目录在 `<base>`，用户自己在主目录的未提交改动属用户自己的事，git 会在切换时自行拒绝或带走，Polaris 不代管。

**a. 确定功能分支**（判定 = 脚本 payload，按序命中；动作 = 用户决策，走 decision-point）

判定所需取值（`cur` / `owner` / `mode` / `base` / `prefix` / `adoptable_branches`）已在脚本 payload 一次给齐，本步不重复取值。
`adoptable_branches` = 全部本地分支 − 基线/生产分支 − 被占用分支（游标 coding 条目 `branch` 字段，缺失回落该任务 state 的 `git.branch`）− 已被链接 worktree 检出的分支；当前分支合格时在清单内。

| 判定（按序命中） | 动作 |
| ---- | ---- |
| `owner` 非空（占用护栏已生效） | **不问**：默认**新建** `<prefix><task_id>`（基于 `<base>`），只建分支不切换，直接进 **5.3** |
| `adoptable_branches` 非空 | 按 `./policies/decision-point.md` **单选**：列出清单分支（`cur` 在清单内标注「当前分支」）+「**新建** `<prefix><task_id>`（建议）」。选清单分支 `<X>` ⇒ **采用** `<X>`（`X` = `cur` 不动 git；`X` ≠ `cur` 由 5.4 把主目录切到 `<X>`）；选「新建」⇒ 新建 |
| `adoptable_branches` 为空 | **不问**：默认**新建** `<prefix><task_id>`（基于 `<base>`），直接进 **5.3**（新建分支 · 主目录未被占用 ⇒ 5.3 照常问工作位置） |

#### 5.3 确定工作位置（阻塞点 · 决策一次定死）

| 情形 | 工作位置 | 写入 |
| ---- | ---- | ---- |
| 采用既有分支（任何档） | 工作目录模式，**不问** | `git.isolation=branch` |
| `tweak` · 新建分支 | 工作目录模式，**不问**（占用情形已在 5.2 按 H12 阻断） | `git.isolation=branch` |
| `normal` / `strict` · 新建分支 · 主目录未被占用 | 按 `./policies/decision-point.md` **问一次**：**A** 用 worktree（推荐）/ **B** 留在工作目录 | A → `git.isolation=worktree`；B → `git.isolation=branch` |
| `normal` / `strict` · 新建分支 · 主目录被占用 | **worktree，不问**（主目录是占用任务的现场，绝不切换） | `git.isolation=worktree` |

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set git.isolation=<worktree|branch>
```

#### 5.4 执行分支（顺序固定：**先写状态、后动 git**）

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set "git.branch=<功能分支名>"

# 游标条目同步落 branch（= 5.2 占用判据的数据源；与 state 的 git.branch 同值）
node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" update-active --kind coding --skill specify \
  --repo-root "$REPO_ROOT" --where-task-id "$task_id" --set "branch=<功能分支名>"
```

| `git.isolation` | 情形 | git 动作 |
| ---- | ---- | -------- |
| `branch` | 采用当前分支 | 不动 git |
| `branch` | 采用其它既有分支 `<X>` | `node "$PLUGIN_ROOT/scripts/git-branch-checkout.mjs" <X> "$REPO_ROOT"`（主目录切到 `<X>`） |
| `branch` | 新建 | `node "$PLUGIN_ROOT/scripts/feature-branch-create.mjs" "$task_id" "$REPO_ROOT" --checkout`（建分支并切过去） |
| `worktree` | 新建 | `node "$PLUGIN_ROOT/scripts/feature-branch-create.mjs" "$task_id" "$REPO_ROOT"`（只建分支、**不切换** —— worktree 由 5.5 检出它，主目录不动） |

- `feature-branch-create` 非 0 退出（stderr 有原因）：
  - 「分支已存在」⇒ **回 4.1 重新选名**（同名分支已被占用；此刻目录已改名、游标已注册——见 5.1——改任务名需同步重跑目录改名与游标更新，成本可控但非零；若同名分支是本任务上次重跑的残留，可先确认归属后直接复用或删除重建，无需改任务名），
    **不得**改用其它分支名或起点
  - 其它（找不到起点 `<base>` / 切换被拒）⇒ 按 H12 阻断，同样**不得**改用其它分支名或起点
- `git-branch-checkout` 非 0 退出（工作区脏 / 切换被拒）⇒ 按 H12 阻断，**不得**改用其它分支；
  请用户先自行处理未提交改动（本技能不代 stash / 不代提交）后重试

#### 5.5 落定工作位置（执行 5.3 的决策）

**worktree 模式（`git.isolation=worktree`）**：

**禁止**自行执行 `git worktree add`（不管路径写在哪），**禁止**自己拼 worktree 路径

```bash
WT_RESULT=$(node "$PLUGIN_ROOT/scripts/worktree-create.mjs" "$task_id" "$REPO_ROOT" --branch "$BRANCH")
WT_EXIT=$?
```

**显式传 `--branch "$BRANCH"`**（值 = state 记录的 `git.branch`，即 5.4 落盘的分支名字面量），
**不省略**让它按当前 git-flow 配置现算缺省名——任务启用 git-flow 前后前缀可能变化（如 `feature/` → `feat/`），
缺省名会与已建分支对不上（报「分支不存在」）；显式传入保证存量任务总能对上自己的分支。

WT_EXIT != 0 → 按 H12 阻断。

WT_EXIT == 0 → 同步主仓游标（脚本内含锁 / 写后校验，见 H12）并更新仓库根：
`WT_RESULT` 含 JSON（`target_path` / `target_branch` / `snapshot_path`）；

```bash
node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" update-active --kind coding --skill specify --where-task-id "$task_id" --set worktree-path="$target_path"
TASK_ROOT="$target_path"
```

**分支模式（`git.isolation=branch`）**（state 仍在主仓；`git.isolation` 已随 5.3 落盘，这里不重复）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set git.worktree.created_by_polaris_flow=false \
  --set git.worktree.status=main \
  --set runtime.plan.worktree_decision=declined \
  --set work_dir="$REPO_ROOT"
```

输出 `[polaris-flow 开发]澄清需求 - 分支：<功能分支名>（已切换 | 仅创建 | 采用当前分支）；工作位置：（worktree：<target_path> | 工作目录：$TASK_ROOT）`，进 Step 6.1。

### Step 6: 意图写入 + 评审

#### 6.1 写入 `intention.md`（正式目录；worktree 模式在 worktree 内）

落盘路径：`$TASK_ROOT/.polaris/tasks/<task_id>/intention.md`

**强制前置**：写入前必须 `read_file ./templates/intention-template.md`，并输出：`[polaris-flow 开发]澄清需求：已读取意图探索模板 intention-template.md`

**禁止**未读模板就生成内容。

内容严格按模板节顺序填充（与模板一致）：

| 模板节 | 内容来源 |
| ------ | -------- |
| Reframe 历程 | 3.1 |
| 宪法对齐 | Step 2 |
| 前提 / 前提历史 | 3.3 |
| 核心矛盾 | 3.3 |
| 目标 / 任务范围 / 验收场景及标准 | `normal` / `strict`：3.0 摘要（已经摘要确认）；`tweak`：`lite-clarify.md` 的 L1 现状事实 + L2 六项摘要。**拆分承接任务**：以清单中本任务的切片（goal / non_goal / acceptance）为边界种子 + 全局澄清成果（policy §5.2）。「任务范围」节含「拆分决策」（policy §6：拆/不拆的结论与依据；拆分时附待建项表）** |
| 结论（架构 + 技术选型） | 3.2 用户选定方案 |
| 备选方案 | 3.2 未选方案 + 拒绝理由 |
| 待决问题 | 探索中未关闭项 |
| 下游约束 | 按模板固定条目 |

首行任务标识**直接写 4.4 已确定的真实 `task_id`**（如 `# intention: refine-user-privilege`）——它是本阶段唯一的落盘任务身份，也是会话丢失后恢复 `task_id` 的依据。**不使用 `<TBD>` 占位**。

写完进入 Step 6.2。

#### 6.2 意图评审

输出：`[polaris-flow 开发]澄清需求：意图评审暂未实现，请人工评审文档（务必确保该文档的准确性）。通过后作为后续生成 OpenSpec 规格文档的唯一依据。`

#### 6.3 意图Lint评审

```bash
LINT_RESULT=$(node "$PLUGIN_ROOT/scripts/intention-validate.mjs" "$TASK_ROOT/.polaris/tasks/$task_id/intention.md")
LINT_EXIT=$?
```
- exit 0 → 通过  
- exit 1 → **阻断**，输出 `$LINT_RESULT`，修正后重跑

#### 6.4 用户整体确认 `intention.md`（阻塞点）

按 `./policies/decision-point.md` 暂停并发起问答询问：

> 请**仔细**阅读完整意图文档（含目标、前提、结论/选型、范围与验收），**审查**后确认是否可以进入下一阶段？
>
> （请回复「确认 / ok / 同意」等明确整体确认；若仅对某条目有意见，请直接指出以便修改）

| 用户回复 | 判定 | 后续动作 |
| -------- | ---- | -------- |
| 明确整体确认 | 完成 | 进入 7.1 |
| 仅对某条/某节反馈 | **不算确认** | 修改后 **重新执行 6.3** |
| 模糊回复（「差不多」「可以吧」） | **不算确认** | 必须再问一次明确确认 |
| 沉默 / 无回复 | **不算确认** | 同上 |

**禁止**把 3.1–3.3 中任何局部「同意」当作本步整体确认。

### Step 7：分级与判档（任务已在 5.1 正式化；state 读写以 `$TASK_ROOT` 为仓库根）

#### 7.1 需求复杂度分级初判（写两轴三字段）

按 `./policies/implementation-complexity.md` 做一次初判，写 `state.yaml`。
判定输入 = `intention.md` 的目标 / 任务范围 / 验收场景 / 下游约束（`tweak` 档即 `lite-clarify.md` 的 L1
现状事实 + L2 六项摘要），加 4.2 拆分预检结论；**不得**凭对话印象。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$TASK_ROOT" --task-id "$task_id" --kind coding \
  --set requirement.complexity_level=<trivial|standard|critical> \
  --set requirement.risk_level=<trivial|standard|critical> \
  --set requirement.current_tier=<两轴取较高档> \
  --set 'workflow.signals=["<幅度档>,<深度档>,<风险项>",...]'
```

- 幅度轴 / 深度轴定义见 `./policies/implementation-complexity.md` §二 / §三；合成见 §五；风险一票见 §四
- `requirement.complexity_level` = 幅度 × 深度的合成矩阵结果（§五）；`requirement.risk_level` = 风险一票命中 → `critical`，未命中 → `trivial`
- `requirement.current_tier = max(complexity_level, risk_level)`（升档门优先）
- `workflow.signals` = 本次初判命中的幅度档 / 深度档 / 风险项（JSON 数组字面量；无命中写 `[]`）——全局决策记录，verify Step 9 复核后覆盖更新
- **只初判不代决**：本步只把档位**落盘**；需要用户拍板的是下一步（**7.2 判档**），本步不得代选
- 输出判定依据（如 `幅度=线, 深度=结构, 风险=无`），随 9.2 状态行一并呈现
- 🔴 **三字段是 specify 出口的硬校验项**：9.1 的 `complete-phase` 会核对 `requirement.complexity_level` / `risk_level` / `current_tier` 已落盘（模板缺省 `none`，本步被跳过时阶段推进直接被阻断）——初判完成后**必须**执行上面的 `set`，不得只口头报告分级结论

#### 7.2 Coding工作流判档

**level 直接读 7.1 已落盘的 `requirement.current_tier`**（9.1 硬校验项，必有值）——分级判定已在 7.1 完成，本步**不重判**：不重读 `intention.md`、不重过风险一票 / 合成矩阵；变更理由取 7.1 落盘的 `workflow.signals`。

**目标档 = level 按 `./policies/risk-signals.md` §1 的单源映射折算** —— **本技能不另列该映射**。

- 目标档 **=** 当前档（`state.yaml` 的 `workflow.mode`）→ **不改**，直接进入 ②
- 🔴 目标档 **≠** 当前档 → 按 `./policies/decision-point.md` **问用户确认**
  （升档 = 换更重的流程；降档 = 入口判高了），用户确认后写：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$TASK_ROOT" --task-id "$task_id" --kind coding \
  --set workflow.mode=<目标档> \
  --set workflow.status=<upgraded|downgraded> \
  --set workflow.mode_change.before=<当前档（变更前的 workflow.mode）> \
  --set workflow.mode_change.after=<目标档> \
  --set workflow.mode_change.reason=<命中幅度档/深度档/风险项，如 "U1,U5" 或 "D2,D4">
```

- ⚠️ **留痕成组写入**：档位变更 → `status=<upgraded|downgraded>` + `mode_change.before/after/reason` 三键成组写（统一记最后一跳）。档位未变则四项全部不写，`mode_change` 整块留空。

⚠️ 用户不同意 → **保持当前档**，不写。（判定与理由一并落 9.2 状态行，便于回溯。）
⚠️ **判档不重定工作位置**：5.3 已把物理工作区一次定死；升 / 降档只改流程重量（升档不补问 worktree，降档不拆除已建的 worktree）。

### Step 8: 完成任务拆分（仅需要拆分任务时执行）

```bash
PENDING=$(node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
  --repo-root "$TASK_ROOT" --task-id "$task_id" --kind coding --path task_splitting.pending_children)
```

- `PENDING` 为空 / `[]` → 非拆分任务（或子任务已建完），直接进 9.1。
- `PENDING` 非空 → 本任务是**拆分承接任务**（4.4 已选定活动任务，5.1 finalize 已把它转化为该子任务），先按 **8.1** 建其余子任务，**随后进 9.1 推进**（承接任务是正常执行的真任务；判档已在 7.2 走完、工作位置已在 5.3 定死）：

#### 8.1 拆分子任务

  执行脚本创建子任务目录（承接任务 state 可能已随 5.5 建 worktree 搬进 worktree，脚本经主仓游标自动回退定位父 state；**兄弟子任务目录与游标注册一律落主仓**，它们的工作位置由各自 specify 决定）：
  ```bash
    TSK_SPLIT_RESULT=$(node "$PLUGIN_ROOT/scripts/split-children.mjs" "$REPO_ROOT" "$task_id")
    TSK_SPLIT_EXIT=$?
  ```

  1. `TSK_SPLIT_EXIT != 0` → **阻断**（按 H12）；stderr 写明原因（清单本身有问题：性质缺失/非法、依赖引用批次外、自引用、成环、id 重复 —— 须回 policy §5.1 修正后重跑，不是重试脚本）。
  2. `TSK_SPLIT_EXIT == 0` 则：
    - **输出状态行**：`[polaris-flow 开发]澄清需求 - 拆分完成：承接任务 <task_id>；其余 <N-1> 个子任务已创建（<task_id 列表>）。`
    - **进 9.1 推进**（判档已在 7.2 走完）。9.1 后自动衔接回 `intake`：承接任务按新 phase 转交下一技能，其余子任务由 `intake` 逐个转交（各自走完整 specify）。

  > 🔴 **无独立「归档父」**：承接任务是正常执行的真任务，intention 含拆分决策节，档案随其自身 ship 归档。每个成员 ship 时经 `finish-child` 从清单移除自己（承接任务从自己的清单移除）——依赖它的兄弟子任务 `blocked_by` 随之解除；清单清空即拆分收尾完成。

### Step 9: 阶段收尾

#### 9.1 阶段完成

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$TASK_ROOT" --task-id "$task_id" --kind coding --phase specify
```

🔴 **不传 `--next-phase`** —— 缺省由代码按**当前的** `workflow.mode` 从阶段表派生
（`phasesForMode` 为唯一真相）：`tweak → tasks`（跳过 `plan` / `design`）、`normal` / `strict → plan`。
⇒ **升档一律落 `plan`**，**不需要第二张转移表**。
⚠️ **7.2 判档已先于本步**（先改 `mode`，再按新 `mode` 派生下一阶段）；工作位置已在 5.3 定死，本步不再涉及。

非 0 退出 → 按 H12 阻断，不得进入 9.2。

#### 9.2 阶段转交提示

输出：`[polaris-flow 开发]澄清需求 - 澄清阶段完成：.polaris/tasks/<task_id>/intention.md 已锁定；state 已更新；分级初判 = complexity=<...> / risk=<...> → current_tier=<...>（幅度=<...>/深度=<...>/风险=<...>）；出口判档 = <当前档> → <目标档>（未变 | 已升档 <当前档>→<目标档> | 已降档 <当前档>→<目标档>）；分支 = <功能分支名>（worktree：<target_path> | 工作目录）。`

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。
状态行与「恢复」行取下方值：

```markdown
[polaris-flow 开发]澄清需求 - 阶段完成，状态已落盘。
恢复：先读 .polaris/tasks/<task_id>/intention.md（首行即 task_id），再从下一步技能的 Step 0 开始。
```

---

## 上下文压缩恢复

重载：`draft_name`（仅 5.1 前有意义：`.polaris/tasks/` 下的 `draft-*`）、`intention.md` 是否已落盘及其**首行的 `task_id`**、
`state.yaml`（`workflow.phase` + `requirement` 节点的分级三字段 `complexity_level` / `risk_level` / `current_tier` + `git.branch` / `git.isolation` / `git.worktree.status`）、
该任务在游标里的 `task_id` / `worktree_path` 与 state 顶层 `work_dir`（**`work_dir` 即恢复续跑的 `$TASK_ROOT`**；为空回退游标 `worktree_path`；5.5 建 worktree 后 state / 产物都在里面）、本技能停在哪个 Step、
以及 `policies/response-posture.md`（回复姿态随上下文丢失，必须重读，否则后续回复失去约束）。

- **名称的恢复**：`task_id` 从游标 / 正式目录名读（5.1 已落盘），与 `intention.md` 首行（6.1 后）交叉校验；两者皆缺 → 回 **4.1 / 4.4** 重新确认名称
  （draft `state.yaml` 的 `git.branch` 若是 `<feature 前缀><kebab>` 形态，其后缀即上次确认的名字，可在 4.1 作为推荐名回显）
- 停在 **Step 3.x（`normal` / `strict` 档）** → 从 **3.0 自检**续做（原话 + 回答未覆盖 ≥3 类时继续只问缺口，不得跳过；摘要确认未通过不得进入 3.1）
- 停在 **轻量调研中途（`tweak` 档）** → 先读 `workflow.mode` 确认确为 `tweak`；L2 六项摘要已在则从确认续，否则重做 L1 现状勘察（`./policies/lite-clarify.md`）
- 停在 **4.2（拆分预检）/ 4.3（拆分落地）/ 4.4（确定活动任务）** → `pending_children` 已有值 = 拆分裁决已落盘，**勿重问**，缺什么补什么（4.4 未选定 → 补选定）；未裁决 → 重跑预检（输入 = Step 3 澄清成果，落盘产物为准）
- 停在 **Step 5** → 5.1 finalize：draft 目录已改名 = 已完成，跳过（**勿重跑**，重跑会撞 `FINAL_EXIT=1`）；随后重跑 `specify-branch-precheck.mjs`，按 `phase` 路由续做：`recorded-exists` 进 **5.3** 幂等门（`git.worktree.status` 有值 = 工作位置已定，直接进 6.1）；`recorded-missing` 按 `recommended_checkout` 补 **5.4** 再走 **5.5**（不问用户）；`recorded-other` / `first-run` 从 **a** 继续
- 停在 **5.1 之后、6.1 之前** → 从 **6.1** 续（intention 未写则写；`$TASK_ROOT` 按 state `work_dir` 取，为空回退游标 `worktree_path`）
- 停在 **7.1（分级初判）** → 三个字段已有值则直接用，**勿重判**；只缺部分字段则补齐缺失项（`requirement.current_tier` 须与两轴取高一致）
- 停在 **8 / 9（阶段未推进）** → 补执行出口：`pending_children` 非空（拆分承接任务）先跑 **8.1**（`split-children` 幂等：已建目录 `existing` 跳过）；再核对**判档**结论是否已落盘（`workflow.mode` 是否已是目标档；`set` 幂等，未落则补写 **7.2**）；再核对**工作位置**——`git.worktree.status` 有值（`active` / `main`）= 已完成，跳过；没有值时分支早已在 5.4 就绪，**不重建分支**：`git.isolation=worktree` ⇒ 补跑 **5.5**（`worktree-create` 幂等陷阱见 5.5 的失败提示；worktree 已建成 = 隔离决策已随建树落盘）；`git.isolation=branch` ⇒ 补跑 5.5 的工作目录字段写入。最后跑 `complete-phase`（9.1）
- 恢复依据是**落盘产物**（state `work_dir` / 游标 `task_id` / `worktree_path` + intention 首行），不依赖会话记忆