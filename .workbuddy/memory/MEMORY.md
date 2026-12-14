# Polaris Flow — 项目长期记忆

> 细节在 `.workbuddy/memory/YYYY-MM-DD.md` 日志（保留 30 天）；本文件只留长期有效的裁定与坑。

## 硬规则（最高优先，勿回退）
- 🔴 **运行产物不得引用 `docs/` 下的文档**（代码、技能、policy、agent 都是）：依据必须内联在自身，`docs/` 只是会更新的参考资料。已被纠正两次：policy 不得引用 `docs/specs/`（12-02）；`tools.ts` 不得引用 `docs/references/`（12-10，用户定为「致命错误」）。
- 命令前缀 `psfl` 与技能插件名 `polaris` 刻意解耦；改命令前缀必须先拆分。
- 引用形态仅两种：技能名 `polaris{{SKN_SPR}}coding{{SKN_SPR}}verify`（无斜杠）；命令名 `/psfl{{CMD_SPR}}coding{{CMD_SPR}}tweak`。技能资产不得反向引用命令；正文「转交 / 回退到某技能」属流程描述，不机械清理。
- 占位符只在 skills / commands 域展开：`install/skills.ts` 只替换 `{{SKN_SPR}}`；`{{CMD_SPR}}` 只在命令域。
- agent 模型占位符 `{{MODEL:<role>}}`（role ∈ propose/code/review/challenger）只在 agents 域（`install/agents.ts`）展开；做法 B-严格：模型名平台私有，`model.platforms.<平台id>.<槽位>` 显式声明，未声明 → `inherit`，无全局槽位 / `default` 兜底。

## 平台目录与工具注册表（`src/core/platform/`）
- 平台相关知识统一放 `src/core/platform/`：`platforms.ts`（安装布局，12-10 从 `domain/` 迁入）+ `tools.ts`（各宿主工具映射表，**内联、唯一真相**）。方案 = `docs/specs/2026-12-10-unified-tool-dispatch-design.md`。
- 裁定 D1–D5（12-10）：D1 分发走**安装期展开**（占位符 `{{TOOL:x}}`，只在 `skills.ts` / `commands.ts` 展开），agent 声明的工具按平台转换替换；**唯一例外**：询问是高频动作，工具名优先读会话注入的 `ASK_TOOL_NAME`、取不到再读展开结果（两条通道同源一张映射表，见 `tools.ts resolveAskToolName`）；D2 `supportsSubagent` 并入注册表（由 `dispatch_subagent` 推导）；D3 统一工具名沿用 `read_file` 一列 + `ask_user` / `load_skill` / `dispatch_subagent`；D4 批 1 先行、补测并行；D5 WorkBuddy / CodeBuddy 暂不纳入（注册表只含 `PLATFORMS` 五个 id，解析为 `unknown`）。
- 批 1、批 2、批 3 已全部落码未提交（12-10）：agent 源 frontmatter 只写统一工具名、非统一名抛错、未登记丢弃告警、探测缓存 `tools` 归一；`{{TOOL:x}}` / `{{TOOL_MAP}}` 展开、两条安装期 lint（写死宿主工具写法、未登记占位符）、skills/commands 指纹含展开结果、19 处 `use_skill` 替换、`ASK_TOOL_NAME` 改从映射表单点解析；`supportsSubagent` 并入注册表（`tools.ts resolveSupportsSubagent` 由 `dispatch_subagent` 推导，`Platform.supportsSubagent` 降为兜底）。
- 🔴 agent 白名单写法在 `LEGACY_AGENT_ALLOWLIST` 沿用表里、**未实测**（Cursor 仍 `Bash` / `Edit` / `AskUserQuestion`，claude 仍小写名），目的是各平台落盘不变；核实后逐条删，删了回落到调用名。`assets/zh/adapters/README.md` 被用户全局 gitignore 忽略、未入库。
- 宿主事实：Cursor 是唯一异类——询问 = `AskQuestion`、命令 = `Shell`、编辑 = `StrReplace`，无 `Skill`，`Task` / `WebSearch` / `WebFetch` 为延迟工具（`GetDynamicTools` → `CallDynamicTool`）。Trae / CodeBuddy / WorkBuddy 流程工具名一致（`AskUserQuestion` / `Skill` / `Agent`），延迟机制 = `ToolSearch` → `DeferExecuteTool`。清单在 `docs/references/`（仅参考）。

