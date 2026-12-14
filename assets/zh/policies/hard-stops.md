# Polaris-Flow Hard Stops

> 跨阶段的硬约束清单。各skill 共同遵守的全局约束。

## 适用范围

本文档列出的 Hard Stops 是 polaris-flow 各 skill 在执行时**必须遵守**的全局约束。每个 skill 在自己的 SKILL.md 中通过引用本文档的 ID（H8/H9/H10）声明遵守哪些条款。

任何 skill 即将违反某条 Hard Stop 时，必须**先输出对应自检话术，然后停止动作**，等用户介入。

## Hard Stops 清单

| ID | 规则 | 适用 skill | 违规后果 |
|----|------|-----------|---------|
| H8 | 每次状态切换**必须**在回复中输出一行 `[polaris-flow] 进入阶段: <verb>` 或 `[polaris-flow] worktree: ...` 等可见状态行，让用户能可视化路径 | 所有 polaris-flow 技能的入口与关键步骤 | 重写当前回复 |
| H9 | `state.yaml` 中 `isolation=worktree` 时，ship 阶段**必须**在代码提交到功能分支（Step 2.5 + Step 3 核对）之后完成 **两段式**：(1) **harness 产物合回**（`.polaris/metrics/*` / `overrides.log` / `state.yaml` 终态 / `intention.md` 修订 → 主仓 `.polaris/` 顶层 + `.polaris/archive/<change_id>/`）；(2) worktree 清理（`git worktree remove`，随后主目录 `git switch` 回功能分支）。**禁止**未执行产物合回就 `git worktree remove`（会蒸发本次 reflect/审计数据）；**禁止**在 ship 阶段删除功能分支或把它合并进 develop / main（合并由用户自己跑 `git flow feature finish`） | `ship`（Step 4） | 立即停止 |
| H10 | 任何派发点 skill（`build` / `audit` / `verify`）在执行 subagent 派发之前，**必须**先调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-probe` 并传入 `platform`，等待返回；**禁止**跳过 Subagent Probe 直接派发 implementer/scorer/reviewer subagent | 所有派发点 skill | 立即停止 |
| H11 | **`coding:ship`** 阶段**必须**在 Step 2 之前先按 `ship/policies/ship-lock.md` 在主仓 `.polaris/.locks/ship.lock` 上获取互斥锁；锁内容含 `change_id`+PID+启动时间；`trap EXIT INT TERM HUP` 自动释放；存在锁且 < 30min → 阻断；≥ 30min 视为 stale → 调用统一工具 `ask_user`（{{TOOL:ask_user}}）让用户显式确认清理。跨机器并发不在本约束 scope（lock 不入仓）。**适用范围仅限 `coding:ship`** —— `ship-lock.md` 只存在于 `assets/zh/skills/coding/ship/policies/`；`prototype:ship` 与 `testing:ship` 是同名技能但**不持本锁**（原型链与用例链的收尾不写 coding 的游标） | `coding:ship`（Step 1） | 立即停止 |
| H12 | 任何对主仓 `.polaris/workflow.yaml` 的写操作（read-modify-write 全文重写）**必须**先按 `policies/workflow-lock.md` 获取 `.polaris/.locks/workflow.lock` 互斥锁；写后**必须**回读校验自己修改是否生效；锁内容含 `skill_name`+PID+启动时间；`trap` 自动释放；stale 阈值 5s（正常 RMW < 100ms）。ship 内嵌套使用时锁顺序固定为 ship.lock → workflow.lock，避免死锁。**注意**：本条款只管「写 `workflow.yaml` 的加锁与写后校验」；`$PLUGIN_ROOT` 缺失、workflow 脚本缺失等**环境依赖问题不属本条**，按各自技能的「环境前置」停止条件处理 | 凡经 `scripts/workflow-entry.mjs`（`append-active` / `update-active` / `delete-active`）或 `ship-cleanup.mjs` 写 `.polaris/workflow.yaml` 的位置 —— 即各族「建任务段 / 更新段 / 收尾段」三类技能 | 立即停止 |
| H13 | **禁止**任何 skill / 主代理 / subagent 调用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 这两个派发驱动器。所有 subagent 派发统一由主代理调用统一工具 `dispatch_subagent`（{{TOOL:dispatch_subagent}}）完成;可用 agent 由 `polaris-flow:subagent-probe` 按 platform 探测;当 probe 返回 `degradation=inline`/`unsupported` 时主代理在自己会话内 inline 执行,绝不回退到 superpowers 派发。**不在禁令范围**:`superpowers:brainstorming`、`superpowers:test-driven-development`、`superpowers:verification-before-completion`、`superpowers:using-git-worktrees` 等被动方法论 / 工具 skill 仍可使用——它们不派发 subagent | 所有 polaris-flow skill;所有由 polaris-flow 派发的 subagent | 立即停止 |
| H14 | **禁止**在 `需求内容` **为空**时建任务、并据此加载任何工作流技能 —— 该**准入检查**由 `polaris:coding:intake` 的 **Step 3** 执行（判档之前），空则要求用户先说明要做什么。⚠️ **本条只管"有没有输入"，不管"输入够不够详细"**：需求质量判定**不在**受理期做，属被转交的 `specify` 在**澄清**阶段的职责，其形式是**追问**而非阻断（`intake` 在信息不足时落默认档 `normal`，由澄清期问清）。生产故障修复 / 测试缺陷修复两条路径**不经 `intake`**，其 `需求内容` 由 `polaris:debug:diagnose` 校验并一次性补全（生产：时间线 / 影响面 / 变更清单三对齐；测试：复现步骤 / 实际结果 / 预期结果 / 环境版本四要素） | `polaris:coding:intake`（Step 3） | 立即停止 |
| H15 | **禁止**在 `需求内容` **不是需求开发**时建任务 —— 该**准入性质判定**由 `polaris:coding:intake` 的 **Step 3** 执行（与 H14 同处，先非空后性质）。五态：**功能开发**（交付用户可见行为 / 能力，非缺陷）→ 放行；**技术需求**（可量化质量承诺 / 可复用技术实体）→ 放行；**重构**（业务语义不变、交付跨模块工程结构变化、需独立等价回归）→ 放行，优先走 M12 重构通道（`polaris:coding:refactor` 当前未提供时按 coding 承接）；**缺陷修复**（报错 / 崩溃 / 失败 / 线上故障 / 回归失败 / 跌破既有承诺）→ 拒绝并路由缺陷修复族；**非开发输入**（迁移方案 / 开发思路 / 设计文档 / 排期 / 闲聊 / 随手小步重构）→ 拒绝并按内容路由。性质难辨（`ambiguous`）→ 按 `policies/decision-point.md` 问用户，不自行猜。判定流程、路由与补全细则见 `coding/intake/policies/requirement-admission.md`（§四 五态、§五 判定步骤、§七 路由） | `polaris:coding:intake`（Step 3） | 立即停止 |
| H16 | **禁止**在任务执行期间修改 `.polaris/config.yaml` —— 它是项目级静态配置，应在任务开始前由人工配好，任务执行期**只读**。**唯一例外**：`coding:verify` 的命令确认点（Step 3 / Step 10）经用户**显式选择「固化到 config」**后写入 `test.commands.<slot>` + `test.source` + `test.confirmed_at`（worktree 模式写**主仓** config.yaml，是 coding 链路唯一的跨仓写）；用户选「仅本任务生效」时只写 state（`runtime.verify.*`），config 不得动。`test.timeout` / `flaky_policy` / `no_framework_policy` / `baseline` 等策略字段**无例外**，任何时候都只能人工改 | 所有 polaris-flow 技能（现实写侧来源 = `coding:verify`） | 立即停止 |

> **编号约定**：Hard Stop 的 ID 一经退役即不复用，新条款另取新号（故本文自 H8 起编号）。
> worktree 决策**不是**全局硬约束——由 `specify` 技能在其出口（Step 5.5 ②，判档之后、推进阶段之前）确定功能分支与隔离模式并落盘，不设独立的 worktree 技能；`plan` 及其后的技能只读取、不创建。

## 自检话术（即将违规时必须先输出后停止）

| Hard Stop | 自检话术 |
|-----------|---------|
| H8 | （无阻断话术，仅"重写回复"——补上缺失的 `[polaris-flow] ...` 状态行后再继续） |
| H9 | `[polaris-flow] 阻断：本次流程创建过 worktree，ship 必须完成 harness 产物合回 + git 合回 + 清理三段式后才能输出交付摘要（HARD STOP H9）。先确认 .polaris/metrics、overrides.log、state.yaml 终态、intention.md 修订已拷回主仓 .polaris/ 与 .polaris/archive/<change_id>/，再执行 git worktree remove。` |
| H10 | `[polaris-flow] 阻断：派发 subagent 前必须先加载 `polaris{{SKN_SPR}}subagent-probe`（HARD STOP H10）。当前 platform=<id> 未完成 Subagent Probe，禁止启动 subagent。` |
| H11 | `[polaris-flow] 阻断：ship 必须先获取 .polaris/.locks/ship.lock 互斥锁（HARD STOP H11）。检测到既有锁 <lock_content> 持有 <age>s（< 30min 视为活跃 / ≥ 30min 视为 stale 需用户确认）。请按 policies/ship-lock.md 处理或等待对方 ship 完成。` |
| H12 | `[polaris-flow] 阻断：写 workflow.yaml 必须先获取 .polaris/.locks/workflow.lock（HARD STOP H12）。6s 内未获取到锁，持有者 <lock_content>。请按 policies/workflow-lock.md 处理。`（或写后校验失败时：`[polaris-flow] 阻断：workflow.yaml 写后校验未通过（HARD STOP H12）。期望 <expected>，实际 <actual>，请手动修复后重试。`） |
| H13 | `[polaris-flow] 阻断:即将调用 <superpowers:subagent-driven-development \| superpowers:executing-plans>,该派发驱动器已被全局禁用(HARD STOP H13)。请改为:① 先调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-probe`(platform=<id>) 取得 agents/degradation;② 主代理调用统一工具 `dispatch_subagent`（{{TOOL:dispatch_subagent}}）直接派发(agent 路径、builtin id 或默认 subagent),或 inline 执行(degradation 为 inline/unsupported 时);③ 绝不回退到 superpowers 派发驱动器。` |
| H14 | `[polaris-flow] 阻断:需求内容 为空,不建任务(HARD STOP H14)。该准入检查由 polaris:coding:intake 的 Step 3 执行;请先说明要做什么(附文件/目录,或用文字给出动作+目标)。注意:本条只管"有没有输入",需求够不够详细由转交后的 specify 在澄清期追问解决。生产故障修复 / 测试缺陷修复不经 intake,由 polaris:debug:diagnose 校验补全。` |
| H15 | `[polaris-flow] 阻断:输入不是需求开发,不建任务(HARD STOP H15)。该准入性质判定由 polaris:coding:intake 的 Step 3 执行;当前输入属 <缺陷修复 / 非开发输入>,路由与补全提示见 coding/intake/policies/requirement-admission.md §八。若要按需求开发执行,请补「目标(要做成什么:行为 / 承诺 / 实体 / 结构)+任务范围(改哪些)+验收场景(怎么算完成)」后重新进入。` |
| H16 | `[polaris-flow] 阻断:任务执行期间不得修改 .polaris/config.yaml(HARD STOP H16)。它是任务开始前人工维护的项目配置,执行期只读;如需把本次确认的命令固化为项目配置,必须由用户在命令确认点(verify Step 3 / Step 10)显式选择「固化到 config」,否则只写 state.yaml。` |