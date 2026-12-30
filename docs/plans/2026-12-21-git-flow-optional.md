# git-flow 可选化改造方案

- 日期：2026-12-21
- 状态：已裁定（Q1–Q3 裁定见 §6），待实现
- 背景：部分同事所在项目未使用 git-flow，而 Polaris 当前把「已执行 `git flow init`」作为 coding 链路的硬准入条件，未初始化的项目完全无法跑工作流。目标：git-flow 变为可选——已初始化的项目行为零变化；未初始化的项目以「简单分支模式」跑通全链路。

## 1. 现状调研：git-flow 依赖点全景

| # | 位置 | 性质 | 现状 |
| - | ---- | ---- | ---- |
| 1 | `src/core/hooks/task-entry.ts:237`（intake 准入） | 🔴 **硬阻断** | 未初始化 → exit 3，「请先人工执行 git flow init」。这是唯一挡住整条链路的门 |
| 2 | `src/core/hooks/git-flow.ts` `createFeatureBranch`（specify 4.2 b 调用） | 🔴 **硬失败** | 未初始化直接 exit 1（`缺 gitflow.branch.master / develop`）；起点只认 `gitflow.branch.develop` |
| 3 | `assets/zh/skills/coding/intake/SKILL.md:168` | 🔴 **阻断指令** | 明确指示「不得继续建任务」 |
| 4 | `assets/zh/skills/coding/specify/SKILL.md` 4.2（a-0/a/b、265 行 H12） | 🔴 **流程依赖** | 脚本读 `gitflow.branch.develop` / `gitflow.branch.master` / `gitflow.prefix.feature`；未初始化按 H12 阻断；5.5.2 b-1「主目录切回 $DEVELOP」也以 develop 为锚 |
| 5 | `src/core/hooks/worktree.ts` | ✅ 已兼容 | 分支名缺省 `featureBranchName` 未初始化回落 `feature/`；develop 仅用于错误文案（null 时已有兜底措辞）；测试已覆盖「未初始化仍可建 worktree」 |
| 6 | `assets/zh/skills/coding/ship/SKILL.md` | ⚪ 仅文案 | 不做任何 git-flow 操作；107/158/270/282-283/314 的「合并由用户跑 git flow feature finish」是提示语 |
| 7 | debug 族（`diagnose` / `closeout`） | ✅ 已兼容 | 已按 `gitflow_initialized` 分流：未启用走单步合并（不打 tag、不回合 develop） |
| 8 | hotfix 命令（`hotfix-branch-create` / `hotfix-finish`） | ✅ 已兼容 | 基于主干（`resolveMainBranch`），不依赖 develop；develop / release 回合均「存在才做」 |
| 9 | `src/commands/init.ts` + `messages.yaml gitFlowHint` | ⚪ 提示语 | init 完成后提示 git flow init（推荐 Sourcetree） |
| 10 | `devops/verify-prep.mjs:219` | ⚪ 提示语 | 「不做的话 task-entry 会 exit 3」——随准入放开而过期 |
| 11 | 文档（`docs/design/coding-workflow-flows.md`、README(-zh)、CHANGELOG） | ⚪ 描述 | 陈述「必须 git-flow」的现状 |

**结论**：真正挡路的是 #1–#4（intake 准入 + 分支创建链）；#5/#7/#8 天然兼容；#6/#9/#10/#11 是文案与文档。

## 2. 核心设计：两种分支模式 + 基线分支单点解析

### 2.1 模式定义

| 模式 | 判定 | 行为 |
| ---- | ---- | ---- |
| **git-flow 模式** | `gitflow.branch.master` + `gitflow.branch.develop` 均已配置 | 现状不变：功能分支起点 develop、前缀读 `gitflow.prefix.feature` |
| **简单分支模式** | 未初始化 git-flow | 功能分支 = `feature/<task_id>`，起点 = **基线分支**（见 2.2）；ship 收尾提示「自行合并」而非 `git flow feature finish` |

不新增任何 Polaris 配置键（遵循 AGENTS.md：不做投机性配置）。分支前缀简单模式固定 `feature/`（`featureBranchName` 现有回落值，零新增）。

### 2.2 基线分支解析（单点，`git-flow.ts` 新增）