## 三层架构（权威源 `src/core/config/task-kind-layout.ts`）
- 入口层（tweak / normal / strict 薄编排）→ 调度层 `intake` → 执行层（specify→plan→design(可选)→tasks→build→verify→ship）+ 旁路 retro。
- 执行层唯一入口 = `intake`：不得被直接调用、执行层不得互相调用；阶段出口的自动衔接也回 intake。retro 是唯一豁免（不进序列、不需 `task_id`）。
- 档位序列唯一真相 = `TaskKindLayout.modePhases`：tweak 跳 plan / design；normal 跳 design；strict 全序列。`workflow.mode` 三值；档位升降唯一位置 = `specify` 出口 5.5，过即冻结。

## intake
- `task-entry` 原语 = intake 专用（resume / handover / create / select / resolve-drafts / block）；恢复分发用只读 `get-active-changes`。
- Step1–4：恢复分发 → 入口判档 → 任务初始化 → 转交；上游已给 `task_id` 则免提问。执行层 Step1 必收 `task_id` + `worktree_path`（空 = 主仓），缺则阻断。

## 自动衔接（`policies/auto-transition.md`）
- manual / auto 两套衔接只属于 coding 族；prd / testing / prototype / debug 四族出口只告知下一阶段。
- `state.yaml` 顶层 `phase` 只回答「下一个阶段是谁」；做到第几步看落盘产物。`NEXT: done` = 无可衔接阶段，不是「流程完成」。
- 测试口径：assets 子集（skills-install / manifest / state-next / phase-validation / task-kind-phases / prd-skill-next-phase-guard / session-start）加 `NODE_OPTIONS=` 前置。

## 值域（勿再动）
- `complexity_level` / `risk_level` / `current_tier` = `trivial|standard|critical`；分级→档位单源 `risk-signals.md` §1（trivial→tweak / standard→normal / critical→strict）。

## 用户约定
- 配置归代码；写 `state.yaml` 一律走 `scripts/task-state-entry.sh`，禁直写 yaml 块。
- 只写中文版技能（`assets/zh/skills/`）；英文版待中文版稳定后再写，期间不同步。zh 资产变动就 bump 版本 + Changelog。
- skill 级 `version` 各自独立维护：改哪个技能就 bump 一个小版本；`package.json` 是发布锚点，与 skill 级解耦。Changelog 版本只比 master 大一个版本，已有则追加。
- 每轮改动后全量测试通过方可提交。
- 候选呈现：单行 `<task_id> (工作流：<mode_label>，阶段：<phase_label>，技能：<skill_label>)`。
- build：`build_mode` / `batch_dispatch` 在 Step 2 一次确定，中途不自动切换（唯一例外 = Step 3 probe 退化转 inline，须同步改写 state，state 记的模式必须等于实际模式）；失败处理不得新造「切 inline / 改分批」。
- 人工验证节点只在 verify Step 16，build 不为它暂停；先机器后人工，AI 先拿证据再请人签收一次。tasks 的 HV 清单只写验证动作 / 预期结果 / 验证人。
- 澄清提问：覆盖 ≥3 类保留，答案可来自原话；只问缺口、无数量下限；已答项必须摘录原话。

## 提交归属与分支（勿回退）
- coding 链路执行 `git commit` 只有**两处**：① `specify` 5.5.2 建 worktree 前的清场提交（仅「分支上已有自己的提交 + 主目录不干净」且用户同意）；② `ship` Step 2.5（三选项）。build / verify 不提交。
- 🔴 Polaris 的提交与「是否干净」检查一律排除 `.polaris/`（`-- . ':!.polaris'`）；连带 ship 4.3 `git worktree remove` 必须 `--force`。
- verify 不得因改动未提交而阻断；工作区不干净时证据 SHA 写 `<HEAD SHA>+dirty:<指纹>`（算法唯一出处 = verify Step 2）。
- ship 不做分支管理 / git-flow 操作、不合 develop：只读核对代码在 feature 上；worktree 模式 = 提交 → 产物合回 → remove worktree → 主目录切回 feature；feature 保留，合并由用户跑 `git flow feature finish`。`merge_strategy`、`finishing-a-development-branch.md`、`worktree-rebase-ff` 已退役。
- 待裁定：ship 2.5 选项 C「先放着」在 worktree 场景必在 4.2 阻断，甲（改文案）/ 乙（砍成两选项）用户未选。

