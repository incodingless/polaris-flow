# Polaris Flow — 项目长期记忆

## 引用与安装（最高优先，勿回退）
- 命令前缀 `psfl`（`POLARIS_COMMAND_PREFIX`）与技能插件名 `polaris`（`POLARIS_PLUGIN_NAME`）刻意解耦；改命令前缀必须先拆分。
- 引用形态仅两种，不得混用：技能名 = `polaris{{SKN_SPR}}coding{{SKN_SPR}}verify`（无斜杠）；命令名 = `/psfl{{CMD_SPR}}coding{{CMD_SPR}}tweak`（带斜杠）。「技能名加斜杠」是坏引用。
- 边界（2026-10-15）：正文里「转交/回退到某技能」是描述流程逻辑，合理；带斜杠只是措辞一致性问题，勿机械清理。
- 技能资产不得反向引用命令（`/psfl:*`、flow 菜单编号）；要表达档位用 `tweak`/`normal`/`strict`。
- 占位符仅 skills/commands 域展开；`install/skills.ts` 只替换 `{{SKN_SPR}}`；`{{CMD_SPR}}` 只在命令域。

## 三层架构（权威源 `src/core/config/task-kind-layout.ts`）
- 三层：入口层（tweak/normal/strict 薄编排，只声明档位）→ 调度层 `intake` → 执行层（specify→plan→design(可选)→tasks→build→verify→ship）+ 旁路 retro。
- 执行层唯一入口 = `intake`：不得被直接调用、不得互相调用；阶段出口的自动衔接也回 intake。
- 档位序列唯一真相 = `TaskKindLayout.modePhases`：tweak 跳 plan/design；normal 跳 design；strict 全序列。
- `workflow.mode` 三值 `tweak|normal|strict`（`full` 已删）。档位升降唯一位置 = `specify` 出口（Step 5.5），过即冻结。

## intake（调度层）
- `task-entry` 原语 = intake 专用（六出口 resume/handover/create/select/resolve-drafts/block）；恢复分发用只读 `get-active-changes`。
- Step1–4：恢复分发 → 入口判档（仅零个）→ 任务初始化 → 转交；上游已指定 `task_id` 则免提问。
- 执行层 Step1「接收 intake 交接」：必给 `task_id` + `worktree_path`（空=主仓）；没有则阻断。
- retro = 调度层唯一豁免：不进序列、不需 `task_id`、由用户直接调用。

## 自动衔接（`policies/auto-transition.md`，2026-12-02 敲定方案 B）
- manual / auto 两套衔接**只属于 coding 族**（唯一有 `intake` 与档位入口）；prd / testing / prototype / debug 四族出口只告知下一阶段（层级 C 模板第三套「只告知」）。
- `state.yaml` 顶层 `phase` 是阶段唯一存放处：它只回答「下一个阶段是谁」，「本技能做到第几步」一律看落盘产物。旧说法「非权威镜像」作废。
- `NEXT: done` = 没有可衔接的下一阶段，不是「流程完成」；出口先确认 `state.yaml` 可读。
- 测试口径：assets 相关子集 = skills-install / manifest / state-next / phase-validation / task-kind-phases / prd-skill-next-phase-guard / session-start(+paths)，`NODE_OPTIONS=` 前置，约 2 秒。
- 🔴 policy 文件**不得引用 `docs/specs/`**（2026-12-02 用户纠正）：技能要用的依据（如压缩动作表）必须内联在 policy 自身。

## 值域（勿再动）
- `complexity_level`/`risk_level`/`current_tier` = `trivial|standard|critical`。
- 分级→档位映射单源（`risk-signals.md` §1）：trivial→tweak / standard→normal / critical→strict。