```text
base_branch = git-flow 模式（master + develop 配置键齐全）
            → gitflow.branch.develop 配置值
            → 找不到该分支（本地与 origin 均无）⇒ 阻断（现状行为不变）
          简单分支模式
            → resolveMainBranch()（origin/HEAD → 本地 main → master）
            → null ⇒ 阻断（提示先 git init / 建主干）
```

- 🔴 **裁定 Q1**：模式判定**只认 `gitflow.*` 配置键**。未初始化时即使仓库里存在名为 `develop` 的分支，也**不**把它当基线——简单模式的起点一律是主干。配置键是唯一事实来源，杜绝「同名分支被误认成 git-flow」的歧义。
- 已初始化 git-flow ⇒ 起点仍是 develop，与现状等价；简单模式 ⇒ 落到主干。一个函数同时服务两种模式，技能与脚本不再自己拼 `git config --get` 链。
- 落点：`GitFlow.resolveBaseBranch()`；`snapshot()` 增加字段 `base_branch`（保留 `gitflow_initialized` / `develop` / `feature_prefix` 原字段不动，debug 族的分流消费不受影响）。

### 2.3 切换场景：先简单模式跑、后来才启用 git-flow

原则：**模式判定永远实时读配置，不把 `flow_mode` 落盘**。`state.yaml` 里唯一跨模式持久的字段就是已有的 `worktree.branch`（分支名字面量），切换前后语义一致——分支叫什么就是什么，不随配置重算。

| 情形 | 行为 |
| ---- | ---- |
| 切换时点**前**已完成 4.2 的在途任务（`worktree.branch` 已写，如 `feature/<id>`，基于主干） | 继续用已记录的分支，**不迁移动作**。specify 5.5.2 建 worktree 时**改为显式传 `--branch`**（值 = state 记录的 `worktree.branch`），不再依赖脚本按当前配置现算缺省名——否则 git-flow init 后前缀变了（如 `feature/` → `feat/`），缺省名与存量分支对不上，worktree-create 报「分支不存在」 |
| 切换时点**后**才到达 4.2 的任务 | 走 git-flow 模式：新建分支、起点 develop（Q1 裁定：判定只认配置键，切换时点即两条配置键齐全的时刻，无歧义） |
| 切换后在途任务重入 specify 4.2（RECORDED 非空） | 现行幂等逻辑已覆盖：把已记录分支名告知用户，重走 a-0 → a；`CUR` 落在存量 feature 分支上时走「采用 / 新建」单选，无需新模式分支 |
| 存量简单模式分支的归并（它基于主干，而新 develop 可能不含它的祖先） | **Polaris 不代做**（ship 口径：不做分支管理）。`git flow feature finish` 对这类分支的行为由用户自行评估；ship 收尾文案按切换后的模式提示 |
| snapshot / debug 族 / hotfix | 判定字段实时取自配置，随切换自然翻转，无迁移动作 |

> 说明：即使不做本方案，上述 worktree 缺省名问题在「恢复任务 + 中途改前缀」时同样存在，只是以前前缀不变没暴露；显式传 `--branch` 是把「落盘产物为准」的原则补齐到 worktree 通道。

### 2.4 为什么不做的两个备选



- **备选 A：要求用户手工配一个「集成分支」配置键**。被否：为省一次 `git flow init` 引入一个新配置面，且多数无 git-flow 的团队就是 trunk-based，主干即基线，无需配置。
- **备选 B：自动代跑 `git flow init`**。被否：`git flow init` 是交互式分支模型配置（现行注释已裁定「不代跑」），且简单模式的目标就是绕开它而非替代它。

## 3. 改造点清单（按批）

### 批 1 · 运行时 TS

| 文件 | 改动 |
| ---- | ---- |
| `src/core/hooks/git-flow.ts` | ① 新增 `resolveBaseBranch()`（§2.2：git-flow 模式读配置 develop；简单模式一律主干）；② `createFeatureBranch`：未初始化不再失败——`baseBranch = resolveBaseBranch()`，null 才报错；payload 增 `flow_mode: 'gitflow' \| 'simple'`（`develop` 字段两种模式都填实际起点，消费方无需分支判断）；③ `snapshot()` 增 `base_branch` 字段 |
| `src/core/hooks/task-entry.ts` | 删除 237–242 的 git-flow 准入块（`.git` 检查保留）。准入理由「specify 出口无分支可建」随 #2 的回落而消失 |
| `src/core/hooks/worktree.ts` | 不动（已兼容） |