## worktree 与 git-flow（勿回退）
- worktree 容器 = **项目内 `.worktree/<change_id>/`**（Trae 等平台禁止访问项目外路径，勿改回项目外）；建容器时把 `/.worktree/` 写进 `.git/info/exclude`；`uninstall` 列进待删清单、用户确认后才删。
- 用 Polaris 必须 git-flow：检测 `git config gitflow.branch.develop`，未初始化在 intake 阻断并提示人工 `git flow init`。
- 🔴 建分支 = `specify` 4.1.1：主目录在 develop / 生产分支 → 问一次后建 `feature/<task_id>` 并切过去；在别的分支 → 问是否采用；分支已存在 ⇒ 回 4.1 重新选名。**先写 draft state 的 `worktree.branch` 再动 git**，写 state 必须带 `--state-path "$REPO_ROOT/.polaris/tasks/$draft_name/state.yaml"`（用 `--task-id` 会新建空壳目录，5.4 finalize 撞 exit 1）。
- 5.5.2 只定工作位置；`CUR ≠ 本任务分支` ⇒ normal / strict 固定 worktree、tweak 阻断。tweak 也建 feature 但不建 worktree。
- 🔴 worktree 任务的 state 写入必须带 worktree 路径（`--repo-root "$target_path"`）：主仓任务目录已改名为 snapshot，带主仓根路径会静默新建空壳。
- 未覆盖：`debug/diagnose` 仍按旧契约调 `worktree-create`；hotfix 族「主干」仍是 main / master。

## state.yaml
- 不套骨架，字段靠增量长出，「字段缺失」是常态。`workflow.*` 是全局决策，`runtime.*` 是运行细节，两层并存；顶层 `verify_mode` 必须写。
- ⚠️ `worktree.ts` 的 `create()` 用 `appendFile` 追加顶层 `worktree:` 块，是全仓唯一绕过 task-state-entry 锁的写入。
- 发现涉及 `src/`、`assets/shared/templates/`、其它族的问题，不得顺手纳入修复范围。

## 资产类别
- `assets/shared/bundled-skills/` = 附带第三方技能，不进 `polaris/` 命名空间、不做 policies 注入。判据：是 Polaris 工作流的一个阶段 → `assets/<lang>/skills/`；只是工具 → `bundled-skills/`。拷贝走 `shouldCopy` 白名单（勿改「拷完再删」，沙箱拦 `fs.rm`）。

## 安装护栏
- 安装判据 = 全局目录可写，不是「是否 root」；`polaris-flow` 本体禁 `--prefix`，伴生 CLI 可用 `--prefix ~/.polaris/cli`。`init` 拒绝 root（`POLARIS_ALLOW_ROOT=1` 放行）。
- `install.ps1`：调 `npm.cmd`；UTF-8 BOM + CRLF；bash 缺失只警告。

## 测试与工具坑
- 测试族固定 `testing`；coding 族 12 技能。本机 BSD grep 不支持 `\|`。Typora 会静默覆盖 AI 写入，写前 `lsof`。
- `state.example.yaml` 混有用户手改，回退禁用 `git checkout`。**未跟踪的新文件 `git checkout --` 不生效**（12-10 实测）。
- `packageManager` 锁 `pnpm@10.18.3`。shell 里变量后紧跟中文必须 `${VAR}`。中文路径用 `git -c core.quotepath=false status`。
- 全量 `vitest run` 并行时安装类测试（commands-install / skills-install）会超时假失败，须单独跑该文件判定。
- `.workbuddy/memory/` 被 git 跟踪；「工作区干净」检查要 `:(exclude).workbuddy`。
- 发布走 `release.sh`；细节单源 `docs/releases/发布操作指南.md`。Nexus 3.90.1 @ `http://192.168.103.96:8081`，认证 `npm login --auth-type=legacy` 或 Basic `_auth`。