## 用户约定
- 配置归代码；写 `state.yaml` 一律走 `scripts/task-state-entry.sh`（禁直写 yaml 块）。
- 双语言（2026-11-09 敲定）：**现在只写中文版**（`assets/zh/skills/`）；英文版不存在维护义务，待中文版稳定后再写，期间不同步。旧约定「确认后再同步英文」作废。zh 资产变动就 bump 版本号 + Changelog（patch=修 Bug/文案/内部重构，minor=新增能力，major=破坏性）。
- 候选呈现（手定）：单行 `<task_id> (工作流：<mode_label>，阶段：<phase_label>，技能：<skill_label>)`。
- 每轮改动后跑 26/26 技能测试通过方可提交。
- skill 级 version（2026-11-25 敲定）：SKILL.md frontmatter 的 `version` **各自独立维护、不用统一**——改哪个技能就哪个 bump 1 个小版本（minor），不追求族内一致；项目级（package.json）仍是发布锚点，与 skill 级解耦。
- build 派发模式（2026-12-01 敲定）：`build_mode` / `batch_dispatch` 在 Step 2 **一次确定，中途不自动切换**；唯一自动切换 = Step 3 probe 退化转 inline（在任何派发之前）；改模式只认用户主动要求。任何失败处理规则不得新造「切 inline / 改分批」选项。**state 记的模式必须等于实际执行模式**：Step 3 退化转 inline 时同步改写 `runtime.build.build_mode` / `workflow.build_mode` = `inline`、`batch_dispatch` = `false`。
- 人工验证节点 HV（2026-12-03 用户定向）：**只在 verify Step 16 做，build 不为它暂停**；原则 = 先机器、后人工（编译 / 测试 / 独立评审过了再请人看）。AI 先拿证据（UI 截图 / 真实调用证据）再请人一次签收；tasks 的 HV 清单只写验证动作 / 预期结果 / 验证人，不写触发时机、不加触发点注释。
- 澄清提问（2026-12-03 敲定）：覆盖 ≥3 类保留，答案可来自原话；只问缺口、无数量下限；已答项必须摘录原话（推断不算已答）；3.0 有显式「摘要确认」。

## 提交归属（2026-12-02 敲定，2026-12-04 修订为两处，勿回退）
- coding 链路里执行 `git commit` 的位置**只有两处**：① `specify` 出口分支准备的清场提交（仅「采用当前分支 + worktree + 主目录不干净」且用户同意；范围排除 `.polaris/`）；② `ship` Step 2.5（终验后，三选项：代提交不 push / 自行提交 / 先放着）。build / verify 按约定不提交。
- verify **不得**因「本 change 的改动未提交」阻断或回 build；Step 2 只登记工作区状态。工作区不干净时证据 commit SHA 写 `<HEAD SHA>+dirty:<工作区指纹>`（算法唯一出处 = verify Step 2）。
- 分支管理（2026-12-04 改定）：ship **不做任何分支管理 / git-flow 操作**，Step 3 只读核对代码在功能分支上；「丢弃」选项已随 Step 3 退役。本步骤不删分支、不删 worktree 之外的东西（清理归 Step 4.3，H9 两段式）。`merge_strategy` 字段已删。

## ship 待裁定（2026-12-03 分析已出，未落盘）
- Step 2.5 提交三选项问的是「谁敲命令」；C「先放着」在 worktree 场景必然在 4.2 阻断。方向甲（只改文案）/ 乙（砍成「代提交 / 暂停」两个选项）待用户选。
- `finishing-a-development-branch.md` §2 `BASE_BRANCH` 口径混用：语义是**目标分支**（接收合并/PR），但源 3 判据与源 4 问句算的是**分叉来源**；§4.4 `git log BASE..HEAD` 只有按分叉源才对。已给 4 条最小改法（改标签 / 改问句 / §4.4 用 merge-base 作基线），用户未答复。