### 批 2 · 中文资产（skills / policy）

| 文件 | 改动 |
| ---- | ---- |
| `assets/zh/skills/coding/intake/SKILL.md:168` | 删除「git flow init 阻断」条目，改为：未初始化 → 照常建任务（简单分支模式），可提示一次「建议 git flow init（可选）」 |
| `assets/zh/skills/coding/specify/SKILL.md` 4.2 | ① a-0 取值：`DEVELOP` 空时取基线分支（读 `git-workspace-status` 的 `base_branch`，替代手拼 git config 链）；② a 表格首行「$DEVELOP，或生产分支」扩为「或基线分支（简单模式下 = 主干）」，前缀措辞改为「feature 前缀（未初始化固定 `feature/`）」；③ 265 行错误分支删去「未 git flow 初始化」情形；④ 5.5.2 b-1「切回 $DEVELOP」泛化为「切回基线分支 `$BASE`」（含「同一提交」比对） |
| `assets/zh/skills/coding/specify/SKILL.md` 5.5.2 | **b-2 建 worktree 改为显式传 `--branch`**（值 = state 记录的 `worktree.branch`）：`worktree-create.mjs "$task_id" "$REPO_ROOT" --branch "$BRANCH"`。这是切换场景（§2.3）的关键补丁——不再依赖脚本按当前配置现算缺省名，存量任务在 git-flow 前缀变化后仍能对上已建分支 |
| `assets/zh/skills/coding/ship/SKILL.md` | 107 / 158 / 270 / 282-283 / 314 文案条件化：git-flow 项目 → `git flow feature finish`；简单模式 → 自行合并（不指名具体命令）。ship 本身零流程改动 |
| `assets/zh/skills/debug/*`、hotfix 命令文档 | 不动（已兼容）；仅核对措辞 |
| `assets/zh/policies/*` | 核对是否有 git-flow 表述（现无阻断类条目） |

### 批 3 · 安装与周边

| 文件 | 改动 |
| ---- | ---- |
| `src/commands/init.ts` + `src/commands/i18n/messages.yaml` | `gitFlowHint` 改为「可选」措辞：未启用将走简单分支模式（feature/<task_id>，基于主干） |
| `devops/verify-prep.mjs:219` | 删除「task-entry 会 exit 3」的人工待办 |
| `README.md` / `README-zh.md` / `docs/design/coding-workflow-flows.md` | 同步「git-flow 可选」表述 |

### 批 4 · 测试

| 文件 | 改动 |
| ---- | ---- |
| `test/ts/git-flow.test.ts` | 90 行「缺 gitflow.branch.develop 即视为未初始化」保留（snapshot 语义不变）；新增：`createFeatureBranch` 未初始化时基于主干成功、payload `flow_mode='simple'`；`resolveBaseBranch` 优先级（配置 develop > 主干 > null） |
| `test/ts/task-entry.test.ts` | 新增「未初始化 git-flow 可正常建任务」用例（现有用例先写 gitflow 配置，需补反向用例） |
| `test/ts/worktree-create.test.ts` | 已覆盖「未初始化仍可建 worktree」，不动；worktree-create 本身不新增改动 |
| `test/ts/git-workspace-status.test.ts`（或 snapshot 所在测试） | 新增 `base_branch` 字段断言：git-flow 模式 = develop；简单模式 = 主干；非仓库 = null |
| 切换场景用例（git-flow.test.ts / worktree-create.test.ts） | ① 未初始化建 `feature/x`（基于主干）→ 补写 `gitflow.*` 配置且前缀改 `feat/` → 断言 snapshot `flow_mode` 翻转、已建分支不受影响；② 存量分支 + 新前缀：`worktree-create` 显式传已记录分支名 → 成功（模拟 specify 5.5.2 新契约） |

## 4. 风险与边界

- **已用 git-flow 的项目零变化**：`readConfig()` 非 null 时一切走原路径；`resolveBaseBranch` 对它们的返回值就是 develop。
- **并行护栏 a-0 不受影响**：占用判定只依赖各任务 `worktree.branch` 记录与 `CUR`，与基线是谁无关。
- **5.5.2 worktree 缺省分支**：改为显式传 `--branch`（§2.3 补丁）后，「缺省名现算」路径仅剩兜底意义；两种模式下缺省前缀（`feature/`）语义不变。
- **切换场景的起点错位**：简单模式分支基于主干，切换后 `git flow feature finish` 会把它合向 develop——是否适用由用户自行判断，Polaris 只提示不代做（§2.3）。
- **待裁定遗留不受本方案影响**：ship 2.5 选项 C 在 worktree 场景的阻断问题独立存在（工作区不干净阻断），不在本次范围。
- **skill 级 version**：intake / specify / ship 各 bump 一个小版本 + Changelog 追加（用户约定）。

## 5. 验收口径

1. 全新仓库（无 git-flow）：`init` → intake 建任务 → specify 建出 `feature/<task_id>`（基于主干）→ worktree / 工作目录两模式 → ship 收尾提示「自行合并」。全程无 git-flow 阻断。
2. 已初始化 git-flow 的仓库：行为与改造前逐字节一致（回归：现有测试全绿）。
3. 简单模式下并行两任务：a-0 占用护栏仍正确阻断 / 只建不切。
4. debug 族 hotfix 链路在两种模式下行为不变。
5. **切换场景**：简单模式建出 `feature/<id>`（基于主干）→ 中途 `git flow init`（前缀改 `feat/`）→ 在途任务续跑：4.2 幂等复用已记录分支、5.5.2 显式 `--branch` 建 worktree 成功；新任务从 `feat/<id>`、基于 develop 建。全程无阻断、无孤儿分支由 Polaris 产生。
6. 简单模式下建出的分支，其 `worktree.branch` 记录值在切换后保持原样（不被重算改写）。

## 6. 裁定记录（2026-12-21）

| # | 问题 | 裁定 |
| - | ---- | ---- |
| Q1 | 简单模式的分支起点 | **一律主干**。模式判定只认 `gitflow.*` 配置键；未初始化时仓库里即使有名为 `develop` 的分支也不认作 git-flow，不作为基线 |
| Q2 | intake 放开后是否提示 | **提示一次、不阻断**：建任务输出里告知「未启用 git-flow，将走简单分支模式（建议 git flow init，可选）」 |
| Q3 | ship 收尾的合并提示 | **只说「自行合并」**，不给出具体合并命令（与 ship「不做分支管理」口径一致，避免 AI 见命令代跑） |

## 7. 增补裁定（2026-12-22 · 实现后用户追加需求）

| # | 需求 | 裁定 |
| - | ---- | ---- |
| Q4 | init 全场景代建仓 | **不区分范围**：目标目录未纳入 git 一律 `git init`（§2.4 之后追加的「global 不代建仓」边界作废；`initGitIfMissing` 去掉 scope 参数）。注意：在非仓库目录（如 home）跑 init 会就地建仓——用户已知悉裁定 |
| Q5 | 安装后的 git-flow 提示 | 全范围提示（已纳入 git 即提示），措辞强调「**多分支并行开发能力**」 |
| Q6 | 分支模型快照 | **state.yaml 新增 `git:` 块**（`branch_mode: flow\|bare` + `main_branch`，snake_case 遵循 state.yaml 既有命名约定），建任务时探测写入（task-entry createTask，全 kind 适用）。**本方案 §2.3 的「模式判定永远实时读配置」原则就此作废** |
| Q7 | 中途启用 git-flow 的在途任务 | **冻结快照**：启动时 `bare` 的任务继续走简单分支模型（BASE/PREFIX 取自 state 快照），只有**新建任务**采用 git-flow |
| Q8 | 启动时为 flow、过程中失效 | 在操作分支的位置（specify 4.2 a-0 / 5.5.2 b-1）检测 live `gitflow_initialized=false` ⇒ 按 H12 **阻断提示**「git-flow 环境已失效」——不得静默回落主干起点（会建错分支）。ship 收尾提示按冻结模式读取，不做失效检测（ship 不操作 git-flow 环境） |
| — | 兼容 | 存量任务（无 `git:` 块）消费端回落 live 探测；bare 任务启动时为空仓（`main_branch` 为空）⇒ 回落 live 主干探测，仍无才阻断 |