## worktree 容器与 git-flow（2026-12-04 敲定，勿回退）
- worktree 容器 = **项目同级 `<项目名>-worktree/`**（容器，下面是 `<change_id>/`），不是项目内 `.worktrees/`。唯一出处 `polaris-paths.getWorktreeRoot`，与安装范围无关；`resolveWorktreeRoot` 已删。
- `init`（仅 project 范围）：未 git 化 → 菜单选 `main|master` → `git init -b`（`--yes` 默认 main）；建容器并打印路径，失败打红字不吞；结束提示 `git flow init`（只提示，未装 git-flow 给安装命令）。嵌在父仓库 = 已托管，不建嵌套仓。
- `worktree-create` **不再**写 `.gitignore` / 自动 commit。`uninstall` 把同级容器列进待删清单，**用户确认后才删**（用户 12-04 定，推翻「只提醒不删」的建议）。
- 🔴 未解冲突：用户用 git-flow，但 Polaris 的「主干」= `origin/HEAD` / `main` / `master`（`resolveMainBranch`、`worktree.ts rebase`、ship policy 源 2），不认识 `develop`；feature 合并会绕过 develop。**已在下一节裁定，待落盘。**
- 测试坑：容器是临时项目的**同级目录**，`rm(项目)` 清不掉，须另删 `${项目}-worktree`（或用沙箱包一层）。

## git-flow 分支模型（2026-12-04 用户裁定 D1–D5，方案已定、落盘中）
- 用 Polaris **必须 git-flow**，不留非 git-flow 路径；检测 = `git config gitflow.branch.develop`，未初始化在 intake 建任务处阻断、提示人工 `git flow init`。不把 git-flow 框架集成进 Polaris。
- 建分支（specify 5.5，判档之后、推进之前）：主目录在 `develop` → 直接建 `feature/<task_id>`；在别的分支 → 问是否采用当前分支。
- worktree：normal/strict 问一次；**tweak 也建 feature 但不建 worktree**。创建前目标 feature 检出必须干净，不干净先问是否提交。
- ship：**不做任何 git-flow 操作、不合 develop**；只确保代码落到 feature（概要 commit）；worktree 模式 = 提交 → 产物合回 → remove worktree → 主目录切回 feature；**feature 分支保留**，最终当前分支均为 feature。合并 develop 由用户自己跑 `git flow feature finish`。
- 退役：ship Step 3 四选一 + `finishing-a-development-branch.md`、Step 4.3/4.4 rebase-ff、`worktree-rebase-ff`、plan Step 2 worktree 询问。
- 进度（12-04 夜）：**批 1、2、3 全部落盘**（批 1 src 运行时层；批 2 specify 5.5「① 判档 → ② 分支准备 → ③ 推进」、plan Step 2 改只读；批 3 ship Step 3 改只读核对、Step 4 两段式 + 切回 feature、退役 finishing policy / `worktree-merge-status` / `worktree-rebase-ff` / `merge_strategy`）。版本：specify 0.5、plan 0.7、intake 0.5、ship 0.5。均未提交。
- 🔴 实现要点：分支准备的干净检查与清场提交**必须排除 `.polaris/`**（任务自己的 `intention.md` 在里面；提交进去会让游标 / 锁在主目录切回 develop 后消失）。`runtime.plan.worktree_decision` 沿用原字段名。
- 🔴 **Polaris 的提交一律排除 `.polaris/`**（用户 12-04 夜裁定，三处同口径）：分支准备的清场提交、ship 2.5 的提交、以及对应的「是否干净」检查（specify 5.5 ② c-2、ship 2.5 前置、ship 4.2）都用 `-- . ':!.polaris'`。理由：`.polaris/` 是运行态（游标 / 锁 / 任务档案），提交进 feature 后 7.1 删任务档案会留下待提交的删除，挡住 `git flow feature finish`。连带 ship 4.3 的 `git worktree remove` **必须带 `--force`**（worktree 留着未跟踪的 `.polaris/`）。项目想把 `.polaris/` 入库由用户自己提交。
- 既有问题（未动）：worktree 移除后 Step 5 的 state 写入位置含糊（主仓只有 snapshot 时 `set` 会新建空壳）；工作目录模式 7.1 直接删终态 state。
- 🔴 未覆盖：`debug/diagnose` 仍按旧契约调 `worktree-create`，现以「分支不存在」显式阻断；hotfix 族「主干」仍是 main / master。
- 规则修订：提交点由「唯一 = ship 2.5」改为**两处**（分支准备时仅「采用当前分支 + worktree + 不干净」须同意；ship 2.5）。

## state.yaml 写入（2026-10-16 审计）
- state 不套骨架：字段靠增量长出，「字段缺失」是常态，不是异常。
- ⚠️ `worktree.ts` 的 `create()` 末尾用 `appendFile` 追加顶层 `worktree:` 块 —— 全仓唯一绕过 task-state-entry 锁的写入；重复键会让 `yaml` 库抛错。
- 已落盘：23 处 AI 直写改为 `task-state-entry.sh`（范围仅 `assets/zh/skills/coding/**`）。
- 底线：涉及 `src/`、`assets/shared/templates/`、其它族的发现，不得顺手纳入修复范围。

## 测试与工具坑
- 测试族固定 `testing`；coding 族 12 技能。
- 本机 BSD grep 不支持 `\|`；用 Grep 工具。Typora 会静默覆盖 AI 写入，写前 `lsof` 查占用。
- `state.example.yaml` 混有用户手改，回退禁用 `git checkout`。
- `packageManager` 锁 `pnpm@10.18.3`（= 两处 workflow 的 `pnpm/action-setup`）。升 pnpm 12+ 须同步升 corepack 或独立安装 pnpm。
- 写 shell：变量后紧跟中文必须 `${VAR}`（全角字符首字节会被吃进变量名）。
- `git status --porcelain` 中文路径需 `git -c core.quotepath=false status`。
- 全量 `vitest run` 并行时安装类测试（commands-install / skills-install）单例约 50s，会超 60s 超时造成假失败；判定改动是否致失败须单独跑该文件。
- `.workbuddy/memory/` 被 git 跟踪；「工作区干净」检查要 `:(exclude).workbuddy`。
- 发布：`release.sh`（通道 A）；`npm publish` 无 `--force`；验收判据 = tarball 可直接下载 + 全新缓存 `npm pack`/`npm i` 通过（`--cache <新目录> --prefer-online`）。细节单源《docs/releases/发布操作指南.md》。
- Nexus 3.90.1 @ `http://192.168.103.96:8081`（旧 2.15.1 已退役，结论作废）。三仓 npm-hosted/proxy/group；认证 `npm login --auth-type=legacy`（30 天）或 Basic `_auth`（永不过期）。

## 资产类别：bundled-skills vs skills
- `assets/shared/bundled-skills/` = 附带第三方技能，不进 `polaris/` 命名空间、不改 `{{SKN_SPR}}`、不做 policies 注入。
- 判据：是 Polaris 工作流的一个阶段？是 → `assets/<lang>/skills/`；只是工具 → `bundled-skills/`。
- 拷贝走目录级任务 + `copyDirContents` 的 `shouldCopy` 白名单（勿改「拷完再删」，沙箱拦 `fs.rm`）。

## 安装与平台护栏（Windows / root / 伴生 CLI）
- 安装判据 = 全局目录可写，不是「是否 root」。`polaris-flow` 本体禁 `--prefix` 绕开；伴生 CLI（openspec/codegraph）用 `--prefix ~/.polaris/cli` = 有效（定位走 `resolveCliExecutable()` 绝对路径）。
- `polaris init` 拒绝 root（`evaluateRootGuard`，容器/CI 用 `POLARIS_ALLOW_ROOT=1`）。git 缺失只提示不阻断。
- `install.ps1` 三约束：调 `npm.cmd`（非 `npm`）；UTF-8 BOM + CRLF；bash 缺失只警告。探测可写性时目录不存在则向上找最近已存在祖先。MAX_PATH 无风险（161 < 260）。

## state.yaml 双层字段语义（2026-10-19）
- workflow.tdd_mode/build_mode/signals = 全局决策字段（技能写入）；runtime 同名字段 = 运行细节记录，两层并存。
- 顶层 `verify_mode` 保留且必须写入（与 runtime.verify.verify_mode 成对）。

## Shell 边界（2026-10-24，勿回退）
- 运行时已 100% node 化（`.mjs`），不再依赖 bash；凡运行时脚本写 `.mjs`，禁止新增运行时 `.sh`。
- 保留 `.sh`：`install.sh` / `devops/*.sh` / `test/shell/*.sh` 三类非运行时链。权威源已同步 `AGENTS.md`。
