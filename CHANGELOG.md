# Changelog

## What's Changed [0.24.0] - 2026-12-30

> 最后更新时间：2026-12-31 11:40

### 修改

- **coding 技能本体去重收口（核对清单 `docs/plans/2026-12-31-coding-skill-content-review.md` 全量落地，含 3 处语义修复）**: ① P0 语义修复——tasks Step 3 TDD 分叉写反对调（原「tweak 询问 / normal·strict 派生」改为与 HARD-GATE 档位表一致的「normal 询问 / strict·tweak 派生」；[tdd-policy.md](assets/zh/skills/coding/tasks/policies/tdd-policy.md) §1 的第 6 处矛盾副本「`normal` / `strict` 档：不询问」同步修正为「`strict` / `tweak` 档」）、design 退出条件 Outside Voice「ran / 用户跳过」旧口径改「强制执行」（与 HARD-GATE / 5.2 对齐）、design description 残句补全（补「从入口技能（strict）进入…仅 strict 档经 plan 出口决策后衔接」+ 负面清单）；② verify 去重——scoring.md / test-judgment.md / hv-signoff.md 逐字摘要全部删除（SKILL 只留指针与执行动作）、同一规则多副本收口单源（verify_mode / risk_level / 降级标注 / Step 16 / tweak 豁免 / build 不提交）、退出条件改指针式（硬阻断清单为执行校验单源）、恢复段删不变量复述、「排序依据」迁 `references/verification-ordering.md`（新增，manifest 目录级分发自动覆盖）、Step 15 与 build 的去重口径单源进 [code-review.md](assets/zh/skills/coding/verify/policies/code-review.md) §1 范围条（build Step 5 与 exit-checklist §1 改引用）、人工三角色迁 [hv-signoff.md](assets/zh/skills/coding/verify/policies/hv-signoff.md)、尾部「Constitution 注入点 D」小节删除（Step 6.1 + constitution-audit 已承载）；③ design 4.3 主动式上下文压缩重写——删除全部平台不可达的「存在可调用的原生压缩机制时触发」句（与 auto-transition「agent 没有压缩原语」唯一源对齐），压缩为非阻塞提示 2 行，配置键 `context-compression` → `context_compression`；④ intake / retro / ship 整段冗余删除——intake「与其他层的边界」整段（HARD-GATE + description 的第三份）、retro「入口口径」三条豁免的逐条论证压缩为事实行（保留安装测试锁定的「由用户直接调用」「不经 `intake`」字面）、ship「遵守的 Hard Stops」小节删除（H12 并回 HARD-GATE，避免唯一 H12 落点丢失）；⑤ plan / specify / tasks 正文去重——review_mode 询问禁令 SKILL 内 4 份 + policy 1 份收口为 HARD-GATE + 4.4 守卫、A/B → per_batch/after_all 映射 4 份收口（gate 缩为不变量、4.3 只留回显 + 暂停）、路径锚定长句上收 plan 标识约定「路径锚定」通则（4 处派发点改指针）、承接模型解释归 ship（specify 8.1 引注 / intake Step 1 注删 finish-child 细节）、specify tweak 路由 3 份删 1、「判档不重定工作位置」留 7.2、tasks 正文档位复述收敛为路由指针；⑥ build 小幅清理——4.A.2 删「方案 D3 命门」内部代号（契约锁定的「本批出口强校验」句保留）、Step 2「刻意不做」迁 [build-mode.md](assets/zh/skills/coding/build/policies/build-mode.md) §3、退出条件已是指针式不动。技能版本：verify 0.15→0.16、plan 0.13→0.14、design 0.7→0.8、tasks 0.13→0.14、specify 0.21→0.22、intake 0.15→0.16、retro 0.2→0.21、ship 0.12→0.13、build 0.12→0.13；两个契约测试 expectedVersions 同步（plan 0.14 / design 0.8 / tasks 0.14、build 0.13），步骤编号未动。coding 族 12 个 SKILL.md 本体 3395 → 3328 行。

- **manifest 升级为声明式 `{source, target, routes?}` schema，init/update 分发全部由 target 驱动（policies 精确分发落地）**: `assets/manifest.json` 的 `langContentDirs` / `sharedDirs` 从目录名字符串数组升级为 `{source, target, routes?}` 条目、新增 `sharedFiles`——target 是抽象目标路径，支持五种写法（[src/core/assets/manifest.ts](src/core/assets/manifest.ts) 新增 `parseDirTarget`，未知模式安装期抛错不兜底）：`skills`（技能树，nested/flat 布局感知）、`skills/polaris/<rest>`（插件根子路径）、`skills/{$SKILL$}/<sub>`（逐叶技能注入）、`agents` / `commands`（专用步骤 token，平台布局逻辑留在代码侧）、`$PROGRAM$`（目标由程序代码指定——hooks 注册与 trae-mcp 合并维持直读源文件，零管线改动）。目录条目可带 `routes`（每文件精确目标清单，`skills/<族>/<技能>` 剥前缀解析为实际技能根）：**列出的文件仅按 routes 发，未列出的按目录级 target 全量分发**（routes 是对默认全量分发的精确覆写），[skills.ts](src/core/platform/skills.ts) Step 0/1/2/3 的四处硬编码目录过滤（`['hooks','scorers','templates','scripts']` / `['adapters','templates']` / `dir==='skills'` / `dir==='policies'`）全部改为 target 推导。落地效果：policies 9 文件中 5 个按 routes 精确分发（constitution-audit→constitution+coding/verify；hard-stops→coding/build+testing/discovery；outside-voice→coding/design/plan/tasks；risk-signals→coding 的 build/intake/plan/ship/specify/verify；review-dispatch→coding/tasks），4 个通用协议（ask-question-react / auto-transition / decision-point / response-posture）不列入 routes 走全量分发，注入总量 320+ → 150（路由 14 + 全量 4×34，probe 两技能维持硬排除）；manifest 死声明顺手清理（`langFiles` 的 hooks.json / codegraph.json 语言根下根本不存在、`langContentDirs` 的 templates 语言包无此目录，hooks.json 迁入 `sharedFiles+$PROGRAM$`）。新增安装期校验 `validateManifestTargets`（target 可解析 / routes 仅限 `{$SKILL$}` 条目 / routes.source 存在 / routes.target 是真实叶技能）与第 5 类资产违规「技能引用了已路由但未发到本技能的注入文件」（并入 `findSkillAssetRefViolations`，无 routes 条目的全量分发文件天然豁免）；update 指纹 skills 类别纳入归一化 routes（仅改路由不改内容也触发重装）、类别成员按 target 种类推导（修复期间发现并修正 KINDS 误含 `skills-tree` 导致技能树文件双重计入、README/退役文件绕过跳过规则混入指纹的缺陷）、hooks 类别改由 `sharedFileAssets` 供源。清理 [layout.ts](src/core/assets/layout.ts) 死代码（`resolveInstallDest` / `isPackageCommonAsset` / `shouldSkipAsset` / `SKIP_PREFIXES` / `PACKAGE_COMMON_PREFIXES`，含 `skills/hard-stops.md` 特例映射，均无 src 调用方）。测试：install-layout 改写为 target 语法用例、manifest/skills-install/commands-install/update-fingerprint 按新 schema 适配并新增注入总数守恒（150）与 routes 命中 / 校验抛错 / 引用覆盖用例，全量 976 通过；落盘证据实测 zh/claude nested 注入分布与 en/trae 零注入。

## What's Changed [0.23.1] - 2026-12-30

> 最后更新时间：2026-12-30 17:35

### 修改

- **build Step 2 normal 档询问口径修正（`build_mode` 固定派发，其余选项合并一轮）**: normal 档 `build_mode` 不询问、直接取 `subagent_dispatch`（工作流唯一合法值，按 decision-point「说明原因后直接采用，不为它单独创建停顿点」）；原档位行「分两轮询问（2.3 是否要问取决于 2.1 的答案）」是 `build_mode` 仍在询问时代的陈旧措辞——2.1 既不询问，2.2 `review_mode` 与 2.3 `batch_dispatch` 互不依赖且均适用，按 decision-point「相邻且可同时回答的选择必须合并」**合并一轮**发出（2.2 展示选项 + 分级映射 + 单选确认；2.3 单选）。连带修正内容提取重构（build-mode.md / batch-execution.md 拆分）后的错位交叉引用：SKILL 2.2 语义引用 §2 → §3（原指向 batch_dispatch 节）、2.3 引用 §3 → §2（原指向 review_mode 节）、build-mode.md §4 两条续跑自引用（review_mode / batch_dispatch）同步换位；写入块「第 2 轮答案到齐后再写」→「答案到齐后再写」；「仅 normal 档询问 / 不得预写 build_mode」→「normal / strict 档涉及询问 / 不得预写对应字段（normal 档的 build_mode 为档位直接取值，不在此限）」。build SKILL 0.11 → 0.12。

- **build 新增任务级执行时间日志 `execution-log.md`（每条二级任务 N.M 的开始 / 完成记账）**: 既有「批次时间行」只记 `## N.` 组级时间，批内任务无独立开始 / 完成记录。现 build 执行时 implementer / inline 主代理另在 `openspec/changes/<task_id>/execution-log.md` 为每条二级任务（含 Documentation Sync 平铺项）维护一行 `| 任务 | 开始 | 完成 | 状态 |`——开始执行前写「开始 + in_progress」（续跑已有行沿用开始时间），全部子步骤勾完后原位更新补「完成 + done」，paused / errored 原位改状态列留痕；文件由 build 首次执行时创建（tasks 阶段不生成、plan / tasks 覆写不得预写，文件已存在 = build 已开始），时间戳一律 `date +%Y-%m-%dT%H:%M:%S%z` 现取。tasks.md 不动（批次时间行保留作组级 + 中断恢复信号，避免与 apply 的 checkbox 更新双写冲突）。落点：implementer-prompt.md 新增「任务时间日志」节并同步「边界」三处（越界任务日志行一并清理）；build SKILL Step 4 组级时间记录块追加任务级日志说明、4.A.2 越界纠正补日志行清理、4.B inline 新增第 5 步（原第 5 步顺延）；tasks-template 执行批次规则补 bullet、契约表 build 行补句。build SKILL 0.9 → 0.10。tasks-lint 不校验该文件（纯进度记账，同批次时间行）。

- **coding 工作流技能一致性修复——9 处链路断裂 / 规则冲突收口（核对清单 `docs/plans/2026-12-30-skill-optimize.md` 全量落地）**: ① verify 入口校验加「适用档」列——tweak 档整行豁免四件套检查（四件套由 ship Step 5.5 事后补齐），Step 5 意图验收同步做 tweak / skip_specs 档位适配（验收基线改 `intention.md`）；② ship 产物补齐源 `change-brief.md` → `intention.md`（change-brief 全仓无任何生成方，属旧版单体技能遗留；`artifact-backfill.md` 整文重写为 intention → 四件套 12 节映射，删除升档路径与「tweak 侧同名副本」说明，孤儿模板 `ship/templates/intention-template.md` 删除，`task-state-types.ts` / `state.example.yaml` 注释同步）；③ 重构准入统一为「M12 未就绪期间拒绝阻断」（requirement-admission 的 §二注 / §六步 5 / 成分清单 / 落盘规则 / §七.3 / §八 / §九 七处对齐 intake SKILL 的 block 口径，混合成分含重构项整单拒绝；§四 表头错行顺带修复）；④ tasks strict 档 TDD 统一为档位派生 `prefer_tdd`（HARD-GATE 档位表 / 禁令 / 续跑 / 退出条件 4 处，Step 3 档位表原为唯一正确处）；⑤ design 入口评审报告名 `plan-review-report.md` → `openspec-review-report.md`（原名全仓无产出方，该闸门永不命中）；⑥ skip_specs 合法路径贯通 design / tasks / verify 三入口闸门（读 `.openspec.yaml`）及 tasks 必读清单 / 5.1 覆盖表 / 主审 materials；⑦ ship 退出条件删除不存在的 Step 6.5 与交付摘要「发布物」行；⑧ retro 读 `.polaris/config.yaml` 的 `mode` → `kind`（verify 8.4 警告的对侧收口）；⑨ plan 模板末组标题「文档同步」→ `Documentation Sync`（tasks-lint 正则 `/Documentation Sync/i` 对中文标题必 FAIL）。
- **strict 档 Outside Voice 统一为强制执行（plan 5.3 口径为准）**: design 5.2（HARD-GATE / 5.2 / 5.3 消化）与 tasks 7.2（HARD-GATE / 档位分叉表 / 7.2 / 退出条件）删除「询问后可选」decision-point，改为不呈现跳过选项、宿主无独立 subagent → 阻断或用户显式降档；修订轮 OV 改为主审重跑后直接重派（首轮已强制运行，废除「仅当上一轮 OV 已运行」的条件分支）。
- **评审轮次上限统一到 `workflow.artifact_max_round`（state 模板缺省 5）**: design 5.3「最多 3 轮」、tasks 7.1 / Step 8「最多 3 轮 / 已达 3」改引配置；plan 5.2 文案与 `artifact-batch-generation.md` 回退默认 3 → 5（消除与 state 模板 / `task-state.ts` 默认 5 的双口径）。
- **plan complete-phase 双重落盘收口（单源转移表）**: Step 6 不再执行 `complete-phase`（原 6.2 无条件复跑带 `--next-phase` 会二次覆盖 `finished_at`，等于承认两张转移表）；`complete-phase` 统一在 6.2 按用户决策执行一次——A（深化）不带 `--next-phase` 由 `phasesForMode` 派生（`strict` 派生即 design），B（跳过深化）显式 `--next-phase tasks` 单点覆盖派生分歧；design Step 6 / tasks 9.1 / verify Step 17 的显式 `--next-phase` 同步删除（与派生值一致，纯冗余）。4.2 的 sed 片段补 `$INTENTION` 赋值（原变量全文未定义）。
- **ship 4.2 补主目录占用护栏 + `harness_sync_result` 口径统一**: 切分支前核对主仓当前分支是否为其它在途任务的现场（workflow.yaml 在途条目 `branch` 命中且该任务未用 worktree），命中阻断、不代切不 stash（对齐 specify 5.2，防并行任务现场被切走）；`harness_sync_result` 工作目录模式缺省值统一为 `none`（原 SKILL 模板枚举 / 字段说明 / 退出条件三种口径 `none` / `""` / `n/a` 并存）；TS 字段 `harness_sync` → `harness_sync_result` 对齐模板（12-30 改名轮的漏改存量：全仓 writer/reader 仅 `createDefaultTaskState` 缺省与 1 处单测，三方一致性校验此前对 skills 引用报失配）。
- **verify 工作根统一 `$WORK_DIR` 化（worktree 模式跑错仓收口）**: Step 1 入口加执行根声明；Step 2 git 登记（`rev-parse` / `status` / `diff` / `ls-files`）、Step 3 / Step 10 命令探测 `--repo-root`、8.2 metrics `mkdir` 全部由隐式 cwd / `$REPO_ROOT` 改 `$WORK_DIR`——worktree 模式下原本会探主仓命令、跑主仓代码、metrics 写错仓；8.2 JSON `mode` 字段补来源注释（= config 的 `kind`，非 state 的 `workflow.mode`）。
- **过期引用与编号漂移批量修正（恢复 / 续跑落点收口）**: plan 17 / 58 的 specify「Step 7.3 ②」→ Step 5（5.2–5.5；plan:60 原本就写对 5.5，自相矛盾）；tasks「plan Step 3.5」→ 4.5、「主审已在 6.1 阻断」→ 7.1、「不得标记 plan 完成」→ tasks、「Step 5 的任务定稿确认」→ 9.0；verify「specify 6.4.1 初判」→ 7.1（含共享 `risk-signals.md` §2、`complexity-review.md`、`implementation-complexity.md` ×2）、exit-check.md 悬空引用改写（`normal`/`tweak` 的 `policies/exit-check.md` 全仓不存在）、`templates/config.example.yaml` 坏相对引用改描述性说明（assets/zh 无 templates/ 目录）、「Step 1 已判 review_mode=off」→ build Step 2 派生；build「plan 已完成」口径 → tasks 已完成（HARD-GATE / :64 续跑 / :70 检查项 / TDD 标注归属 ×2——normal / strict 同样有 tasks 阶段）；specify「9 个节」→ 12 个 `##` 节（含 `lite-clarify.md`）、「回 4.1 改名零成本」理由改写（5.1 已 mv 目录 + 注册游标，改名非零成本；同名分支为重跑残留时可复用或删除重建）、Step 8 补 `#### 8.1 拆分子任务` 子标题（specify ×3 + intake ×1 的悬空引用转有效）、:56 悬空句补主语；intake 准入节号 §五 → §六（判定步骤 / 成分清单）、§七 → §八（拒绝）；`entry-tiering.md` 拆分预检 4.1 → 4.2；`config.example.yaml` 槽位步号 build / unit / contract / integration → verify Step 4 / 7 / 11 / 12、smoke 12 → 13；`state.example.yaml` 审查报告注释 `plan-review-report` → `openspec-review-report`、三处 OV 报告名按 plan / design / tasks 实名对齐、分级初判 5.4 → 7.1、`harness_sync_result` 枚举 `n/a` → `none`。
- **入口三件套与执行层 description 对齐准入设计（触发招揽与 Step 1 阻断互抵收口）**: tweak / normal / strict 的「禁止内联序列表」与正文内联完整序列自相矛盾消除——禁令改为「快照展示、禁止用于路由判定（唯一源 = 代码表 `phasesForMode`）」；tweak description 删「修小缺陷」（准入对缺陷修复一律拒绝并路由 debug 族）并补 debug 边界；normal「多模块协作的中等需求」定位与 entry-tiering 幅度轴（面 / 体 → critical → strict）冲突修正；strict「多模块但无需专项设计走 normal」反向矛盾修正；三档「intake 可据此跳过入口判档」→「intake 将按信号表复核（不跳过）、粗判更高预警、权威判档在 specify 出口」（与 intake Step 2 复核不跳过对齐）；执行层 7 技能（specify / plan / design / tasks / build / verify / ship）description 的「当用户要求 XX 时使用」→「由 intake 转交后执行本阶段；直接诉求经入口技能进入」。
- **两份 tasks-template 契约节标题去重复词**: 「## 与 plan / plan / lock / build 的契约」→「## 与 plan / tasks / build / verify 的契约」（按节内实际消费方行：plan / tasks / review-agent / build / verify）。

## What's Changed [0.23.0] - 2026-12-29

> 最后更新时间：2026-12-30 10:39

### 修改

- **ship 新增 Step 1.5 开始标记（状态写入前移）+ Step 2.5 脏检测改按 `$WORK_DIR`（修正 branch 模式漏检）**: ① 原 Step 5 才写 `status=in_progress` + `started_at`——中断在 lock 与合回之间时状态里无「ship 已开始」标记，恢复定位只能靠猜。现新增 **Step 1.5**（lock 之后、终验之前）写 `workflow.phase=ship` + `status=in_progress` + `started_at`，且**写主仓路径**（`--repo-root "$REPO_ROOT"`）而非 worktree 内权威 state——避免弄脏工作树卡住 4.2 第三步 `git worktree remove`；Step 5 收敛为仅 harness 域（`harness_sync` / `harness_archive_dir` / `git.worktree.status`），`workflow.phase` 移由 1.5 写。恢复判据随之增强：`in_progress` + `harness_sync` 是否已离开缺省 `none` 可区分「停在合回前（1.5–4.2）」与「停在归档询问（Step 5 之后）」。② Step 2.5 前置脏检测原写死 `git -C "$WORKTREE_PATH"`——branch（工作目录）模式下该变量为空，检测落空；改 `git -C "$WORK_DIR"`（worktree 模式 = worktree 根、branch 模式 = 主仓根），两种隔离模式统一。连带：HARD-GATE 的旧编号引用 Step 4.5 → 4.2；`coding-workflow-flows.md` ship mermaid 补 Step 1.5 节点、Step 5 内容同步收敛。ship 0.10 → 0.11。
- **ship 4.2 polaris-sync 步骤补「不可被 Step 2.5 worktree 提交替代」依据**（评审质疑后复核保留）: sync 的三条语义都是文件拷贝/合并，git 提交给不了——项目 `.gitignore` 忽略 `.polaris/` 时提交根本不带运行态；归档落点是 `archive/<task_id>/`（7.1 清理 tasks 档案后唯一存活的档案位，提交带进分支的是 `tasks/<task_id>/` 路径、会被 7.1 删除）；metrics 归集到主仓顶层、`overrides.log` 走追加合并。依据以注释落进 SKILL 4.2 第二步与设计文档，防后人误删。

- **ship 完结三标志状态机重构 + `ship.archive_*` 四字段改名全链路同步（模板枚举对齐，废除越界值 `delivered`）**: ship 完结标志明确定义为 ① 代码已提交到功能分支 ② harness 产物已合回主仓 ③ openspec 归档落定，`runtime.ship.status` 改按归档维度取模板枚举（`in_progress | completed | failed | skipped`，原 SKILL 写的 `delivered` 不在模板枚举内且全流程无写入点导致退出条件不可满足）。字段改名（模板先行，本次补齐全链路）：`archive_dir → harness_archive_dir`（harness 合回维度）、`archive → openspec_archive_result`、`archive_path → openspec_archive_path`、`archive_error → openspec_archive_error`（openspec 归档维度，result 与 status 成对同值）。写入链路重排：Step 5（合回后、归档前）写 `status=in_progress` + `started_at` + `harness_sync` + `harness_archive_dir`（原在此步的 `finished_at` 挪到归档终态、openspec 域预清空删除改由 Step 6 全权写入）；Step 6.2 归档成功写 `openspec_archive_result=archived` + path + `status=completed` + `finished_at`，失败写 `failed` + error + `status=failed`（openspec 目录原位，不阻断收尾）；6.3 B 暂不归档写 `deferred`（status 保持 in_progress）、C 跳过写 `skipped` + `status=skipped`；6.1 归档询问呈现条件由 `delivered` 改 `in_progress`；退出条件按三标志重构（①②③ 对应 Step 2.5 已处理 / `harness_sync` 落盘 / `openspec_archive_result` 四态已写入）。同步：`TaskRuntimeShipState` 类型与 `createDefaultTaskState` 缺省改名；`artifact-backfill.md` 失败处置文案同步；`coding-workflow-flows.md` ship mermaid 整段重画（消除脏检查/旧合回顺序/`':!.polaris'` 提交排除/`delivered` 等全部漂移，补完结三标志说明）；debug/testcase/prototype/prd 四通道模板的 `archive_dir` / `archive` / `archive_path` / `archive_error` / `archive_verified` 死字段删除（全仓无 writer/reader）。ship 0.9 → 0.10。
- **修复 state 三方一致性校验脚本 TS 路径错位（`check_state_yaml_three_way.py` 失效复位）**: 脚本仍读 4.5 拆分前的旧布局 `src/core/config/task-state.ts` / `config/task-state-types.ts`——文件已不存在，脚本在存在性检查处直接 exit 1（校验早已空转）。现指向实际位置 `src/core/runtime/tasks/task-state.ts` / `task-state-types.ts`，复位后基线全绿；本次字段改名由它兜底（SKILL 中 `runtime.ship.*` 引用与模板/TS 失配会被规则 6 抓出）。
- **修复 ship worktree 合回顺序缺陷与 worktree 移除后的断点接续（intake 悬空指针自愈）**: 原 4.2 顺序为「sync 合回 → 移除 worktree → 主目录切分支」，第三步 `git switch` 失败（主仓有会被切换覆盖的改动——sync 刚写入的 `.polaris/` 与功能分支已提交运行态重叠时必败）时 worktree 已移除，游标条目 `worktree_path` 成悬空指针：重进技能经 intake 读 `get-active-changes --format full`，`state_path` 按 worktree_path 单点解析必然读不到（`state_readable=false`、`skill=null`），intake 按「不得猜」规则阻断并让用户去「修 state.yaml」——而文件本身没坏，唯一存活的 state 是 sync 已合回主仓的 `.polaris/archive/<id>/state.yaml`，任务卡死无法接续。修复三层：① 顺序调整为「主目录切回功能分支 → sync 合回 → 移除 worktree」——switch 失败时 worktree 未动、游标与 state 完好，重进即自愈；sync 写入也不再阻碍 switch；② `buildDispatchRow`（core/hooks/workflow-entry.ts）新增悬空指针兜底：worktree_path 非空且 worktree 目录已不存在时按「主仓 tasks/<id>（Step 5 写出的副本）→ archive/<id>（sync 合回态）」回退，`state_path` 返回实际命中路径、`work_dir` 回落主仓根（state 顶层 work_dir 仍指已删 worktree，不可用）；判据是「worktree 目录不存在」而非「state 读不到」——worktree 还在但 state 缺失仍维持阻断（不许猜）；③ ship SKILL（0.8 → 0.9）输入节补 archive 合回态回退读取、恢复表补「worktree 已不在 ⇒ 直接进 Step 5」的接续路径（原只写「补 switch」即断头）、Step 2.5 选项 C 与 remove 失败文案同步（脏检查删除后防护只剩 `git worktree remove` 原生拒绝）；intake SKILL（0.14 → 0.15）的 state_readable=false 阻断文案补游标悬空说明。测试：workflow-entry.test.ts 补 3 组单测（tasks 副本命中 / archive 命中 / worktree 在但 state 缺失不回退）。
- **worktree 建树收尾在 worktree 内重建 CodeGraph 索引（`--local-only`），索引随树隔离、不回流主仓**: worktree 是独立工作树，主仓的 `.codegraph` 索引覆盖不到 worktree 里的文件，而此前建树后不在 worktree 内建索引——worktree 会话里 codegraph MCP / 检索全部空转。现 `worktree-create` 在建树与 state 写入收尾处调用新增的 `indexWorktreeCodegraph`（core/integrations/codegraph.ts）：`codegraph init --local-only -y`（cwd = worktree 根，`-y` 非交互、timeout 300s 与安装期 init 同构）。`--local-only` 是 codegraph 原生开关——其写出的 `.codegraph/.gitignore` 连自身一起忽略（临时仓实测：内层只留 `*` 一行，`git status` 对 `.codegraph/` 完全干净），即 worktree 内的索引产物天然进 gitignore，`git add -A` 与提交合并回主仓都不会把索引带回去；不改 worktree 根上的被跟踪 `.gitignore`（改了会留脏区，`isWorkingTreeDirtyAt` 按 `status --porcelain` 判脏会卡住后续 worktree 清理）。门控：主仓无 `.codegraph` 索引（项目未启用 CodeGraph）或 CLI 不可解析时跳过；跳过 / 失败不阻断建树结果，状态随 payload 新增的 `codegraph_index`（created / skipped / failed）透出，失败另经 stderr lines 给出 `codegraph init --local-only -y` 手动补建提示。测试：codegraph.test.ts 补门控 / 命令形态 / 失败透出 4 组单测，worktree-create.test.ts 补 mock 集成 3 组（正常透出 / 失败不阻断 / 静默跳过）。

## What's Changed [0.22.0] - 2026-12-29

> 最后更新时间：2026-12-29 13:25

### 修改

- **修复 cursor 平台 hooks 注册落错位置（`.cursor/settings.local.json` → Cursor 原生 `.cursor/hooks.json`），SessionStart 在 cursor 会话从未触发的根因收口**: 原按 claude-code 格式把 SessionStart 注册写进 `.cursor/settings.local.json`——该文件不在 Cursor 读取 hooks 的任何位置清单里（官方文档：Cursor 原生 hooks 只读项目级 `.cursor/hooks.json` 与用户级 `~/.cursor/hooks.json`；其 Claude 兼容导入也只认 `.claude/settings*.json`），导致多平台安装下 cursor 会话的 SessionStart **从不触发**：无注入，`.polaris/.cache/runtime-env` 与 `subagent-probe.json` 永远停留在最后一个有效触发宿主（如 trae-cn）写入的值，cursor 内 subagent / ask 工具等按平台探测全部取错平台 id（probe 报「SessionStart 注入的 trae-cn 与当前会话不一致，缓存未命中」）。现 cursor 平台 `hookFormat` 改 `'cursor'`、`hooksConfigFile` 保持 `'hooks.json'`（`hookFormat` 枚举去死成员 `'trae-cn'`、加 `'cursor'`），安装期把 Claude 分组模板经新增 `toCursorNativeHooks()` 转为 Cursor 原生扁平格式——事件名按官方 Hook Step Mapping 换为小驼峰（`SessionStart→sessionStart` / `UserPromptSubmit→beforeSubmitPrompt` / `Stop→stop` 等），丢弃分组级 `matcher`（Claude 的 source 过滤，Cursor 无此语义），条目扁平为 `{type, command}`；合并 / 卸载对应走 `mergeCursorNativeHooks()` 与扁平条目按 command 剔除，既有 `isManagedHookCommand()` 识别不变。落盘路径：project → `.cursor/hooks.json`、global → `~/.cursor/hooks.json`（global 的 command 仍为绝对路径）。隔离实验证实安装期占位替换与运行时注入链路原本就正确（`.cursor/skills/polaris/hooks/session-start.mjs` 占位替换为 `cursor`、模拟 SessionStart 注入 `PLATFORM_ID=cursor` 并覆写 runtime-env），唯一断点是宿主不执行该注册；本修复只动注册位置与格式。补 cursor 原生格式的路径解析、安装、合并去重、overwrite 覆盖与卸载共 5 组单测；`assets/zh/adapters/hook-registration.md` 落盘位置表与格式转换说明同步。
- **游标条目新增 `branch` 字段，specify 5.2 分支判定改「可采用分支清单」路由**: `.polaris/workflow.yaml` 各任务条目新增 `branch`（任务占用的工作分支：主仓模式 = 当前分支；worktree 模式 = 该 worktree 检出的源分支），specify 5.4 与 state 的 `git.branch` 同值落盘（`workflow-entry update-active --set branch`，新增 `entry_branch` 写后校验；normalize 保留该字段，历史条目缺省空串）。`specify-branch-precheck` 占用判据升级为两级——游标 coding 条目 `branch` 字段首选（state 读不到也能断言占用，收敛原 `ambiguous` 缺口），缺失回落该任务 state 的 `git.branch`；payload 删除 `cur_on_baseline` / `cur_is_feature`，新增 `adoptable_branches`（全部本地分支 − 基线/生产分支 − 被占用分支 − 已被链接 worktree 检出的分支；新增 `listLinkedWorktreeBranches`，主仓自身检出不计入——主仓当前分支必须仍可作为「在当前分支开发」候选）。specify 5.2 a 表重构为清单路由：占用护栏（`owner` 非空）与「清单为空」两种情形**不问**、静默默认新建 `<prefix><task_id>`（取消原「创建前确认」与 cur 在基线时的确认询问），清单非空走 decision-point 单选（`cur` 合格时在清单内标注「当前分支」；基线分支永不进清单）；采用非当前分支由 5.4 经既有 `git-branch-checkout` 切换主目录（脏区 / 切换被拒按 H12 阻断）。tweak 档主目录被占用的 H12 阻断保留。specify 0.19 → 0.20。

## What's Changed [0.21.0] - 2026-12-21

> 最后更新时间：2026-12-27 18:17

### 修改

- **`polaris init` 重复执行时 OpenSpec / Codegraph 不再无声重装（项目级兜底探测）**: 原 presence 判据只查「当前 scope + 选中平台」的 skills 目录——openspec 技能装在平台 A、这次选平台 B（或跨 scope 重装）时漏检并无声重跑 `openspec init`；codegraph 更因 `codegraph-` 前缀技能根本不存在（probe 的 `cli` 支在 skills-dir 探测里恒 false）而**从不询问**（安装层 `.codegraph` 幂等跳过对用户不可见）。现 `buildInstallPlans` 增加项目级兜底：openspec 走新增的 `openspecInstalledAnywhere(baseDir, scope)`（任一平台目录有 `openspec-*` 技能或安装根下有 `openspec/` 数据目录即视为已装），codegraph 走 `hasCodegraphProjectIndex(projectPath)`（与安装层幂等跳过同一判据）。交互模式触发既有的 overwrite/skip 询问，`--yes` 下自动 skip。
- **修复 openspec CLI 2.4.x 下 skills 落错目录（显式传 `--scope project`）**: openspec 2.4 新增 `--scope` 参数且**缺省把 skills 装到 `~/.agents/skills/`**（机器级共享，`[path]` 参数对 skills 失效）——polaris 未传该参数，project 范围 init 的 openspec 技能全部落进 home 全局目录，平台目录迁移（`relocateOpenSpecToPlatformDirs`）空跑、presence 探测持续 miss。现 `buildOpenSpecInitInvocation` 固定追加 `--scope project`（global 时 target=home，skills 落 `~/.trae/skills` 等平台原生目录，迁移链路恢复；不透传 global——`--scope global` 恰是 polaris 体系的盲区）；旧版 CLI 不认 `--scope` / `--profile` 时按 stderr 逐级降级重试（commander 一次只报第一个 unknown option，由单次 fallback 改为循环降级）。workflows 白名单补 openspec 2.4 新增的 `update`（消除 init 输出 "1 more workflow is available (update)" 提示）。已用 HOME/XDG 重定向的隔离环境实测复现与修复前后落盘对比。
- **修复 `polaris uninstall` 连带卸载 Superpowers 时挂死（npx 无 `--yes`、无超时）**: 原命令 `npx skills remove obra/superpowers` 三防全缺——sudo 下 HOME=/root 无 npx 缓存，npx 停在 "Ok to proceed? (y)" 等输入（现场下载 skills 包时更会无限等待，实测挂死在最后一步、后续 `~/.polaris` 清理不执行）；skills CLI 的删除确认未跳过；且缺 `-g` 时 remove 从 cwd 项目 scope 找技能，global 安装的技能删不到。现改为 `npx --yes skills remove obra/superpowers -g -y` + `timeout 300s`（与安装侧同构——安装侧注释早已写明 npx `--yes` 与 skills `-y`「两者缺一不可」；`-g` 对称安装侧 `skills add -g`，语义经 `skills remove --help` 实证），失败记入 `superpowers-failed` 事件给手动指引，不阻断后续清理。

- **state 模板缺省值统一改为 `none`（未落盘标记），代码骨架 / 出口校验 / init 补丁同步**: state.example.yaml 的枚举型键缺省值由真实值（`coding` / `business` / `normal` / `in_progress` / `inline` / `light` / `standard` 等）改为 `none`，使集成测试能区分「模板缺省」与「已被正确设置」；自由文本 / 路径类键保留空串；`task_splitting.parent_task_id` 哨兵值由 `'none'` 改回空串（空 = 无父）。代码同步：`createDefaultTaskState` 逐键对齐模板（`mode` 类型放宽为 `WorkflowMode | 'none'`）；complete-phase **出口完整性校验把 `none` 视为未落盘**（模板缺省不再把漏写伪装成已设值）；coding init 补丁删除 `'requirement.requirement_type': 'business'` 预填（性质由 task-entry `--requirement-type` 单点落盘）、`parent_task_id` 补丁改空串；`finish-child` 以空串判无父（存量 `'none'` 兼容按无父跳过）。技能同步：specify Step 3 / plan `RequirementType` 与分级三字段兜底、requirement-admission 的「缺省 business」表述改为「缺省 none，由 `--requirement-type` 落盘」。
- **需求性质随建任务一次落盘（`task-entry --requirement-type`），阶段出口新增完整性硬校验**: 三处「判定已做、落盘被跳过」的静默缺口收口 —— ① intake 判出 technical 却漏跑独立的 `requirement.requirement_type=technical` set 命令（任务落成缺省 business，specify 按错误性质澄清）；② specify 5.4.1 分级初判三字段（`requirement.complexity_level` / `risk_level` / `current_tier`）漏写；③ plan Step 4.3 用户选定审查模式后漏写 `workflow.artifact_review_mode`。修法：①性质落盘并入 `task-entry --create`（新必带参数 `--requirement-type <business|technical>`，缺失或非法值 exit 3 拒绝建任务，payload 带 `requirement_type`；intake 3.2.1 独立 set 命令删除）；②③新增 complete-phase **出口完整性校验**（`task-state-entry`，与 phase 写入校验 G3 同族）—— coding `specify` 出口核对分级三字段非空、`plan` 出口核对 `artifact_review_mode ∈ per_batch|after_all`，缺失/非法即 exit 3 阻断并列出缺失字段，阶段不得推进。连带：state 模板与默认骨架的 `artifact_review_mode` 由 `per_batch` 改为空串（预填缺省值会把「漏跑 4.3」伪装成已选模式；plan 4.4 入口加「为空 ⇒ 回 4.3，禁止按缺省兜底」）。intake 0.13 → 0.14、plan 0.11 → 0.12。
- **隔离决策随 `worktree-create` 一次落盘，specify 5.5.2 删除 worktree 模式手工补写**: 此前 worktree 模式的 `git.isolation` / `runtime.plan.worktree_decision=created` 依赖 specify 5.5.2 c 的手工 `task-state-entry set --repo-root "$target_path"` 补写——写错 repo-root 会静默在主仓新建空壳目录（exit 0 看似成功），漏跑则 worktree 内 state.yaml 缺隔离结论（`work_dir` 同理依赖该命令链）。现 `worktree-create` 在既有 `git.worktree:` 块的同一次 RMW 写入里落全隔离决策（`git.isolation=worktree` / `work_dir=<target_path>` / `runtime.plan.worktree_decision=created`），specify 5.5.2 c 收敛为**仅工作目录模式**写入（`git.isolation=branch` / `git.worktree.created_by_polaris_flow=false` / `git.worktree.status=main` / `runtime.plan.worktree_decision=declined` / `work_dir=$REPO_ROOT`），并删除易错的 `--repo-root "$target_path"` 手工环节与对应写后校验。debug 通道在建树时任务 state 尚不存在（task-init 在建树之后），写入块整体跳过、行为不变。恢复路径同步：worktree 已建成 = b-2 完成、无需 c 补写。specify 0.17 → 0.18；worktree-create 单测补三项落盘断言。
- **install.sh / install.ps1 前置 root/管理员门禁，非 root 一律提示并退出**: 原脚本按「全局目录可写性」放行——macOS / nvm 环境普通用户也能装，但介质部署的目标语义是「管理员装一次、所有用户共用」，用户级安装会让 `polaris update` 升级自身失败。现两脚本在环境校验前统一检测：install.sh 非-root（`id -u != 0`）直接退出并说明原因与 sudo 分工（装本体用 root、init 用普通用户）；install.ps1 非管理员（`Test-Admin`，函数已在脚本前部定义）同样退出。`--help` 不受门禁影响。连带修正 root 门禁后「全局目录不可写」分支的提示（原「用 root 重跑」对已是 root 的执行者自相矛盾，改为指认属主异常 / NFS root_squash）。已实测非 root 执行 exit 1 与提示输出。
- **sudo 安装离线包组件改种共享目录，装完当前用户 home 立即出现 ~/.polaris**: 原 `polaris-preseed.cjs` 按执行者 HOME 预种——`sudo bash install.sh`（管理员装一次所有用户共用）时 os.homedir() 解析到 root 的家（/var/root 或 /root，权限 700），组件种进去普通用户既看不到也无权读取，离线 init 的本地保底通道全空，当前用户 home 下也没有任何 .polaris 痕迹。现 root 安装组件与 install: 配置写共享目录 `/usr/local/share/polaris`（`POLARIS_SYSTEM_DIR` 可覆盖；Windows 管理员与否都能写自己的 USERPROFILE，不共享）；并通过 `SUDO_USER` 解析**原始安装用户**（家目录从 /etc/passwd 读取——`os.userInfo()` 的签名是 `os.userInfo([options])`，不支持按用户名查询、sudo 下返回的恰是 root（homedir=/root），第一版据此把用户级配置错写进了 /root/.polaris；passwd 查不到 SUDO_USER 时跳过用户级写入而非落 root 家），装完即在其 home 写 `~/.polaris/polaris.yaml`（local-paths 指共享组件）并 chown 归还属主——用户级配置只落真实使用者。运行时 `resolveInstallChannelConfig` 新增第四层系统级兜底——用户级完全没有 install 配置时读 `<共享目录>/polaris.yaml`，用户一旦自己配置任何一项则整体接管。同时 preseed 的 local-paths 补登记介质 `bundled-skills/` 下有 SKILL.md 的附带技能（archify / diagram-design），修掉离线 init 中附带技能因 GitHub 不可达而失败的问题。已实测：管理员共享预种后，home 完全空白的普通用户离线 init 六组件全部 installed（openspec 2.4.2 / codegraph 1.6.7 / superpowers / archify 3.2.0 / diagram-design 钉值落 install-state）；SUDO_USER 场景由 POLARIS_PRESEED_SUDO_HOME 注入单测覆盖（真实 sudo 需密码，机器验证留给安装时）。补 channels 2 个、preseed 1 个单测。
- **新增纯离线安装包构建（`devops/package.sh --full-offline`），产物不依赖 Nexus**: 原离线包不是纯离线件——polaris 本体由 install.sh 从 Nexus `npm install -g`、openspec 的 13 个传递依赖与 codegraph 的平台二进制在安装端实时查 registry。现 `--full-offline` 把三件 npm 包全部自包含化：本仓库先 `pnpm install`（缺失时）+ `devops/build.js` 构建、`npm pack` 出本体 tgz，再经新增的 `devops/bundle-deps.mjs`（解包 → 删 root devDependencies/peerDependencies → `npm install --omit=dev --ignore-scripts` 物化闭包 → package.json 写 `bundledDependencies` = dependencies ∪ optionalDependencies ∩ 物理安装 → 重打包 → tarball 断言全部 bundled 依赖在包内）逐个处理 polaris-flow / openspec / codegraph；安装端 install.sh / install.ps1 检测到 `components/polaris-flow-*.tgz` 改走本地 tgz + `--offline --no-audit --no-fund` 安装，config.ini 的 `POLARIS_NPM_REGISTRY` 键存在但留空即为纯离线标记（install 脚本置空 registry、不写 `~/.npmrc`、不提示 Nexus 预装），bundle-manifest.json 加 `mode: full-offline` 与 `type: tgz-bundled` 标注；产物落 `releases/pre/pre-<版本>-<日期>/`（预发布介质，与正式发版的 `releases/release-…` 分目录），`--out` 可覆盖。`dev.sh` 菜单新增 11 号入口。已实测：死端口 registry 模拟断网，polaris 本体 / openspec / codegraph 自包含 tgz 安装运行成功、audit 失败非致命，离线 init 全链路（openspec 2.4.2 / codegraph 1.6.7 真实版本落 install-state、superpowers 与附带技能本地导入）闭环。限制：codegraph 平台二进制为 optionalDependencies 且单平台 ~300MB，只打打包机当前平台，异平台 init 按 recommended 级降级不失败。
- **本地 tgz 安装通道强制 `--offline`（`buildLocalInstallArgs`），修复死 registry 下的安装超时**: 原 `installCliFromLocalDir` 对 tgz 与目录统一跑 `npm i -g <target>`——bundled tgz 里未 bundle 的 optionalDependencies（codegraph 的 5 个异平台二进制）会被 npm 逐个查询 registry，registry 不可达时 fetch 重试把安装硬拖到 7 分钟（实测），远超 180s spawn 超时 → 本地保底通道反而装不上。现 tgz 形态追加 `--offline --no-audit --no-fund`（bundled 闭包零网络即可装齐，peerOptional 缺失按 optional 语义容忍）；目录形态（git 镜像 clone / 本地 build 源码）依赖闭包不在包内，保留在线安装不变。补 2 个单测（tgz 追加离线标志 / 目录不追加）。
- **git 分支模型快照落盘 state.yaml（`git:` 块），任务生命周期内冻结**: 原模式判定实时读配置——任务中途启用 git-flow 会在途任务跟着切换（基线/前缀漂移）。现建任务时由 task-entry 探测一次并写入 `git.branch_mode`（`flow` = 已启用 git-flow / `bare` = 简单分支模式）与 `git.main_branch`（flow = `gitflow.branch.master` 配置值；bare = 探测到的 main/master，空仓留空），**在途任务不随后续启用 / 失效 git-flow 切换**，新建任务才采用新模型。消费端：specify 4.2 a-0 与 5.5.2 b-1 的基线分支 / 前缀改按冻结快照取值（存量任务缺省回落实时探测；bare 的 `main_branch` 为空时回落实时主干探测）；**启动时为 flow、过程中 `gitflow.*` 配置失效 ⇒ 按 H12 阻断提示**（不得静默回落主干建错分支）；ship 收尾合并提示改按冻结模式读取。同步：`TaskState` 类型新增 `TaskGitState`、state 模板新增 `git:` 块（三方一致性通过）。裁定记录见 `docs/plans/2026-12-21-git-flow-optional.md` §7（Q4–Q8）。
- **git 分支模型快照落盘 state.yaml（`git:` 块），任务生命周期内冻结**: 原模式判定实时读配置——任务中途启用 git-flow 会在途任务跟着切换（基线/前缀漂移）。现建任务时由 task-entry 探测一次并写入 `git.branch_mode`（`flow` = 已启用 git-flow / `bare` = 简单分支模式）与 `git.main_branch`（flow = `gitflow.branch.master` 配置值；bare = 探测到的 main/master，空仓留空），**在途任务不随后续启用 / 失效 git-flow 切换**，新建任务才采用新模型。消费端：specify 4.2 a-0 与 5.5.2 b-1 的基线分支 / 前缀改按冻结快照取值（存量任务缺省回落实时探测；bare 的 `main_branch` 为空时回落实时主干探测）；**启动时为 flow、过程中 `gitflow.*` 配置失效 ⇒ 按 H12 阻断提示**（不得静默回落主干建错分支）；ship 收尾合并提示改按冻结模式读取。同步：`TaskState` 类型新增 `TaskGitState`、state 模板新增 `git:` 块（三方一致性通过）。裁定记录见 `docs/plans/2026-12-21-git-flow-optional.md` §7（Q4–Q8）。
- **`polaris init` 全场景代建 git 仓 + git-flow 提示强调多分支并行**: 原 global 范围不代建仓（可能只读探测跳过提示）。现目标目录未纳入 git 时**一律 `git init`**（主干名交互二选一 / `--yes` 取 main，嵌套仓库仍视为已托管），提示条件「已纳入 git」对全范围适用；`gitFlowHint` 文案强调「初始化 git flow 以获得多分支并行开发能力」。`initGitIfMissing` 去 scope 参数，单测更新（global+非 git → 代建 main）。intake 0.12 → 0.13、specify 0.16 → 0.17、ship 0.7 → 0.8。

- **global 范围的 `polaris init` 同样提示 git-flow 初始化（可选）**: 原 `initGitIfMissing` 对非 project 范围一律返回 `skipped`，git-flow 提示（`gitFlowHint`）只在 project 范围出现，global 场景执行 init 完全看不到该提醒。现改为：global 范围对目标目录做**只读探测**——已是 git 仓库时报 `existing` 并照常给出「可选 git flow init」提示（不代建仓、不询问主干名，global 装的是框架本体，与具体项目 git 无关）；目录尚非 git 仓库时无从谈分支模型，维持 `skipped` 不提示。project 范围的代建行为不变。`initGitIfMissing` 导出并补 4 个单测（global+git 仓 → existing 零输出 / global+非 git → skipped 不建 `.git` / project+git 仓 → existing / project+非 git+`--yes` → 代建 main）。

- **git-flow 可选化：未初始化项目以「简单分支模式」跑通全链路**: 原把「已执行 `git flow init`」作为 coding 链路硬准入（task-entry exit 3、feature-branch-create 直接失败），未初始化项目完全无法跑工作流。现改为两种分支模式：已初始化（`gitflow.branch.master` / `gitflow.branch.develop` 配置键齐全）行为零变化（功能分支起点 develop、前缀读 `gitflow.prefix.feature`）；未初始化走**简单分支模式**——功能分支 `feature/<task_id>`、起点一律主干（模式判定只认 `gitflow.*` 配置键，仓库里即使存在名为 develop 的分支也不作基线）。运行时：`GitFlow` 新增 `resolveBaseBranch()` 单点解析（配置 develop > 主干 > null），`createFeatureBranch` 未初始化不再失败（payload 增 `flow_mode: 'gitflow' | 'simple'`，`develop` 字段两种模式都填实际起点，消费方无需分支判断），`snapshot()` 增 `base_branch` 字段；`task-entry` 删 git-flow 准入块（`.git` 检查保留）。技能：intake 删「git flow init 阻断」条目，改为照常建任务 + 按 `git-workspace-status` 的 `gitflow_initialized` 提示一次「建议 git flow init（可选）」不阻断；specify 4.2 的 `$DEVELOP` 泛化为基线分支 `$BASE`（读 `git-workspace-status` 的 `base_branch`，替代手拼 git config 链）、5.5.2 b-1「切回 develop」泛化为「切回基线分支 `$BASE`」、b-2 建 worktree 改为**显式传 `--branch`**（值 = state 记录的 `worktree.branch` 字面量——不再依赖脚本按当前配置现算缺省名，中途启用 git-flow 前缀变化后存量任务仍能对上已建分支）；ship 收尾合并提示按 `gitflow_initialized` 条件化（git-flow 项目 → `git flow feature finish`；简单模式 → 只说「自行合并」不给出具体命令，与 ship「不做分支管理」口径一致）；H9 措辞同步泛化。周边：init 的 `gitFlowHint` 改可选措辞（未启用将走简单分支模式）、verify-prep 删「不做的话 task-entry 会 exit 3」过期待办、README(-zh) 与 `docs/design/coding-workflow-flows.md` 同步「git-flow 可选」表述。测试：`resolveBaseBranch` 优先级（配置 develop > 本地 main > null）、简单模式建分支（基于主干且不受同名 develop 分支干扰）、未初始化建任务、切换场景两例（未初始化建 `feature/x` 后中途启用 git-flow：snapshot 翻转、存量分支名字与指向不动；存量分支 + 新前缀下显式 `--branch` 建 worktree 成功）。intake 0.11 → 0.12、specify 0.15 → 0.16、ship 0.6 → 0.7。

### 测试

- **update 测试补版本横幅 mock，消除离线环境的超时 flake**: 人类可读模式的 `runUpdate` 开头会跑 `printVersionInfo → checkForUpdate`，对默认 registry 真实执行 `npm view`（`execFileSync` 内部 15s 超时、**同步阻塞事件循环**）——该调用与被测行为无关且此前未被 mock，registry 不可达的环境（离线 / 沙箱）里用例堵满 15s 后才触发 vitest 的 5s 超时（报 `Test timed out in 5000ms`，实测耗时 15018ms）；json 模式的孪生用例不走横幅所以恒快。update.test.ts 按既有 partial-mock 模式补 `vi.mock('core/deps/version.js')`（`importOriginal` 保留 `getCurrentVersion` / `PACKAGE_NAME`），`printVersionInfo` 换成免网络的横幅输出（`checked=false`），10 个用例全绿、文件总耗时 17s → 2.6s。

## What's Changed [0.20.0] - 2026-12-21

> 最后更新时间：2026-12-21 20:19

### 修改

- **state.yaml 档位变更留痕收敛为 `workflow.mode_change`，新增 `workflow.started_at`**: 原 `workflow.downgrade_reason` / `downgrade_target` / `upgrade_reason` / `upgrade_target` 四个扁平字段删除，替换为嵌套子块 `mode_change: { before, after, reason }`——specify 5.5.1 出口判档时与 `workflow.status=<upgraded|downgraded>` 成组写入，统一只记**最后一跳**（升、降不再并存两份记录，语义收窄由结构决定，旧写法无迁移价值）。`workflow` 容器新增 `started_at`，由 init 落 state 时与 `runtime.specify.started_at` 同刻写入（此前 workflow 只有 `finished_at` 无开始时间）。同步：`TaskWorkflowState` 类型与 `WORKFLOW_CHANNEL_FIELDS` 通道折叠表、state 模板、specify 技能判档命令、三方一致性校验（放行 `workflow.mode_change.{before,after,reason}` 两段引用）；补/改 task-state 单测（默认骨架断言 `mode_change` / `started_at`，旧嵌套段 `runtime.tweak.mode_change` 折古断言改用新结构）。
- **state.yaml 新增顶层 `work_dir`，任务工作根收敛为单一来源**: 此前工作根要从 `state.yaml: isolation` / 交接 `worktree_path` / SessionStart `$WORK_DIRS` 多处各自推导。现 state.yaml 顶层新增 `work_dir`（供技能使用的工作目录），两个单点写入方——worktree 模式由 `worktree-create` 写 `worktree` 块的同一次写入落 `work_dir=<target_path>`（finalize/rename-active 不重命名 worktree 目录，该值终局有效）；工作目录模式由 specify 5.5.2 c 落 `work_dir=$REPO_ROOT`。init 不写该字段（draft 阶段 change_id 未定）。消费端全量切换：SessionStart `$WORK_DIRS` 推导改为首选 state.yaml `work_dir`（为空回退游标 `worktree_path`，仍空回主仓根，快照说明同步）；subagent-dispatch「路径锚定规则」类 B 锚定根改锚 `work_dir`（为空回退旧推导），dispatch-execute 通用约定第 9 条同步；plan Step 2 声明 `$WORK_ROOT` 唯一来源 = `work_dir`（回退推导表保留，并与 `isolation` 交叉校验）；tasks / design / build / verify / artifact-batch-generation 与六个 agent 定义（tasks-review / openspec-artifact-review / detailed-design-review / openspec-artifact-generate）的工作根推导句全部改为「= state.yaml `work_dir`；为空回退旧推导」。
- **state.yaml 新增顶层 `enable_deep_design`，plan 深化设计决策落痕**: 此前「是否选择深化设计」只能从 `runtime.design.status`（执行态）反推，用户决策无独立记录。现顶层新增 `enable_deep_design`（默认 false），plan Step 6.2 A 支写 `true`、B 支写 `false`；消费端维持 `runtime.design.status` 判断不变（本字段仅作决策记录，不替换执行态）。
- **config.yaml 工作树容器键收敛到 `layout.worktree-dir`**: 顶层旧 `worktree-dir` 键删除，`layout.worktree` 改名 `layout.worktree-dir`（此前两键并存，`layout` 段无任何读取方）。同步：`generatePolarisConfig` 写入点（删顶层 `doc.set('worktree-dir')`）、`ProjectPolarisConfig` 类型（新增 `PolarisLayoutConfig` 声明 `layout` 段，删顶层 `worktree_dir`）、`createDefaultProjectPolarisConfig` / `writeProjectPolarisConfigIfMissing` 去 `worktree_dir` 参数、task init 补丁变量改读 `config?.layout?.worktree_dir`（缺省回落 `getWorktreeRoot`）；config 模板顺带清掉编辑残留的重复 `main-repo-root` 段。generate / init / polaris-config 三组单测断言同步（顶层键断 `undefined`，layout 键断新名）。

### 移除

- **debug-state.example.yaml 删除顶层 `worktree-dir`**: 该键全链路无人读无人写（debug 通道的 worktree 信息收在 `worktree:` 块），按不留兼容原则删除。

## What's Changed [0.19.0] - 2026-12-21

> 最后更新时间：2026-12-21 16:51

### 修改

- **coding 工作流 design / tasks 的 Outside Voice 改为按档位 + 复杂度选择**: 原 design / tasks 阶段在主审后统一「询问后可选」的 OV（`openspec-ov-review-agent`），对 `normal` 档也执行，与实际复杂度脱节、放大「反复评审」。现改为按档位分流——`tasks` Step 7.2 OV 新增档位表：`tweak` 本档豁免、`normal` **不执行**（不问不派发）、`strict` **询问后可选**（按复杂度建议 → decision-point A 启动 / B 跳过）；`design` Step 5.2 OV 保持「询问后可选」（design 仅 `strict` 档存在，天然 strict 可选）。`plan` Step 5.3 OV 档位表不变（`tweak` 不跑 / `normal` 询问 / `strict` 必须）。主审（plan / design / tasks 三个 review agent）全保留。同步：tasks HARD-GATE 档位分叉表拆分「独立主审」与「Outside Voice」两行、退出条件与恢复清单标注 OV 仅 `strict` 档；`docs/design/coding-workflow-flows.md` 的 tasks 档位差异表同步「OV 询问后可选」。tasks 技能 version 0.9 → 0.10。

- **coding 族评审职责落点归位——哪个阶段产出的产物，评审规则就放在该阶段**: 原 tasks 主审（`tasks-review-agent`）经 four-section-review 同时评审架构（Section 1）、代码质量（Section 2）、性能（Section 4）——评的是**方案质量**而非**计划质量**，落点错位，且靠 `design_status` 运行时条件开关，同一评审 agent 的标准随运行时分叉。现规则整体迁移：`detailed-design-review-agent` 新增 **S6 方案质量维**（架构边界/耦合/单点、生产失败场景、DRY/过度工程、N+1/缓存/热点、分发架构；无性能触及时整维 N/A；Verdict 硬约束同步：S6 FAIL → APPROVE_WITH_CONCERNS 档），前置失败口径「五维」→「六维」；tasks 主审收口为计划质量（范围挑战 / 覆盖一致性 / 可执行性 / 批次拓扑 / TDD 标注 / 测试评审），删 S6 性能维与报告 Section 1/2/4 节，报告结构收口为 S0–S5，输入契约不再需要 `design_status`，`detailed-design.md` 转为「有则必审、缺失不 BLOCKED」。跳过深化的代价在 plan 6.1 B 分支显式声明：「跳过深化 ⇒ 本变更不做方案质量主审（高层方案已由 plan 主审 D4/U1 评审）」。plan SKILL version 0.10 → 0.11、tasks SKILL version 0.11 → 0.12，契约测试 `expectedVersions` 同步。

- **OV 评审改增量模式：修订轮只核修订点，不再整份重新挑战**: 原主审因修订重跑后再派 OV 时整份重新盲审，与「修订点通常有限」的实际不成比例，放大多轮重复。现 `openspec-ov-review-agent` 输入契约新增 `RevisionScope`（修订点清单，仅修订轮注入）——增量模式下 challenger 只做两件事：逐条核对修订点是否引入新问题、波及检查（修订是否使此前已确认部分失效）；findings 只报这两类，首轮（无 `RevisionScope`）仍完整五类盲区挑战。修订轮 OV 是否重跑改为按「档位表 + 上一轮是否已运行」裁定：上一轮未运行（首轮跳过 / 档位未执行）→ 修订轮不补问；已运行 → 走增量模式。`outside-voice.md` 协议（OV-3 增量条款、OV-4 报告路径改为以各阶段 SKILL 为唯一来源不复制拼写、消化步骤 3）与 plan / design / tasks 三技能派发块同步。

- **OV 主审 `NEEDS_CONTEXT` 分流：材料不足回填重派，不改产物不重跑**: 主审报告 `NEEDS_CONTEXT` 时不再视为需要改产物——按「材料漏带」处理，主代理核对派发 materials 补齐后原样重派（不改产物、不重跑 lint），与 BLOCKED（产物缺陷）的处置分开。

- **tasks 主审新增批次拓扑评审关口（S2.6/S2.7）**: 补上批次维度无评审关口的缺口——批次按依赖分层且无环（Consumes 为空 → 最早批）、混合 change 技术项独占最早批且被业务任务显式引用、单批顶层任务 ≤ 8、TDD 任务的用例清单与五步子任务整体归批不跨批。writer 侧同步：tasks 6.1 自审增第 6 项批次自检、模板新增「### 7. 执行批次与分批边界」节、plan 粗骨架模板补「单批 ≤8」强制规则（lint 对粗骨架 / 细计划两态同判）。

- **机械终检新增 spec 级结构判据**: 原清单无任何 spec 级判据。现新增两条机械判——场景头必须恰 4 个 `#`（官方明示 3 个 `#` 会静默丢失场景）、Requirement 数 ≤ Scenario 数；`## Purpose` 存在时查非空非占位（缺失不判 FAIL）。SHALL/MUST 与 WHEN/THEN 措辞随 `requirement_type` / 语言变化，不做机械判、归语义主审。plan 主审同步增判据：Open Questions 中影响 spec / 方案 / 拆解的问题必须已解决而非留白（D8 未决问题闭环）。顺带修复速览块模板 13 行与 plan SKILL 校验「共 14 行」的 off-by-one。

### 移除

- **删除 `tasks/policies/four-section-review.md`（「四节」名不副实）**: 原 Section 3（测试评审）方法论与 `test-review-methodology.md` 完整重复（7 步精简版 / 回归铁律 / 分类语言单源 / 单一产物原则在后者均有完整版），纯删除；Section 1/2/4 已迁 design 阶段 S6（见修改条）。连带命名与引用清理：评审报告更名 `tasks-review-report.md`、「由 plan skill 消化」→「tasks skill 消化」、报告节名去「Section N」编号锚、T3「细化归属 Plan 阶段」→「细化归属 tasks 阶段」。

### 测试

- **tasks-lint 新增批次机判与正反例**: lint 新增「批次编号连续」「单批顶层任务 ≤8」两条机判（无 `## N.` 数字组头的文档自动跳过，兼容旧格式与 plan 模板样例），补 4 个批次判据正反例；`coding-review-output-contract` 契约测试同步 plan 0.11 / tasks 0.12。

## What's Changed [0.18.1] - 2026-12-18

> 最后更新时间：2026-12-21 10:33

### 新增

- **SessionStart 注入新增 `WORK_DIRS`（worktree 感知的任务工作目录映射）**: 此前各技能要自行从 `state.yaml: isolation` / 交接 `worktree_path` 推导工作根（`$WORK_ROOT`），推导逻辑分散且易与 `$REPO_ROOT` 混用错位。现 SessionStart 读主仓 `.polaris/workflow.yaml` 游标，对**每个在途任务**（全部 kind）独立推导工作根，注入 JSON 映射 `WORK_DIRS={"<task_id>": "<工作根>"}`——任务启用 worktree（游标 `worktree_path` 非空）→ 其 worktree 根；未启用 → 主仓根；游标读取失败 → 空 map（非致命）。经 additionalContext / env / CLAUDE_ENV_FILE / `.polaris/.cache/runtime-env` 四渠道注入，并附使用说明——快照仅代表启动时刻，任务交接的 `worktree_path` 与 `state.yaml: isolation` 仍是唯一真相，冲突以任务为准；技能按 `task_id` 查表取得类 B 锚定根（openspec / .polaris 读写根）。补 `resolveSessionWorkDirs` 4 个单测（无游标空 map / worktree 与主仓任务混合 / 跨 kind 收集 / 解析失败空 map）与注入映射断言。
- **`polaris init` 为 Trae 补齐 CodeGraph 使能两件套（MCP 合并 + AGENTS.md 规则）**: Trae 不被 CodeGraph 自带 installer 支持，项目级 MCP 配置此前从未真正写入（见 Fixed）。现 project 范围的 init 自动完成两步：① 遍历 `assets/shared/mcps/*.json`，把全部 mcpServers 声明合并进项目根 `.trae/mcp.json`（同名 server 以资产模板覆盖、其余既有条目保留、目标不存在则新建；仅选中 trae / trae-cn 时执行）；② 确保项目根 AGENTS.md 含代码检索规则——项目没有 AGENTS.md 时**不再询问、直接创建**，已有则在末尾追加 `assets/shared/context/CODE_GRAPH_RULE.md` 内容，幂等（已含规则则跳过，重跑 init 不重复追加）。两步均不依赖 codegraph 安装结果——规则自带「工具不可用则回退常规检索」条款，未装成也无死引用。
- **state.yaml 三方一致性校验接入 CI**: `scripts/check_state_yaml_three_way.py`（state 模板 vs `TaskState` TypeScript 类型 vs 技能 `runtime.*` / `workflow.*` 引用的字段集合校验）此前只能手动运行、未挂任何自动化，且已处于失配状态无人察觉。现 CI 在 Format check 与 Test 之间新增 "State consistency check" 步骤，任何一方漂移直接红灯。
- **build 阶段为任务组落「批次时间」到 tasks.md**: 此前 tasks.md 只有 checkbox 进度，看不出每个 `## N.` 批次何时开工、何时收工。现 build 执行时由 implementer（单批 / 逐批派发均适用，职责写入 `implementer-prompt.md`）或 inline 主代理（4.B 同口径）在每个组标题行下维护一行 `> 批次时间：开始 <时间戳> · 完成 <时间戳>`——开始时刻取该组第一个 task 动工前、完成时刻取该组全部 checkbox 勾完，时间一律 `date +%Y-%m-%dT%H:%M:%S%z` 实取、禁止自造；续跑沿用既有行不重复插入，出口校验纠正越界时同步移除受影响组的「完成」段。这是 implementer 在 tasks.md 上唯一允许的额外写入（checkbox 之外）；tasks-lint 与 Dashboard 的 checkbox 统计不受影响，tasks 模板同步声明 plan / tasks 阶段不得预写该行。

### 修改

- **`polaris init` 成功后自动把项目登记到全局项目注册表（`~/.polaris/projects.json`）**: 原先项目装完 Polaris 还得去 Dashboard 手动添加才能可视化。现 project 范围且 Polaris 装成时自动登记——别名取目录名（Dashboard 里可改）、同路径重复 init 幂等跳过（不改用户已改过的别名）、登记失败只提示不阻断 init（仍可手动添加）。注册表读写语义从 `src/dashboard/api/projects.ts` 下沉到 `src/core/runtime/managed-projects.ts`（core 单源，dashboard 只留传输薄壳），新增 `registerProject` 入口与 4 个单测（登记 / 未 init 拒绝 / 幂等 / 显式别名）。
- **`polaris uninstall` 拆分为框架级卸载，新增 `polaris remove` 承接项目级移除**: 原单命令混装「移除项目内 Polaris 内容」与「移除全局程序」两个职责。现 `polaris uninstall` 只做框架级：卸载前读取全局项目注册表（`~/.polaris/projects.json`），**多选**（空格勾选、可不选）需同步清理的已注册项目，选中项目按「assets + deps」两层移除 Polaris 内容（连带 openspec/codegraph 项目内落盘，多选即确认、失败不阻断），随后按探测到的实际安装位置卸载 npm 全局包，最后删 `~/.polaris`；并修正执行顺序为「先卸包、后删目录」——openspec/codegraph 可能装在 `~/.polaris/cli` 候选 prefix，先删目录会使按 prefix 的卸载扑空。框架卸载仅交互执行（不提供 `--yes`，非交互终端直接报错退出），支持 `--dry-run`。项目退出 Polaris 支持归新命令 `polaris remove`：targets 收窄为 `assets`/`deps`/`all`，`--keep-data`/`--yes`/`--dry-run`/`--json` 全保留，`program` 目标移除（归 uninstall）；原先「未 init 的项目自动回退到 program 层」的口径随拆分删除。新增框架卸载 5 个单测（多选清理 / 全不选 / dry-run / 拒绝确认 / 非交互拦截），`getPolarisHomeDir` 支持 `POLARIS_HOME_DIR` 环境变量供测试隔离 `~/.polaris`。
- **`polaris remove` 收敛为当前项目 + worktree 移除改询问式**: 不再接受 `[path]` 参数，仅以执行路径（cwd）为项目根；先检查项目内是否存在 Polaris 组件——存在才提示「将从当前项目移除 Polaris」并列清单交互确认，不存在则照实说明。`.worktree/` 容器从默认删除清单移出——可能含未合并的工作树，改为交互时单独询问（默认保留），用户选择「是」才移除；`--yes` 与 `--dry-run` 不询问、一律保留（dry-run 输出保留提示），框架卸载联动清理选中项目时同样默认保留 worktree。补 4 个单测（询问选是 / 选否 / --yes 保留 / dry-run 不询问）。
- **`polaris uninstall` 卸载全局软件改询问式**: 卸载框架时先确认「是否同时卸载全局软件（OpenSpec、Superpowers、CodeGraph）」——选择「是」才连带卸载 openspec/codegraph 全局包（按实际安装位置探测）并执行 `npx skills remove obra/superpowers`（失败给手动指引，不阻断），选择「否」（默认，回车即保留）则三者原样保留；npm 卸载清单、计划展示与残留 bin 复查均只覆盖本次决定卸载的包。补 2 个单测（选否仅卸本体 / 选是连带卸载）。
- **`polaris remove` 移除后同步注销全局项目注册表**: 项目退出 Polaris 支持后，`~/.polaris/projects.json` 中的登记条目一并删除——路径按 `path.resolve` 归一比较（容忍尾斜杠 / 相对形式）、未登记时幂等跳过、default 指向被移除项目时顺延到剩余首项；dry-run 不动注册表；`RemoveResult` 新增 `unregisteredFromRegistry` 字段，交互摘要并入「已移除全局项目注册表登记」。Dashboard 不再残留已退出项目的失效条目。补 6 个单测（注销 + default 顺延 / 尾斜杠归一 / dry-run 保留 / 未登记幂等 / unregisterProject 单元）。
- **debug 族新增轻量分档（`depth`），修复「极简单缺陷被迫走全套 RCA」的前期扫描过长**: 真实使用发现「Spring controller 缺输入参数格式转换」这类自明缺陷也会走完整流程——RCA 出口门禁要求「报错点 ≠ 根因 + ≥1 排除记录」，对报错点即根因的缺陷只能靠表演性排除自证，前期扫描耗时很长。现在 `diagnose` Step 5 信息校验后按**自明性三问**（报错点直接指向修复点 / 修复 ≤2 处单文件且无接口·数据·依赖变更 / 回归范围为既有用例 + ≤1 条新增）判定深度，**三问全中且暂停经人确认**（不得默认轻量）后写 `runtime.diagnose.depth`：`trivial` 跳过 8.3 假设枚举（直接单假设验证）、8.5 不要求排除记录（改「最可疑替代解释一条」）、rca-report 写**极简形态 A**（rca-report-template 新增对应节）、7.2 回路直接固化原始报错请求不走构造手段清单、根因确认与方案确认**合并为一次暂停**；红绿回路标准、边界用例 ≥2、tasks-lint、全部通道加严项（保全按单接收 / 版本号 / 独立验证 / 回退路径 / 修复结果反馈）不减省——`channel` 决定加严、`depth` 决定诊断深度，两者正交（scene-routing 新增分档表）。轻量档中途与三问不符 → 立即升回 `standard` 补跑被跳过的步骤，不得在轻量口径下硬凑结论。同步：diagnose HARD-GATE / 恢复表 / 重载清单、debug README、三份 artifacts 副本的 rca-report 行。
- **debug 技能族叙述去重：清理同一事实的多处复述，修正 2 处过时残句**: 修正——closeout 出口门禁不再要求「提交信息已产出」（提交信息生成已随提交前移 patch 而删除，改为「评审要点已产出，报告引用 patch 提交 SHA」）、closeout 恢复重载的 git 收尾范围去掉「提交」（改为合并 / 打 tag / worktree 清理）；去重——「提交已在 patch 完成」在 closeout 由 5 处收至 HARD-GATE 与 Step 4 标题 2 处、「产物即状态 / state 只存指针」删 diagnose Step 1.5 引言、「Step 3 不写 state + 幂等采纳」的导语压成一句并保留三条幂等判据、「缺项一次问齐」由 4 处收至 HARD-GATE 与 Step 5 导语、patch / closeout Step 0 的两条同义中断续跑引言合并、diagnose 3.2 导语三句压一句、Step 2.1 删掉与「此处不复述」自相矛盾的通道差异复述、7.2 删「核心认知」引言（硬规则已承载）、Jira 命名括注只留字符清洗说明、closeout「自动衔接」两段压一句、capability-tiers 去掉「不再是 AI 抢先取证」的沿革叙述、scene-routing 删与上条重复的末句；description——diagnose 删分流执行括注与入口命令名、「确认某个报错」改「排查报错」、「评估影响面」收窄为「评估缺陷影响面」，closeout「合并修复分支 / 清理 worktree」改为「合并 hotfix 分支 / 清理缺陷 worktree」避免与 coding 族收尾撞词。绑定禁令的说明句（赌博不是修复 / 红错缺陷 = 修错方向等）全部保留。
- **debug 技能族评审整改：五处硬伤修复 + description 去失真触发词并瘦身 + 铺垫清理**: ① 硬伤——patch 入口校验旧阶段名「检测与定位」改「诊断与方案」、scene-routing 步骤号漂移 Step 2.2 改 Step 2.1、三份 artifacts 副本 `bugfix-report.md` 行的空反引号残缺补全为 `<issue_id>/reviews/` 需 `mkdir -p`、「自栓」错别字改「审查」、1.5 标题「仅通道为"生产修复"」统一为「生产通道 channel=hotfix」；② description——closeout 删失真触发词「准备提交」（提交已前移 patch，改「合并修复分支 / 清理 worktree」）、diagnose 删过时触发词「线上故障先保全现场」（运维前置保全，改「线上故障 / 生产故障处理」）、patch 补负向排除「非缺陷的功能开发 / 重构（走 coding 族）」并收窄触发短语到流程语境，三份 description 压掉执行细节（diagnose 626→369 字）只留阶段定位 + 触发短语 + 负向排除 + 唯一入口声明；③ 铺垫——diagnose 7.2「核心认知」压成一句因果核、删外部出处注脚（grill / superpowers）、保留「30 秒抖动回路 ≈ 没有回路」操作判据删修辞、patch「3 次失败=架构错了」的过度断言改「优先怀疑结构性问题」、README 删五段演进史（事实已由设计文档承载）与价值宣言、保留安装器 SKILL_FAMILIES 不变量警告；④ 去重——diagnose Step 2.1 两通道差异段不再复述 scene-routing 边界表（改单行指向，消除四处复述的漂移源）、Step 8 目标语轻压。
- **debug 提交/清理时序拆分：提交前移到 patch（两通道）、closeout 只做清理与合并**：原 bugfix 通道提交在 closeout（worktree 提交+移除一体 / 用户三选一），与上一轮 hotfix 的「patch 提交」并存两套时序。现统一——**patch 1.6 两通道均经人确认「问题已修复」后代为本地 commit**（bugfix 建了 worktree 在 `worktree.path` 内提交、未建在 `$REPO_ROOT` 提交，hotfix 在 hotfix 分支提交），`closeout` Step 4 只做清理 / 合并 / 打 tag、不再提交；`worktree-commit-remove`（提交+移除一体）**退役**，拆为 patch 侧复用 `git-commit` + 新增 `worktree-remove` 命令（脏区阻断防丢代码、幂等 `removed=false`、分支保留），closeout Step 1 的「提交信息生成」删除（报告改为引用 patch 提交 SHA）；bugfix 非 worktree 的「A 自己提交 / B AI 代提交 / C 先放着」三选一取消，由 1.6 的确认门承接。连带：patch frontmatter / HARD-GATE / 恢复清单、closeout description / HARD-GATE / 恢复清单、bugfix-report 模板交付清单第 7 项与强制规则第 6 条、debug README 职责表与出口表。
- **debug:hotfix 分支改用经典 git-flow 命名（hotfix/<版本号>），closeout 启用 git-flow 时走经典 finish**：`hotfix-branch-create` 参数由 issue_id 改为**版本号**（`diagnose` 3.2 无论是否 git-flow 必问，建议值 = 主干最新 tag 的 patch+1，分支已存在 ⇒ 该版本已发过、重新询问），写入 `state.yaml` 的 `hotfix.version` 供 closeout 读取；`hotfix-finish` 新命令按经典 git-flow 语义五步收尾——① `--no-ff` 合入主干（已合过跳过）② 主干打 annotated tag（前缀读 `gitflow.prefix.versiontag` 缺省 `v`，同名 tag 指向别处 ⇒ 阻断）③ 主干回合 develop（无 develop 跳过）④ 主干回合 `release/*`（**约定同一时间只允许 1 个 release 分支**：0 个跳过、1 个回合、多于 1 个属异常状态阻断——先人工 finish 或删除多余 release 再重跑，tag 已打 / 主干已合不回滚）⑤ `git branch -d` 删 hotfix 分支（经典 finish 语义，只删已合并分支）；每步先探测再执行、中断续跑幂等（含「分支已删 + tag 指向主干历史」的已完成重跑路径），冲突即 abort 并如实报告已完成步骤（tag 已打 / 主干已合）不回滚；git-flow 未启用时维持单步 `git-branch-merge`（不打 tag、不回合、分支保留）。全部本地操作不 push。`GitFlow.hotfixFinish` + hooks-rest / register-runtime-commands / `hotfix-finish.mjs` 四处落地，补 8 个单测（命名 / 回合 / 单 release 回合 / 多 release 阻断 / 前缀配置 / 幂等重跑 / 分支缺失）；diagnose 3.2 / Step 4、closeout Step 4（bugfix 清 worktree / hotfix 双路合并）、scene-routing 加严表、debug README 与 hotfix 入口命令同步「版本号采集 + 经典命名」。

- **新增 `hotfix-version-suggest` 只读命令：diagnose 询问 hotfix 版本号的建议值改由脚本生成**: `GitFlow.suggestHotfixVersion()` 取主干（master/main）上已合并的最新版本 tag（前缀读 `gitflow.prefix.versiontag` 缺省 `v`），末段数字 +1 作为建议值——只认「前缀 + 纯数字段」的 tag（`v2.0.0-rc1`、非版本 tag 一律忽略），数字段比较取最高（`v1.10.2` > `v1.3.0`，非字典序）；主干无版本 tag 时 `suggested_version` 返回 null、由用户自由输入。全程只读不动 git 状态。此前 diagnose 3.2 的建议值靠 AI 手算「最新 tag patch+1」，易算错；现在文档明确**不得手算、以脚本输出为准**。补 3 个单测（无 tag 返回 null / 数字段比较与非版本 tag 过滤 / 前缀配置读取）。
- **debug:hotfix 修复收尾补提交动作，修复「合并时才发现没提交」的断链**: 原 hotfix 通道全链路无任何 `git commit`——`patch` 在 hotfix 分支改完代码不提交、`closeout` Step 4 直接 `git-branch-merge` 回合主干，而合并脚本带脏区检查（未提交即阻断），导致修复改动必然卡在「请先提交或放弃后再合并」，技能文档也没写此时谁提交、用什么信息提交。现按「提交动作离代码改动最近」改为——**patch 1.6 修复收尾时（仅 `channel=hotfix`）先暂停等人确认「问题已修复」**（A 确认提交 / B 未完全修复继续处理），确认后用新增 `git-commit` 运行时脚本在当前分支 `git add -A` + `commit`（提交信息同 closeout 格式：`fix(<模块>): <现象> (<issue_id>)` + 正文根因假设与改动点；干净时幂等 `committed=false`；**只本地 commit 不 push**），合并仍由 `closeout` Step 4 承接并在前置说明中标注「合并只搬运已提交历史，脏区阻断 = patch 段提交缺失，回 patch 1.6 补确认」；bugfix 通道提交时序不变（worktree 收尾 / 用户三选一，仍在 closeout）。连带：`closeout` Step 1 提交信息生成标注仅 bugfix 使用，debug README、hotfix 入口命令、patch frontmatter 同步。
- **新增 `git-commit` 运行时命令**: `GitFlow.commitAll(subject, body?)`——脏区检查（干净 → 幂等 `committed=false`）→ `git add -A` → `git commit`（subject + 可选 body 两段信息）→ 返回 `{committed, sha, branch}`；`src/core/hooks/git-flow.ts` / `hooks-rest.ts` / `register-runtime-commands.ts` / `assets/shared/scripts/git-commit.mjs` 四处落地（manifest 按目录收录），补 `commitAll` 单测（提交含未跟踪文件、SHA/分支可追溯、幂等、缺信息失败）。
- **debug:hotfix 通道对齐真实运维分工——保全按单接收、发布改运维执行、发布确认改修复结果反馈**: 实际流程是运维预先完成生产保全 → 提 bug 单到产线 → 研发收集材料并修复，且生产环境隔离、研发无法直连（运维经发布平台提交发布申请、携带发布包与 SQL 脚本在隔离环境操作）。原技能隐含假设「AI 是第一响应者、抢在运维止血前取证」在该流程下从未成立，四处产物因此调整——① **现场保全从「AI 抢先取证」改为「按单接收 + 缺项索要」**：`preservation-checklist.md` 重写为必要材料核对单（去掉时间窗 / 优先级 / 平台取证框架），diagnose 按 Jira 单核对已附材料登记落盘，单内未附项走【索要】要求修复人补充，brief 的「现场保全」节更名「保全材料登记」；② **release-runbook 从「成套发布/灰度/回滚指引」砍成「回滚说明」发布物料**：删除发布前置检查表、灰度放量比例、观测指标阈值（运维评审流程职责），只留回滚触发条件、回滚操作步骤（含数据回滚脚本）与回滚后验证标准；③ **patch 生产三件套的数据脚本定位改为发布物料**（交运维在隔离环境执行，技能不执行不声称执行），独立验证第五维「回滚演练有效」改「回滚物料就绪」（环境隔离，研发不做演练）；④ **closeout「发布确认」改「修复结果反馈确认」**（修复人反馈修复是否成功、回滚说明一并交运维提发布申请）。连带同步：diagnose Step 2.1 / 5 / 7.2 / 7.3 / 9.1 与 frontmatter、scene-routing 加严表与人在环节点、capability-tiers C 档与生产档位分布、brief / verification 两模板、debug README 多处、hotfix 入口命令与 flow.md M01 三处描述；scene-routing 人在环节点由「发布/灰度/回滚执行」改为「发布申请评审与执行（运维）」。
- **debug 全链路吸收 grill（mattpocock-skills）`diagnosing-bugs` 六项实践**: 对照本地 `mattpocock-skills/skills/engineering/diagnosing-bugs` 逐项评估后吸收——① **diagnose 复现步升级为「反馈回路」**：复现不再只是「稳定出现」，而是一条已实际运行、红可命中**用户所述确切症状**（非「没报错」）、确定、秒级的红绿信号，附构造手段菜单（失败测试 / curl / 快照 diff / 重放真实 trace / 一次性 harness / 属性-模糊循环 / 二分 harness / 差异回路）与「收紧」（更快 / 更锐 / 更确定）；**偶发缺陷从「不得继续」改为「提高复现率」**（循环触发 / 加压 / 收窄时窗，复现率提到可调试即继续），只有复现率确实提不上去且无证据才停；新增**防过早假设硬规则**（回路没建成前不读代码构建理论）与**无法建环处置**（列已试手段 + 向用户索要环境 / 脱敏产物 / 埋点许可，未建环不进根因分析）。② **假设先广度生成再串行验证**：单假设收敛前先内部生成 3–5 个**可证伪**假设并排序（只生成一个会锚定第一个想法），排序表展示给用户但不阻塞（用户常有能即时重排的领域知识）；收敛失败降级形态 B 时直接以排序列表为骨架。③ **patch 回归用例「缝隙」判断**：回归测试须落在能复现真实缺陷模式的缝隙上，缝隙太浅的用例给假信心；找不到合适缝隙本身是发现，记录并交 closeout 登记改进项；新增性能类缺陷「先建基线测量再二分」分支。④ **调试埋点前缀纪律**：临时日志 / 埋点必须带唯一前缀（如 `[DEBUG-<task_id>]`），patch 回归步 grep 清理、未清理按夹带回退；修复验证须对 diagnose 反馈回路的**原始（未最小化）场景**也转绿。⑤ **脱敏纪律**：所有落盘输出先脱敏（密钥 / token / 认证头 → `<REDACTED>`，凭证走环境变量），写入 diagnose 7.1、brief 模板与三份 artifacts.md 防退化规则。⑥ **closeout 经验传递与清理硬项**：提交信息正文写明**最终验证成立的根因假设**（让下一个排障者直接学到）；出口门禁硬项增加清理检查（埋点前缀 grep 为零、一次性 harness 已删或移入标注目录）。
- **debug:diagnose 删除「正常对照（Pattern Analysis）」必做步骤**: 原根因分析含一步「找一个能正常工作的同类代码路径逐行对比差异」（搬自 superpowers systematic-debugging Phase 2）。实践反馈两条硬伤——①缺陷常发生在唯一路径或依赖特定配置/数据状态的代码上，大概率找不到可对照的正常路径，必做步骤多数时候空转；②「列出每一项差异、哪怕看起来不相关」是在强制制造噪声，AI 会把表面相似但无关的差异当线索污染单假设收敛的假设池，与「准确性优先、降低认知负载」的流程原则相悖。回归类缺陷的「与正常状态的差异」已由变更关联（`git blame` / `git log` 对比引入变更）更可靠地承担——那是与确定无疑的「能工作的过去版本」对比，而非猜测的相似路径。现整步删除，后续子节 8.3→8.2 变更关联、8.4→8.3 单假设收敛、8.5→8.4 产出、8.6→8.5 出口门禁；rca-report 模板证据链去掉「对照差异」、brief 模板「排查过程与假设」去掉「正常对照」、三份 artifacts.md 同步。
- **debug:hotfix 现场保全从「人执行 + 人回填」改为 AI 取证直接落盘**: 原生产通道把现场保全设计为人在环仪式——技能只产出 `preservation-checklist.md` 清单交人执行，人执行后回填 brief 的「现场保全」段，出口门禁也以「回填结果记入档案」为准。实践中研发技能的取证动作（拉日志、导栈、存配置、`git log`）AI 自己就能做，不该等一个「人按表执行 + 回填」的环节；止血已移出技能范围后，「抢在止血之前」的清单交接仪式更无必要。现改为——**diagnose（AI）按清单逐项取证并直接写入** brief「现场保全」段（原始证据原样），取不到的材料（APM 曲线 / 链路导出 / DB 快照等）标「未取得 + 原因」走标准【索要】向用户要，拿到后由 AI 落盘（与四要素「缺项即问」同构）；`preservation-checklist.md` 重写为 AI 取证指引，scene-routing 人环节点 2→1（只剩发布/灰度/回滚）、capability-tiers 的 C 档把「现场保全执行」改为「技能取不到的保全材料」，出口门禁改为「现场保全段已落盘（已取证项 + 未取得项及原因）」。
- **debug:hotfix 止血动作移出技能范围，改为运维前置**: 原生产通道把「止血」当作技能内的人在环动作——`diagnose` 根因定位前有「止血确认」门禁步（问 A 已完成 / B 未完成 / C 无需），并配 `containment-options.md` 止血选项卡模板、brief 的「止血」回填段。实践中止血由运维在研发介入**之前**完成，技能再去确认止血状态是替运维做验收、越界了。现整块移出——删除 `containment-options.md` 模板与 Step 止血确认门禁，brief 删「止血」段，scene-routing / capability-tiers / README / hotfix 命令的加严项与 C 档清单同步去止血并显式标注「止血由运维前置处理，不在本技能范围」；现场保全保留且时序要求不变（抢在运维止血 / 重启之前留证）。
- **debug:diagnose 根因分析从「固定九节单一结论」改为「单假设收敛 + 收敛失败才降级多候选」**: 原 Step 5 直接产出九节 `rca-report.md`（单一根因），且根因/证据/修复方向在 `diagnose-brief.md` 与 `rca-report.md` 两处重复落盘。问题在于：AI 的根因分析通常不准确，单一断言式结论与「多写一遍根因」叠加，导致人确认根因时信息过载、判断准确度下降。现改为——Step 5.2 补「正常对照（Pattern Analysis）」：先找能正常工作的同类代码路径逐行对比差异；Step 5.4 改为「单假设收敛」：一次只验一个「我猜 X 是根因 because Y」假设、用最小改动验证、失败就换假设不叠加；只有收敛失败（验证失败且换假设仍不稳 / 证据不足无法排除替代假设 / 多解释无法单一收口）才降级产出「多候选根因 + 每个带置信度与依据 + 待人裁决」。`rca-report.md` 由固定九节改为两态模板（形态 A 单一根因 / 形态 B 多候选），`diagnose-brief.md` 降为证据附录（删「根因」「修复方向」两节，根因归 rca、修复方向归 tasks，消除重复落盘），三份 `artifacts.md` 产物契约与 `closeout` 模板的「九节」硬编码同步更新。
- **debug:patch 补「连续 3 次修复失败就质疑架构」熔断**: 原 patch 段对「同一缺陷反复改不通过」无任何上限，AI 可能无限尝试打补丁。现补一条硬规则——同一缺陷修 ≥3 次仍不通过即 STOP、不再尝试第 4 次，转入「质疑架构」对话（是否每次修复都暴露新的共享状态 / 耦合 / 别处问题），与用户讨论是否需要结构性重构而非继续补丁。
- **`debug:diagnose` 场景分流从「AI 按信号判定」改为「由人指定」**: 原 `scene-routing.md` 用一组「生产信号」（环境是生产 / 影响真实用户 / 用户措辞出现「线上」等）让 AI 推断该走 bugfix 还是 hotfix。但「问题发生在哪个环境」是事实、只有用户清楚，AI 凭信号猜错会静默丢掉整条 hotfix 加严链（现场保全 / 止血 / 回退 / 发布确认）。现删掉信号推断逻辑，`Step 2.2` 直接**询问用户二选一**（A 测试阶段 bugfix / B 线上阶段 hotfix），并在提问时**说明两通道区别**（加严项、工作区、人确认点、现场保全等）帮人判断；`bugfix.md` / `hotfix.md` 两个入口命令的「命中生产信号」措辞同步改为「由 diagnose 分流步询问并经人指定」。
- **`debug:diagnose` 步骤重排：运行态初始化与 git 准备前移到「问题定位类动作」之前**: 原顺序把「信息校验（四要素/三对齐）」「证据结构化」夹在「问题单接入」与「运行态初始化」「git 工作区准备」之间，导致通道和 `issue_id` 已定、目录和分支却还没建，就要开始收集证据。现重排为——Step 2 场景分流 + 问题单接入 + **运行态初始化**（原 2.5 提前为 2.3）→ Step 3 **git 工作区准备** → Step 4 信息校验 → Step 5 证据结构化 + 历史同类 → Step 6 诊断档案落盘 → Step 7 根因分析 → Step 8 设计修复方案。初始化与 git 准备只依赖 `issue_id` 与 `channel`，不依赖四要素/证据，前移后通道确定即把运行态与工作区落定，再进入问题定位；Step 1.5 续跑表与「上下文压缩恢复」表的新编号同步更新。
- **git-flow 检测与分支操作收拢为 `GitFlow` 实现类**: 原 git-flow 相关逻辑以自由函数散在 `src/core/hooks/git-branch.ts`（读配置 / feature 建分支 / hotfix 建分支 / 合并主干），`worktree.ts` 又自行拼分支名，职责重叠。现新建 `src/core/hooks/git-flow.ts` 的 `GitFlow` 类作为单点实现——`readConfig` / `isInitialized` / `currentBranch` / `isWorkingTreeDirty` / `localBranchExists` / `listLocalBranches`（本地分支列举，可按前缀过滤，供交互式选分支）/ `resolveMainBranch` / `featureBranchName` / `createFeatureBranch` / `createHotfixBranch` / `mergeBranchToMain`；`git-branch.ts` 只留仓库初始化（`initRepo` / `isGitRepository`），并更名 `git-init.ts` 使名实一致（分支操作已全部迁出）；命令包装（hooks-rest）与 `task-entry` 准入全部改走类 API。
- **`worktree-create` 改为基于指定分支创建，不再预设分支名**: 原 `worktree.ts` 的 `create()` 内部硬拼 `featurePrefix + task_id` 作为目标分支且强制要求 git-flow 已初始化，导致「用户从既有 feature 分支里任选一条」的场景（debug 修复流）无法建 worktree。现 `create()` 增加必填 `branch` 参数——检出哪个分支由调用方决定；git-flow 配置降级为可选（仅用于错误提示里「切回 develop」的措辞）；CLI `worktree-create` 新增 `--branch <branch>` 选项，缺省回落 git-flow 约定命名 `<feature 前缀><task_id>`（coding 流调用方式不变）。
- **新增 `git-workspace-status` 仓库状态快照命令，`debug:diagnose` Step 3 的裸 git 判断全部改为按 JSON 字段分支**: 原技能里 git-flow 检测（`git config --get` 靠退出码解读，且「未初始化 exit 1」与「非仓库 exit 128」难区分）、当前分支匹配 `feature/*`、脏区判断都是「跑裸 git 命令 + 自然语言解释语义」，把判断留给 AI；且列 feature 分支写死 `--prefix "feature/"`，自定义前缀（`gitflow.prefix.feature`）的仓库会列空。现新增 `GitFlow.snapshot()` 与 `git-workspace-status` 命令（恒 exit 0，输出 `gitflow_initialized` / `feature_prefix` / `develop` / `current_branch` / `dirty` 五字段，非仓库不抛错），Step 3 入口一次快照，3.0 切换前检查按 `dirty` 字段判断、3.1 分支决策按 `gitflow_initialized` / `current_branch` 以 `feature_prefix` 开头判断、列分支 `--prefix` 取快照值不再写死。`git log` / `git blame` / `git diff --stat` 等探查验证类内联 git 保持不动。
- **新增分支切换 / 本地分支列举 / stash 三个运行时命令**: 补齐「切换前检查」所需的脚本能力——`git-branch-list`（列本地分支，`--prefix` 按前缀过滤，输出 JSON）、`git-branch-checkout`（切换到已存在的本地分支，脏工作区阻断、已在目标分支时幂等成功）、`git-stash-push`（`git stash push -u` 含未跟踪文件，干净时不动 git，可经 `git stash list` / `pop` 恢复）。三者均为 `GitFlow` 类方法（`switchTo` / `listLocalBranches` / `stashPush`）的命令包装，`assets/shared/scripts/` 下新增对应 .mjs 薄包装（manifest 按目录收录，无需逐个登记）。
- **`debug:diagnose` Step 3 重写为「git 先行、零 state 写入」+ 运行态初始化后移收拢**: 落定此前确认的 git 准备流程——Step 3 只动 git：3.0 共用「切换前检查」（有未提交变更时暂停等用户选「手动提交 / stash」，AI 不代决定）；3.1 bugfix 分支决策（git-flow 启用时当前 feature 分支问一次、否则列本地 feature 分支供选；未启用时先问当前分支、否决列全部分支；分支确定后必问 worktree，`worktree-create --branch <目标分支>`）；3.2 hotfix 无论 git-flow 与否均基于主干 master/main 建 `hotfix/<issue_id>`，无 worktree 询问。Step 3 **禁止写任何 state**，中断重进按 git 状态幂等采纳（worktree 已存在 / 已在目标分支 ⇒ 不重建）。原 Step 2.3 的运行态初始化后移为 Step 4，收拢全部 state 写入（task-init + channel + worktree 字段 + enter-phase + append-active）一次写全——git 准备失败即零残留，state 在诞生时即完整。信息校验 / 证据结构化 / 档案落盘 / 根因分析 / 设计方案顺延为 Step 5–9，续跑表与压缩恢复表同步。
- **`.gitignore` 托管块放行范围扩展到依赖技能（openspec / superpowers）**: 项目根 `.gitignore` 的 polaris-flow 托管块此前只放行 Polaris 自身条目，init 一并装进平台目录的依赖技能（`skills/openspec-*`、superpowers 的无前缀技能目录、openspec 命令 `commands/openspec*` / `opsx-*`）在平台目录被整目录忽略的项目里始终处于被忽略状态，团队仓库无法跟踪。现托管块的 skills 段补放行 `openspec-*` 与 superpowers 全量技能清单（新增 `registry.ts` 的 `SUPERPOWERS_SKILL_NAMES`——superpowers 技能无公共前缀，只能逐个列出，上游加技能时同步该表；附带技能 archify / diagram-design 不在本次放行范围）、commands 段补放行 `openspec*` / `opsx-*`。已装用户重跑 init / update 即自动改写托管块。

### 修复

- **同步 `coding-review-output-contract` 契约测试到报告命名与锚定前缀的既有变更**: plan 主审报告统一命名后的 `plan-review-report.md` → `openspec-artifact-review-report.md`（用例数据与分段汇总断言两处），批内审查 §4.2 `output_path` 期望补 `<worktreeDir>/` 类 B 锚定前缀——技能文本演化后测试未跟随导致的 3 个存量失败，此前使全量测试与构建检查常红。
- **tasks 技能修正 Step 8 再派发指令的旧编号残留**: 技能改版重排步骤号后（自审 / lint / 主审 = 6.1 / 6.2 / 7.1），Step 8 消化评审结论表仍残留旧编号——DONE_WITH_CONCERNS 行写「5.2 lint」、BLOCKED 行写「5.2 → 必须重跑 6.1」，照字面执行会在 BLOCKED 后重跑「自审」而非重派 `tasks-review-agent`，违反该 agent 消费约定「改 tasks 后必须重跑本 agent」。现统一改为 6.2 lint、重跑 Step 7.1（按 7.1 完整重组 task_spec 重新派发）。
- **tasks 技能评审重派轮次落盘（修「最多 3 轮」上限随上下文压缩丢失）**: Step 8 的 BLOCKED 重派循环上限「最多 3 轮」此前只靠主代理会话内自记，长会话压缩恢复后轮次归零、上限失效。现 `runtime.tasks` 新增 `review_rounds` 字段（state 模板与 TS 类型同步），7.1 每次派发 `tasks-review-agent` 前读现值 +1 落盘，Step 8 以落盘值为准判定「已达 3 仍 BLOCKED → 升级用户」；恢复表同步声明——评审报告已落盘但未消费时直接从 Step 8 续（不重派、不计新轮）。三方一致性校验通过。
- **tasks 技能修正主审派发注入键名失配**: 7.1 的 `task_description` 把注入键改名为 `skillRoot` 后未同步 agent 侧——`tasks-review-agent` 仍按 `StandardsRoot:` 读注入、缺失即 `NEEDS_CONTEXT`，派发必失败。现按调用侧新命名统一：agent 的注入键、四份标准文档 `{skillRoot}/...` 记法及技能内提法全部改为 `skillRoot`（`worktreeDir` 键保留）。
- **tasks 主审/OV 派发 materials 路径锚定（修 subagent 拼接错位被迫 grep）**: 派发 `tasks-review-agent` 的 materials 原先混装两种基准的裸相对路径（`./policies/...` 实际相对 skill 安装根、`openspec/...` 实际相对仓库根），而 D-1 契约只传路径清单、subagent 端无拼接规则——实际执行按 subagent 自身 cwd 拼接错位，无法一次读取、被迫 grep；worktree 场景还会静默读到主仓同名文件。现改为构造时锚定：skill 标准文档带 `<skillRoot>/` 前缀、OpenSpec 材料与 `output_path` 带 `<worktreeDir>/` 前缀，每项均为可直接读取的最终路径（主代理构造 task_spec 时代入实值，零新增信息）；`tasks-review-agent` 输入契约补 `worktreeDir` 键，其必审清单降级为语义清单（实际以派发 Materials 为准，禁止自行拼路径），四份标准文档在 agent 内也只按文件名对应 Materials 条目读取（不再示范带基准根的模板路径，杜绝拼接诱饵）；OV（`openspec-ov-review-agent`）派发 materials / `output_path` / `PrimaryReport` 同步锚定。design / plan 两技能的全部派发块（主审 + OV + 机械终检 + policy §3.1 / §4.2）随后同构锚定（OV `PrimaryReport` 填锚定实值；顺带修 plan OV task_description 复制残片与 `segements`→`segments` 目录名拼写，分段派发 task_description 补 `worktreeDir` 键）；plan OV 报告与主审报告同名、OV 会覆盖主审报告的 Critical 问题修复：报告更名为 `plan-openspec-review-report.md`，同步统一派发 `output_path`、state 落盘值（原值还带 `.md.md` 双重后缀）、顶部标识约定、压缩恢复两处共 5 个漂移变体；共享 OV 协议 OV-4 的 `output_path` 约定改为按阶段参数化（plan / design+tasks 两个约定名），state 模板 `outside_voice_report` 注释同步修正路径段。
- **`polaris init` 修复 Trae 项目级 MCP 配置从未写入的断链**: `codegraphMcpSource()` 硬编码读不存在的 `assets/shared/mcps/mcp.json`（目录里实际只有 `codegraph.json`），源文件判空后静默返回 null——`.trae/mcp.json` 从未被写入，对应单测与实现脱节。现泛化为目录扫描（`installSharedMcpForTrae`，落 `src/core/platform/trae-mcp.ts`）：按文件名排序合并源目录全部 json 声明；同时去掉「仅 codegraph 安装成功才写」的 gate，顺带修复项目已有 `.codegraph` 索引（状态为 skipped）时重跑 init 也不写 MCP 的缺口。补 8 个单测（多文件合并 / 同名覆盖 / 保留旧 server / trae-cn 去重 / global 与无 trae 返回 null / 源目录无效 / 无 server 声明 / 真实 assets 冒烟）。
- **`polaris remove` 修复「删除失败仍报绿色成功」**: 有条目删除失败（典型：先前 sudo 安装导致 `~/.polaris/components/` 下目录属主为 root，普通用户 EACCES 删不动）时，原实现照样打绿色「✓ 卸载完成 / 删除 0 项」——掩盖了失败。现 `RemoveResult` 新增 `failed` 字段逐项记录删除失败的路径；有失败项时汇总改黄色「⚠ 卸载完成（部分条目未删除）」；EACCES/EPERM 首次出现时直接给出 root 属主成因与手动清理指引（`sudo rm -rf <路径>`）。补单测（chmod 0500 模拟 root 属主：failed 记录 + 提示输出；全成功场景 failed 为空；Windows 跳过）。
- **离线安装预种脚本（polaris-preseed）修复「属主是 root 时清场报天书 ENOTEMPTY」**: 用户曾用 sudo 执行过安装时，`~/.polaris/components/` 下的目录属主是 root，普通用户重跑安装时 `rmSync` 删不掉里面的内容，报 `ENOTEMPTY, Directory not empty`——完全看不出是权限问题。现 rm 失败时检测目标属主，非当前用户直接给出可操作指引（`sudo chown -R <user>:staff ~/.polaris` 后重跑）；同时 rmSync 加 `maxRetries`/`retryDelay` 抗 macOS 瞬时 ENOTEMPTY（APFS 目录项延迟）。注意：修复随下次打包生效，已发出的离线包请先手动 chown。
- **`polaris uninstall`（框架级卸载）修复 program 层全局命令卸不掉（终端里 polaris / openspec / codegraph 命令残留）**: 原实现按「当前环境的包管理器」直接执行 `npm uninstall -g`，只作用于当前 npm 的全局 prefix——实际包可能装在别的 node 环境（典型：Homebrew node 的 `/opt/homebrew`），导致包与 `<prefix>/bin` 下的命令软链原样留下。现新增 `core/deps/global-uninstall.ts` 按**实际安装位置**探测：① bin 软链反推（unix）——full realpath 命中 `<prefix>/lib/node_modules/<pkg>/` 标准布局 → `npm uninstall -g --prefix <prefix>`；realpath 落在 pnpm `.pnpm` 虚拟 store → `pnpm remove -g`；full realpath 匹配不上时看第一跳软链目标，覆盖 `npm link` 式开发安装（含包更名后目录键与包名不一致的历史链接）——软链入口不交 npm（行为不可靠），改为「删全局模块软链 + 删归属 bin shim」的路径清理项进确认清单（rm 只删链接本身，不触源码仓库）；② 候选 prefix（当前 npm prefix、`~/.polaris/cli`）；③ pnpm 全局 root。全部落空才回落旧的「当前包管理器」行为；卸载后复查 bin 是否仍被 PATH 解析，残留时提示手动清理。补 15 个单测（布局反推 / pnpm store / link 软链 / shim 合并 / 候选 prefix / Windows 布局 / 去重）。
- **派发路径锚定规则单源化到 subagent-dispatch（类 A / 类 B），并修复派发上下游读写错根**: 此前派发入参的锚定约定散落各调用方且措辞不一（「构造时锚定为绝对路径」未指明锚到哪个根），worktree 场景下子代理会把技能内文档拼到 worktree（worktree 检出内没有 `.<platform>/skills`）、或把报告目录 / 回读锚到主仓根（worktree 模式下 openspec 与评审报告都在 worktree 内）。现在 subagent-dispatch SKILL.md 新增「路径锚定规则」节作为唯一出处——**类 A**（技能内 policies / templates / references / prompts / assets）恒锚主仓根技能安装根（nested = `$PLUGIN_ROOT/<family>/<skill>`，flat = `${SKILLS_ROOT}/polaris-<family>-<skill>`），与 worktree 无关；**类 B**（`openspec/`、`.polaris/`）worktree 模式锚 worktree 根、否则锚主仓根。主代理构造 `materials` / `output_path` 必须代入实值为最终绝对路径，禁止把 `<worktreeDir>`、`<skillRoot>`、`./` 占位原样传给子代理；子代理端禁止拼接 / 重解析，读不到回报 `NEEDS_CONTEXT` 不得猜路径；dispatch-execute 通用约定同步补第 9 条。随规则修复既有错根：plan 5.1 机械终检 `TemplateDir` 明确主仓锚定（原「本技能 ./templates/ 的绝对路径」未指明根）；plan 批内 policy §4.2 报告目录 mkdir 与速览块 sed 回读、tasks 7.1.2 mkdir、design 5.1 mkdir 由 `$REPO_ROOT/openspec` 改为与派发入参 `worktreeDir` 同根（`$WORK_ROOT`），§4.3 `review-log.md` tail 相对路径同步锚定；verify 15.4 / 15.5 的 materials 与 `code-review-report.md` 落盘路径从裸相对路径改为类 B 锚定并补 `$WORK_ROOT` 定义，引用 codereview 技能 references / templates 处声明类 A；tasks 7.1.2 skillRoot 示例补 family（`$PLUGIN_ROOT/coding/tasks`，展开占位同步为 `polaris{{SKN_SPR}}coding{{SKN_SPR}}tasks`）并声明 skillRoot 恒为主仓根；plan 技能 `runtime.plan.review_log_file` 值 `log/`→`logs/` 拼写修正（与标识约定、policy §4.3 对齐）；`openspec-artifact-generate-agent` 删除 `./templates/...` 自引用相对路径（模板以派发 materials 提供的路径为准，禁止自行拼接）。plan 4.5 / tasks 2.0 的 intention 迁入 mv 与 state 命令 `--repo-root` 的系统性 worktree 错根不在本次范围。
- **派发 task_description 清理纯定位类冗余键（materials 绝对路径锚定后职责被接管）**: materials / `output_path` 已由调用方锚定为最终绝对路径后，task_description 中只剩「告诉子代理去哪读」单一职责的路径键成为僵尸字段。现删除——plan 5.2 主审（一次性 / 分段）与批内审查 §4.2 的 `worktreeDir`（`openspec-artifact-review-agent` 定义零引用）、tasks 7.1 的 `skillRoot` / `worktreeDir`（`tasks-review-agent` 语义清单已声明「实际以 Materials 为准、禁止自拼」，两键无功能用途），`tasks-review-agent` 输入契约与「读启动 prompt」清单同步收敛为 `change_id` + `tdd_policy`；plan 5.1 机械终检 `Intention` 由「intention.md 绝对路径 | none」改为显式二值 `present | none`（intention 路径由 materials 携带，`none` 保留 fallback 放宽语义，agent 4.1 语义项注明路径取 `Materials:` 对应条目）。保留职责不同的键：`workDir`（子代理跑命令的目录与类 B 相对定位基准根，见下一条）、`TemplateDir` / `TasksLint`（命令参数）、`OutputPath`（写入目标）、`Change`（报告标注与回读核对）、`Batch` / `Segment` / `ReviewMode` / `Frozen` / `Round` / `NewlyCreated` / `PriorFindings` / `UpstreamSummary` / `tdd_policy` / `RequirementType` / `Language`（语义 / 模式 / 上下文）、OV 的 `PrimaryReport`（OV 读取主审报告的唯一入口，不在其 materials 清单内）。tasks HARD-GATE 与 materials 构造说明措辞同步（skillRoot 转为构造公式记号 `$skillRoot`，不再作为派发注入键）。
- **全部任务产物类派发在 task_description 注入 `workDir`（按 task_id 从 SessionStart 注入的 `$WORK_DIRS` 查表）**: 子代理内部仍有类 B 相对定位需求——`openspec-artifact-review-agent` 要读存量 `openspec/specs/*/spec.md` 与 `AGENTS.md`、`detailed-design-review-agent` 按 `openspec/changes/<id>/` 相对定位、机械终检与制品撰写 agent 要在任务根跑 `openspec` CLI——此前这些基准根要么靠子代理 cwd（worktree 场景不可靠）要么缺失。现在各工作技能（规则归技能，subagent-dispatch 保持纯执行、不推导不校验工作目录）：凡 `task_id` 关联的任务产物类派发，`task_description` 必含 `workDir: <实值>`——按 task_id 从 `$WORK_DIRS`（JSON map）查得，查不到按各技能自己的工作位置规则推导（plan 按 Step 2 工作位置表，tasks / design / 批内审查按交接 `worktree_path`：启用 worktree → worktree 根，否则主仓根）。落地：plan 机械终检（`WorkingDir` 改名 `workDir`，agent 命令段 `cd "$workDir"` 同步）与制品撰写（`WorkingDir` → `workDir`，generator-prompt 模板同步）、plan 5.2 主审一次性 / 分段、批内审查 §4.2、三处 OV（模板加 `workDir: {{WORK_DIR}}` 占位）、design 5.1 主审 + OV、tasks 7.1 主审 + OV、verify 15.4（`$WORK_ROOT` 定义改查表）、build implementer（单批 / 逐批两处 `Working directory` → `workDir`）；六个 agent 定义输入契约同步声明 `workDir` 并注明「materials 绝对路径优先、workDir 仅作类 B 相对定位与命令执行基准根」。materials 构造公式记号统一 `<workDir>`（原 `<WorkingDir>` / `<worktreeDir>` 语义归一）。机械终检脚本测试 env 键同步 `workDir`。
- **`polaris update` 在 Windows 上恒报「无法访问 npm registry」**: 版本探测（`npm view`）、全局包版本查询与 `npm config get prefix` 三处以 `execFileSync('npm.cmd', …)` 启动 npm 且未开 `shell`，而 Windows 上 `.cmd` 不能直接 execFile（Node 文档明确要求经 shell / cmd.exe 启动），子进程必然失败并被吞成「registry 不可达」——与仓库其余 npm 调用点（均已带 `shell: win32`）不一致。现三处统一加 `shell: process.platform === 'win32'`。
- **registry 探测失败不再只说「无法访问」**: `npm view` 的 stderr 原先被直接丢弃，网络不通（`ECONNREFUSED` / 超时）、鉴权失败（`E401`）、仓库里没有该包（`E404`）、子进程启动失败在用户看来全是同一句「无法访问 npm registry，请检查网络」。现失败时提炼 npm 的错误码行（或超时 / 子进程错误码）作为 `detail` 回传，`polaris update` 在该行下方以 `↳ npm error code E401` 形式展示，三类根因一眼可辨。
- **`runtime.plan` 补齐批内生成两字段，修复三方校验失配**: 0.13.0 引入逐批派发后，技能文档开始写 `runtime.plan.generate_mode` / `runtime.plan.next_batch`，但 `TaskRuntimePlanState` 类型与 `state.example.yaml` 模板从未登记这两个字段，三方校验报 2 条失配（技能引用字段在类型/模板缺失）。现两处补齐并附注释——`generate_mode`（subagent-派发子代理 | inline-主代理生成，退化时必须同步改写，state 记的方式须等于实际执行方式）、`next_batch`（批次游标 proposal | specs | design | tasks | done，中断续跑与压缩恢复按它定位）。
- **superpowers 探测标记修正死标记 `request-code-review`**: 实际技能目录名是 `requesting-code-review`，原标记永远不命中（probe 是 `any` 命中所以未暴露）。已改为正确名称，并在依赖登记表测试中新增「探测标记 ⊆ 全量技能清单」防拼写漂移。

### 移除

- **AGENTS.md 项目画像生成与 `--agents` 交互流退役**: init 不再生成技术栈画像版 AGENTS.md，也不再询问「是否生成 / 是否覆盖」——AGENTS.md 的职责收敛为「承载 codegraph 代码检索规则」（无则建、有则末尾追加、幂等，见 Added）。删除 `src/core/agents-md/generate.ts` 与 `detect-project.ts`、prompts 层 `resolveAgentsMd` / 生成与覆盖确认提示、CLI `--agents` 选项及相关 i18n 文案。
- **废除 npm `postinstall` 钩子（`scripts/postinstall.js`）**: 该钩子唯一功能是安装后打印一行 "Run 'polaris init'" 提示，CI 与本地开发（无 dist）场景均跳过，没有实际价值。现删除脚本，并同步移除 `package.json` 的 `postinstall` script 与 `files` 白名单条目（`scripts/` 目录从此不随 npm 包分发）。

### Changed

- **`install.sh` / `install.ps1` 从仓库根迁入 `scripts/`，离线包产物统一输出到 `releases/`**: 用户分发入口与内部工具统一收进 `scripts/`（根目录不再放散装脚本），`package.sh` 的拷贝源路径同步；打包输出目录由仓库根的 `release-<version>-<YYYYMMDD>/` 改为 `releases/release-<version>-<YYYYMMDD>/`，zip 以仓库根为基准拼路径落 `releases/`（替换原先依赖 OUT_DIR 层级数的 `../` 相对拼接），`.gitignore` 产物忽略规则收敛为单条 `releases/`，`prepublish-check.js` 密钥扫描改为按 `releases/` 整层跳过（替换按目录名前缀匹配的 `RELEASE_DIR_RE`）。离线包内部布局与使用侧命令均不变（install 脚本按自身所在目录定位 bundle，迁移只影响仓库内源位置）。

### Tests

- 补根 `.gitignore` 托管块测试：块内容含 openspec / superpowers / openspec 命令放行行（trae / cursor / claude 三布局）；同步行为测试预置 openspec 技能、superpowers 技能与 `opsx-*` 命令目录，断言其进入 git 待跟踪列表而 archify 与宿主配置保持忽略。

## What's Changed [0.16.0] - 2026-12-14

### Changed

- **agent 模型改为「角色占位符 + 按平台解析」，源文件不再写死具体模型名**: 原 `assets/<lang>/agents/*.md` 的 frontmatter `model:` 写死某个平台的模型名（如 `GLM5.2` / `DeepSeek-V4-Flash`），且安装期按**目录分组**（`parseAgentAssetPath` 把平铺文件一律判作 `review` 组）解析，导致同一模型名在其它平台失效、生成/挑战类 agent 被错配成 review 模型。现改为：源文件 `model:` 写通用占位符 `{{MODEL:<role>}}`（role ∈ propose / code / review / challenger），安装期 `copyPolarisAgents` 按平台 id 调 `resolveAgentModel` 展开为实际模型名；`parseAgentAssetPath` 的目录分组逻辑退役，角色改由占位符显式声明，不再依赖文件名 / 目录位置。
- **`model` 配置改为「各平台显式声明」，无跨平台默认模型名**: 因相同模型在各平台的 ID 不同，模型名天然是平台私有的，不存在「跨平台全局默认模型名」。`model` 只保留 `platforms.<平台id>.<槽位>`（key 与顶层 `platforms` 数组的 id 一致）；某平台某槽位未声明 → 解析为 `inherit`（跟随宿主当前模型）。顶层四槽位与 `default` 兜底已移除（保留 `default` 会诱导用户塞进主平台模型名，重蹈「claude 拿到 trae-cn 模型名」覆辙）。`resolveAgentModel(config, role, platformId?)` 与 `resolveReviewAgentModel(config, platformId?)` 均按纯平台层解析。

### Fixed

- **`flattenKebabKeys` 误伤平台 id**: 该函数无差别递归把 key 里的 `-` 转 `_`，导致 `model.platforms.trae-cn` 被转成 `trae_cn`、与 `PLATFORMS[].id`（仍带横杠）对不上。现对 `platforms` 键的子键（平台 id，数据值而非 kebab 命名字段）原样保留不转。

## What's Changed [0.15.0] - 2026-12-11

### Changed

- **`specify` 4.2 分支准备区分 `feature/*` 与其它分支，feature 上按单选给出「当前分支开发」与建议分支名**: 原 4.2 的 `a` 表格把 `feature/*` 与 `hotfix/*` 混在「其它分支」一行，feature 分支上既不区分「在当前分支开发」也不显式给出建议新建分支名。现把 `feature/*` 单独拆一行（`CUR` 匹配 `gitflow.prefix.feature` 前缀），按 `decision-point.md` 单选询问两个选项——① 在当前分支开发（采用 `<CUR>`）② 新建 `<feature 前缀><task_id>`（建议）；`hotfix/*` 等其它分支保持原「是否采用 / 新建」逻辑不变（coding 工作流是功能开发主线，feature 才是本命分支，hotfix 属 Debug 工作流）。

### Added

- **`update` 新增 `--version <version>` 钉定程序本体版本**: 原来 `polaris update` 只能把 npm 包本体装到 `@latest`，无法回退到旧版或钉住某个版本（资产层走指纹、依赖层走版本比对，本就不吃版本号，只有程序本体层需要）。现 `update --version 1.7.0` 会把 `buildGlobalInstallInvocation` 的 `@latest` 换成 `@1.7.0`，并跳过「是否已有新版本」的 `latest > current` 比较（用户显式钉版，升 / 降 / 平全由安装器语义决定，不额外拦截）；不传 `--version` 时行为与之前完全一致（自动装 `@latest` + 版本比较）。`--version` 只作用于程序本体层，当范围里不含 program（如 `--only deps` / `--skip framework`）时会显式报错拒绝，避免用户误以为版本已钉住

## What's Changed [0.14.0] - 2026-12-09

### Added

- **`init` 为 Trae / Trae-CN 补写 CodeGraph 项目级 MCP 配置**: CodeGraph 自带的 `codegraph install` 认不到 Trae 目标（其 target 列表无 Trae / Trae-CN），Trae 的项目级 MCP 读项目根 `.trae/mcp.json`，此前装上 CodeGraph 后 Trae 里仍是裸的 agent、没有 CodeGraph 工具。现在 CodeGraph 装成且选中 Trae / Trae-CN 时，`init` 把 `assets/shared/mcps/mcp.json`（CodeGraph 的 `serve --mcp` 声明）合并进 `.trae/mcp.json`——不存在则新建、存在则只合并 `mcpServers.codegraph`（其余 server 条目原样保留）。仅 project 范围执行（项目级 MCP 与 global 无项目根语义不符），Trae / Trae-CN 同文件去重只写一次。init 结束后输出引导提示：设置 > MCP ①启用「项目级 MCP」②在 MCP 列表启用 codegraph
- **`intake` 需求准入改为「六步判定 + 成分扫描」，混合需求产出成分清单而非单标签**: 原准入（`requirement-admission.md`）是「命中即止」的单值判定，一份输入只能落一个性质；「做会员等级功能，顺手把权限判断抽成公共组件」这类需求在入口被强行归作一类，技术项随后散进普通任务、验收时被业务场景当作验收证据（等于没验）。现改为六步按序判定（缺陷 → 有无交付物 → 指标 / 实体 → 结构（重构）→ 行为），命中后**回扫原文识别第二类诉求**，输出成分清单（`# 需求性质初判`：逐项标注 B / T / R 成分、归类、`requirement_type`）。混合成分的拆分决策明确划归 `specify` 的拆分预检 S6 —— `intake` 不拆任务、不改档。`intake` Step 3 与 `hard-stops.md` H15 同步（三态 → 五态，补「技术需求」与「重构」）
- **准入判据改为「交付物四类 + 五态判定」，重构升为独立态并指向 M12 通道**: 原判据的交付物只有「可复用技术实体」与「量化指标」两种，`原地重构` 一律落「非开发输入」——但 `task-split-precheck.md` 又给重构留了「既有场景全量回归」的验收证据，自相矛盾；跨模块的工程结构调整（目录重组 / 模块边界重划 / 分层 / 依赖方向调整 / 大类拆分）因此无处落地。现交付物四类（行为 / 承诺值 / 技术实体 / 工程结构），判定表由四态扩为**五态**：功能开发、技术需求（NFR / 建设）、**重构**（工程结构）、缺陷修复、非开发输入；并把原先独立的「判定信号」表**并入同一张表**（对象 / 谓语 / 处置三列），消除两表对同一态的两套措辞（重构态此前两处分别写「业务语义不变 + 交付工程结构变化」与「工程结构…行为不变」，技术需求的两条判据也被写了两遍）。**重构态优先走 Polaris 已有的重构入口 M12（`polaris:coding:refactor`）** —— 该技能当前尚未提供（`commands/flow.md` M12 标注未就绪），未就绪期间按 `technical`（结构形态）由 coding 流程承接，产物与验收要求不变（结构变更清单 + 既有场景全量等价回归 + 规格基线零变化）。重构态与缺陷态同构：都是独立态、都**不落 `requirement_type`**（仍为 `technical`）—— 它回答「走哪条链」，不改变性质。重构按**是否需要一次独立的等价回归签收**分流：随手小步（单文件、无独立回归）→ 非开发输入不立项；跨模块重整 → 重构态。**值集不变**（`requirement_type` 仍两值，不引入 `nfr` / `restructure` 枚举），形态由 `specify` / `verify` 从澄清摘要与产物判定、**不落 `state.yaml`**（避免两处真相）
- **`specify` 技术澄清与验收按形态分派（NFR 指标 / 建设契约 / 结构等价）**: `technical-clarify.md` 此前只有「契约验收 + 消费方验收」两行，NFR（如「首页加载压到 800ms」）套进去会被逼着写一个不存在的 API 契约，结构重整则无验收位置。现 §一验收行改按形态取用；§二探索问题补「指标」方向（基线 / 目标值 / 复测工具 / 劣化边界）；§三 `tweak` 档 L1/L2 按三形态分表；§四验收模板三分 —— NFR（基线 → 目标 → 复测方式 → 回归守卫；写不出基线与测量方法的退回追问，不得落成「更快 / 更稳」）、建设（契约 + 消费方接入无回归）、结构（结构变更清单逐项核对 + 既有场景全量等价回归 + 规格基线零变化），混合形态两类都写
- **`split-children` 强制拆分项性质必填，缺失即整批阻断**: 原实现只在 `pending_children[].requirement_type` 存在时才写入，缺失就静默保留 `init` 的默认 `business` —— 技术项一旦漏填会被做成业务任务，技术侧整套语义（`technical-clarify` 的契约 / 指标澄清、`verify` 的契约与消费方兼容性验收、`ship` 的技术发布物）全部不触发，退回「技术项被业务场景当作验收证据」。现 `PendingChild.requirement_type` 改为必填，`split-children` 在**建第一个子任务之前**全量校验（`business` / `technical` 之外一律 `exit 2`，并指名是第几项），整批打回、不留半成品子任务
- **任务拆分改造：父子任务 + 拆分接力（新增 `split-children` / `finish-child`）**: 混合需求拆分为 N 个后，此前 `task-split-precheck.md` §5 要求「每个拆分项走一遍 specify 创建独立 change」，但执行层没有建任务能力、draft 态在途禁止并行新建，该「批量拆分模式」不可执行。现改为父子任务模型：`specify` 拆分裁决后把**全部 N 个拆分项**写入父任务 `state.yaml` 的 `pending_children`（父任务为**纯容器**，不承接子需求、不建 feature 分支、跳过 3.2–3.4 深度澄清），`specify` 5.5.0 拆分出口调新增命令 `split-children`（`src/core/hooks/split-children.ts` + `scripts/split-children.mjs`，与 `task-finalize` 同构的薄包装）逐个建成**正式子任务**——复用 `init` 的 `mode:'direct'` 路径（`InitOptions.direct` 显式开关，`resolveInitIdentity` 支持 `usesDraft=true` 的 coding 直建）、跳过 draft、不碰 `draft-create` 的单 draft 锁、不碰 `task-entry` 路由原语，各写 `parent_task_id` / `workflow.mode` / `requirement_type`。父任务建成子任务后 `split_status=completed`、phase 停在 specify、**`pending_children` 不清空**（转为「未完成子任务追踪清单」）；归档由**最后一个子任务 ship** 触发——新增命令 `finish-child`（`src/core/hooks/finish-child.ts` + `scripts/finish-child.mjs`），子任务 ship 时从父 `pending_children` 移除自己，父已无剩余则 `intention.md` 归档到 `.polaris/archive/<父id>/` + `ship-cleanup` 清父任务（state.yaml 不归档、与工作目录模式同口径）。新增 `task-state` 顶层字段 `parent_task_id`（`'none'` = 无父，哨兵值区分「无父」与「漏写」）/ `split_status` / `pending_children`（全部可选、增量、不套骨架，存量任务读端兜底）

### Changed

- **`verify` 的测试命令落盘改为「config 人工预配置 + 确认点显式固化」二分（H16）**: 原 Step 3 / Step 10 的「探测 → 展示 → 人工确认」回路无条件把 `test:` 段写进 `.polaris/config.yaml`——项目级静态配置在任务执行中被程序改写，与 config 的定位冲突（worktree 场景还会在一次性目录里落副本，随 worktree 删除丢失）。现 config 的 `test:` 段定性为**人工在任务开始前配置**的项目配置，任务执行期只读；verify 命令来源改为「先读后探」：`test.commands.<slot>` 有值直接用（记 `runtime.verify.test_source=config`），为空才探测，人工确认时让用户二选一——**固化到 config**（写 `test.commands.*` + `test.source` + `test.confirmed_at`，worktree 模式写主仓 config，是 coding 链路唯一跨仓写）或**仅本任务生效**（只写 state）。新增 Hard Stop **H16**（任务执行期禁止改 config.yaml，唯一例外 = 确认点显式固化；`timeout` / `flaky_policy` / `no_framework_policy` / `baseline` 等策略字段无例外）；state 新增增量字段 `runtime.verify.test_source`（config | confirmed | corrected）。`config.example.yaml` 注释同步改为人工维护口径；上下文压缩恢复段与重载清单补 `test_source`。skill version：verify 0.13 → 0.14
- **`update` 在 worktree 内执行时阻断并提示回主仓**: worktree 是随任务建、随 ship 删的一次性目录，`polaris update` 在其中执行会把技能、命令等资产装进一次性副本——随 `worktree-commit-remove` 整树删除而丢失，或被提交进 feature 分支形成两份漂移的副本。现 `runUpdate` 入口新增执行位置门禁：经 `resolveLinkedWorktreeMainRepo`（新增，`src/core/config/workflow-state.ts`，复用 `git worktree list` 首行恒为主仓的固定输出顺序）判定当前目录是链接 worktree 时整条命令拒绝执行、exit 1，并报出主仓路径引导用户切过去。技能与配置的唯一维护点是主仓：资产提交在 develop 上，随 feature 分支流入后续所有 worktree。显式传主仓路径不受影响（门禁按写入目标判定，不按 cwd）。测试覆盖三种情形（非 git 目录 / 主仓 / 链接 worktree），见 `test/ts/update-worktree-guard.test.ts`
- **`specify` 拆分预检补 S6「按性质切」，不拆分时强制记录技术项验收方式**: S1–S5 全部切在 capability / 模块 / 里程碑 / 规模 / 风险隔离上，技术改造既不构成 capability 也不占独立模块，判不出来 ⇒ 混合需求被判「保持单 change」，技术项被淹没。现补 S6：四类验收证据（业务场景 / 量化指标 / 结构等价回归 / 实体消费方）混有二类及以上即命中；命中且成分强耦合时推荐「单 change + 技术项前置批次」而非拆 change（拆 change 只能串行，draft 态在途禁止并行新建）。「可跳过预检」加一条拦截（无混合成分才可跳），否则 S6 在跳过路径上失效。候选拆分项加「性质 / 验收证据」字段（5 → 6 字段）；不拆分时 `intention.md` 强制记录「性质成分 / 技术项验收方式 / 技术项实施顺序」。skill version：specify 0.9 → 0.10、intake 0.6 → 0.7
- **`specify` 拆分预检 §5/§6/§7 重写为「拆分落地」，5.5 加 5.5.0 拆分出口**: 原 §5「批量拆分模式」循环建 change 不可执行，改为「父任务纯容器 + 全部 N 项写 `pending_children`」（父任务跳过 3.2–3.4、4.2 不建分支）；§6 拆分决策记录拆 / 不拆两种结论；§7 断点恢复按落盘产物（`pending_children` / 拆分决策节）判断停在哪一步。`specify` 5.5 新增 **5.5.0 拆分出口**（检测 `pending_children` 非空 → 调 `split-children` 建子任务 + 父任务标 `split_status=completed` → 自动衔接回 `intake`，短路判档 / 工作位置 / 推进；**父任务不归档**，归档由最后一个子任务 ship 触发）；`auto-transition.md` 加「拆分出口」例外（父任务 `phase` 停在 specify、无下一阶段，不走 `state next` 常规衔接）。`workflow-entry` 的 dispatch row 加 `parent_task_id` / `split_status` 字段，供 `intake` Step 1 候选标注「（子任务，父：<id>）」与「（已拆分，等待子任务）」，后者**不转交 specify**。`ship` Step 7.1 在 `ship-cleanup` 清理自己**之前**先调 `finish-child`。skill version：specify 0.10 → 0.11、intake 0.7 → 0.8

- **`specify` 候选拆分项把 `requirement_type` 与「验收证据」拆成两个字段**: 原候选清单的「性质 / 验收证据」是混写的一行（`technical` 指标 / 结构等价 / 实体+消费方），而子任务的 `state.yaml` 只认 `business` / `technical` 两个值 —— 混写会落成「技术需求（NFR）」这类非法值。现候选清单 6 → 7 字段：`requirement_type`（必填、二值）+ `验收证据`（单列描述 NFR / 建设 / 结构三形态）；§5.1 表标注必填并写明阻断口径。skill version：specify 0.11 → 0.12
- **`verify` / `tasks` 承接「混合单 change」的技术成分**: 强耦合混合需求按 S6 降级为单 change 后，任务级 `requirement_type=business`，而 `verify` 的契约 / 兼容性验收原只认 `technical` ⇒ 技术成分没有签收位置（S6 与 §6 记录形同虚设）。现 `verify` 的 `contract` 槽触发条件加「含技术成分的混合单 change」，技术成分清单的**唯一来源** = `intention.md` §任务范围 →「拆分决策」的 `性质成分` / `技术项验收方式`，Step 17 报告须逐项记录技术成分验收结论；`tasks` 5.2 要求技术项独立成顶层任务、独占最早批、并被依赖它的业务任务在 `Consumes` 里显式引用（复用既有依赖拓扑，不新增批次机制）。skill version：verify 0.10 → 0.11、tasks 0.7 → 0.8

- **`intake` 入口判档写明「混合成分不进 `tweak`」，消除「tweak 档无拆分入口」的伪缺口**: `specify` 3.1 拆分预检跳过 `tweak` 档，此前被读作漏洞（混合需求落 tweak 就拆不了）。实际不成立：混合成分 = 两类及以上验收证据 ⇒ 交付物必然多于一处、通常跨模块 ⇒ 幅度已在「面」及以上 ⇒ 入口只能落 `critical`，不可能落 `trivial`；技术成分若小到随手小步则按 §七.3 不立项、不构成混合。现把这条推理写进 `entry-tiering.md` §三，并明确「L1 发现需拆分 = 入口判低了 → 出口升档、不补跑 3.1」的处置口径。skill version：intake 0.8 → 0.9

- **启用拆分任务的跨子任务依赖 `depends_on`，未完成前置的任务不得转交**: 原 `depends_on` 是「首期不启用」的预留字段 —— 拆出的技术型子任务若被业务型子任务依赖，执行顺序只能靠人盯着，`intake` 逐个转交时可能先把业务项推起来，业务项就建在还没实现的接口上。现打通三段：`split-children` 校验依赖（只允许引用同一批拆分项、禁自引用、禁成环、禁重复 `task_id`，违反即整批 `exit 2`）并把 `depends_on` 落进子任务 `state.yaml`；`workflow-entry` 的 dispatch row 新增 `depends_on` / `blocked_by`，`blocked_by` = `depends_on` ∩ 父任务未完成 `pending_children`（**不新增完成标记**：`finish-child` 从父清单移除自己即代表完成，依赖随之自动解锁）；`intake` 候选行标注「（依赖未完成：<ids>）」并**禁止转交**，上游指定 `task_id` 时同样拦截。`task-split-precheck.md` 明确「顺序约束只认 `depends_on`，不认『推荐执行顺序』这类文字」；skill version：specify 0.12 → 0.13、intake 0.9 → 0.10

- **平台相关知识迁入 `src/core/platform/`，新增统一工具注册表 `tools.ts`（统一工具批 1）**: 各宿主的工具名此前散在三处——`Platform.agentToolMap` 的三张映射表、会话注入用的询问工具表、技能正文里写死的 `use_skill(` 与「宿主原生 Task」——没有一处是「统一工具」，Cursor 的三个名字还写错了（询问工具实测是 `AskQuestion`、命令是 `Shell`、编辑是 `StrReplace`）。现 `platforms.ts` 从 `src/core/domain/` 迁到 `src/core/platform/`（42 处 import 同步），新增 `src/core/platform/tools.ts`：13 个 Polaris 统一工具名（沿用 `task-type-mapping.md` 既有的 `read_file` 一列）× 五个宿主的调用名与调用方式（直接 / 延迟 / 不可用 / 未登记），Trae、Cursor 两张映射表直接内联在代码里，是各宿主工具名的唯一真相（代码不引用任何参考文档）。WorkBuddy / CodeBuddy 暂不纳入。本批只建表与迁移；技能正文的占位符展开留批 2
- **agent 源文件 `tools:` 改写统一工具名，安装期翻译不再静默丢弃**: 源文件原先写宿主风格名（`Read`、`SearchCodebase`…），翻译时映射表里没有的名字被直接丢掉——4 个评审 agent 声明的 `SearchCodebase`、`LS` 在所有平台落盘时都消失，没有任何提示。现源文件只写 `read_file` / `search_codebase` 这类统一名：写了未登记的名字安装直接报错；宿主没登记的工具显式丢弃并打印告警（指名哪个 agent 丢了哪些工具）。**各平台落盘的白名单内容与之前一致**——白名单写法整体沿用旧映射表、尚未实测，核实后再切到与调用名一致
- **subagent 探测缓存里的 `tools` 归一为统一工具名**: SessionStart 写出的 `$SUBAGENT_PROBE_CACHE` 原样带 frontmatter 里的宿主名（`Read`、`Grep`），而 `task-type-mapping.md` 的能力推断与派发判定用的是 `read_file` 这类统一名，两边对不上。现缓存里的 `tools` 按宿主反查归一；技能自己扫盘得到的宿主名，输出前按安装时展开的归一表（`{{TOOL_MAP}}`）换成统一名
- **agents 的 update 指纹输入改为工具适配表投影**: 指纹不再取 `agentToolMap`，改取「统一工具 → 白名单写法」的全量投影；升级后首次 `polaris update` 会判定 agents 指纹变化并重新落盘（内容不变）
- **技能、命令、policy 里的工具调用改为安装期展开（统一工具批 2）**: 源文件只写统一工具名 + `{{TOOL:x}}`，安装器按宿主展开成「本宿主怎么调」，共四种说法：直接调用 / 延迟工具（带出该宿主先查再调的两个工具名）/ 本宿主不提供 / 宿主未登记。例：Trae 上询问工具展开为 `AskUserQuestion`，直接调用；qoder 展开为「本宿主不提供，走文本降级模式」。**Claude Code 尚未登记工具映射**，该宿主上全部展开成「宿主未登记：按宿主自带工具清单对应，调用失败再降级」，不再给出具体工具名，等补清单后登记。新增 `assets/zh/adapters/tool-registration.md` 说明写法
- **询问工具名改为「会话注入优先 + 安装期展开兜底」两条通道**: 询问是高频动作，工具名优先读会话注入的 `ASK_TOOL_NAME`（SessionStart 按同一张工具映射表注入，Cursor 上为 `AskQuestion`）；取不到时（变量缺失或为空）再读安装时展开进正文的 `{{TOOL:ask_user}}`。两者出自同一张表，不再有 `ASK_TOOL_NAME_BY_HOST` 单独维护。无 hook 的宿主（qoder）也能靠展开结果拿到结论。**「没有登记信息」与「宿主没有」分开**：只有明确登记为宿主没有，才允许不发出调用就降级
- **安装期 lint 新增两条**: 技能 / 顶层 policy / 命令的源文件里写死宿主工具写法（`use_skill(`、`AskUserQuestion`、`AgentTool`、「宿主原生 Task」等），或 `{{TOOL:x}}` 用了没登记的名字 → 阻断安装，与跨技能 `../` 引用走同一条路径
- **技能里的宿主工具写法全部替换**: 19 处 `use_skill(...)` 改为调用统一工具 `load_skill`；派发说明改为统一工具 `dispatch_subagent`；4 处 `ask_followup_question` 改为 `ask_user`；`hard-stops.md` 两处幽灵占位符 `{{SKILL_NAME_PREFIX}}` 一并修正。`dispatch-execute.md` 的 D-0 只认 `read_file`，扫盘得到的宿主名由 `subagent-probe` 按归一表换回统一名。涉及 `coding:build` 0.9 / `design` 0.7 / `plan` 0.10 / `ship` 0.6 / `tasks` 0.9 / `verify` 0.13 / `debug:patch` / `prd:refine` 0.8 / `prototype:review` 1.6.0 / `testing:refine` 0.3 / `subagent-dispatch` / `subagent-probe`
- **skills / commands 的 update 指纹加入工具展开结果**: 同一份源在不同宿主的映射表下落盘内容不同；升级后首次 `polaris update` 会重新落盘技能与命令
- **`supportsSubagent` 并入工具映射表（统一工具批 3，D2 落定）**: 平台是否支持派发子智能体改由工具映射表 `dispatch_subagent` 的登记推导——登记为直接/延迟 → 支持；明确不可用 → 不支持（inline）；未登记该工具 → 回落到 `Platform.supportsSubagent` 兜底。`platforms.ts` 的 `resolveSubagentCapability` 改读注册表，`Platform.supportsSubagent` 降为兜底字段；`platform-probe.md` 的能力列同源说明改指 `tools.ts`。同一事实不再两处维护
- **`state.yaml` 全程保留注释**: `init` 从模板落盘时 `materializeStateFromTemplate` 原用 `keepComments: false`，写出的 `state.yaml` 丢失模板里全部 `#` 说明；更何况后续 `finalize` / 技能写 state 走 `parseYaml`（丢注释）→ 改对象 → `stringifyYaml`（纯对象、无注释），注释即便 init 留住了也会在第一次 patch 时被抹光。现三处改为在 YAML `Document` 层（`parseDocument(keepSourceTokens: true)` + `setIn`）就地改叶子，注释与未涉及的字段原样保留：① `materializeStateFromTemplate` 改 `keepComments: true`；② `task-state.ts` 的 `patchTaskStateFile` 改为「文件存在 → Document 层就地 setIn 叶子、不存在 → 沿用 createDefault 兜底」；③ `task-state-entry.ts` 的 `saveStateObject` 改为「文件存在 → Document 层全量 setIn 叶子、不存在 → 退化为普通序列化」。注意连带效应：旧实现用 `stringifyYaml(plain)` 恰好产出**无引号**值，现保留原节点 style，模板里带引号的字段（如 `status: ""` → `status: "in_progress"`）会保持双引号——YAML 语义等价，相关测试断言已按实际放宽

### Tests

- **state.yaml 注释保留链路**: `task-init` / `task-finalize`（`hooks-rest`）的断言按「引号随模板保留」放宽——`change_id` / `status` 由纯值匹配改为容忍可选引号；`kind` / `phase` 本为 plain 标量，保持严格匹配不变
- **拆分项性质校验**: `split-children` 补两例 —— 拆分项缺 `requirement_type` / 非法值（`NFR`）→ `exit 2`，且**一个子任务都不建**、父任务不打 `split_status`
- **拆分依赖校验与解锁**: `split-children` 补四例 —— `depends_on` 落盘（无依赖写 `[]`）、引用批次外任务 / 自引用 / 成环 / `task_id` 重复均 `exit 2` 且整批不建；`workflow-entry` 补一例 —— `blocked_by` 取 `depends_on` ∩ 父 `pending_children`，依赖项 ship 后自动清空
- **统一工具注册表**（新增 `tool-registry`）: 四态解析与延迟登记的完整性；`src` 下的代码不得引用 `docs/references`（防回归）；Trae / Cursor 的关键名字（`AskQuestion` / `StrReplace`，`Task` 延迟且机制不同于 Trae）；未纳入的宿主一律「未登记」；白名单沿用值优先于调用名；指纹输入按宿主不同；agent 源文件 `tools:` 只含统一工具名
- **agent 安装**（`agents-install`）: 源名不是统一工具名 → 抛错；宿主未登记的工具进丢弃清单；qoder 全部丢弃；落盘 `tools:` 行逐平台锁定（claude `glob, grep, read, write`、trae-cn `Glob, Grep, Read, Write`）；丢弃告警指名 agent 与工具
- **工具用法展开**（`tool-registry`）: 四种展开结果；延迟工具在 Trae 与 Cursor 带出不同的「先查再调」名字；`{{TOOL_MAP}}` 归一表；未登记名字抛错；lint 探测不误伤更长的标识符与通用英文词
- **安装期 lint 与落盘结果**（`skills-install`）: 写死宿主工具写法、未登记占位符、顶层 policy 与命令也在范围内各有正反用例；真实安装后 Trae 的技能与命令不残留 `{{TOOL` / `ASK_TOOL_NAME` / `use_skill(`，qoder 展开成降级说法
- **subagent 能力并入注册表**（`subagent-capability`）: `resolveSupportsSubagent` 由 `dispatch_subagent` 推导（登记派发工具 → 支持；明确不可用 → 不支持；未登记 → 回落兜底值）
- **指纹与版本**（`update-fingerprint` / `coding-review-output-contract` / `coding-build-dispatch-contract`）: 布局相同的两个宿主因映射表不同而 skills 指纹不同；plan / design / tasks / build 的版本断言随 bump 同步；`session-start-paths` / `ask-question-policy` 改为断言展开结果与「不再注入」
- **探测归一**（`scan-agents`）: 宿主名反查为统一工具名，认不出的原样保留
- **版本断言同步**（`coding-review-output-contract`）: `design` 的版本断言 0.5 → 0.6，与已提交的 `design` 0.6 对齐（此前全量跑有 1 例假失败）

### Removed

- **准入准则删除「增量累积预警」**: 原稿「同一模块连续 3~5 次小优化 → 提示可能为技术债」在 `intake` 无数据源（只读在途任务列表，不读提交历史），硬写会让 AI 编造计数。移出准入，改由 `retro` 的度量项承担（它有跨任务全局 metrics）
- **会话注入的询问工具名 `ASK_TOOL_NAME`**: 改从 `tools.ts` 的工具映射表单点解析（`resolveAskToolName`），`ASK_TOOL_NAME_BY_HOST` 从 `platforms.ts` 删除；询问是高频动作，技能优先读该变量，取不到再读安装时展开的说明。映射表里没有/没登记询问工具的宿主（qoder / claude）注入空串

### Tests

- 资产相关测试子集全绿：`skills-install` / `manifest` / `state-next` / `phase-validation` / `task-kind-phases` / `prd-skill-next-phase-guard` / `session-start`
- 任务拆分新增 `split-children` 单测 3 例（父拆 3 → 建 3 个正式子任务、父子关系 / 档位 / 性质正确、父 `pending_children` 保留作追踪清单；空清单无副作用；父 state 读不到 exit 2）、`finish-child` 单测 3 例（独立任务跳过 / 有兄弟只移除自己 / 最后一个归档父）；`task-state` 补三字段读写用例（含 `parent_task_id` 默认 `'none'`）
- `coding-review-output-contract` 契约测试 plan 的目录准备断言切片从「5.2 主审」同步到「5.0 初始化报告目录」（与 `plan/SKILL.md` 目录准备前移为独立 5.0 小节、一次性建 reviews/logs 目录的重构对齐），全量测试通过

## What's Changed [0.13.0] - 2026-12-07

### Added

- **`plan` 批内生成改为逐批派发 `openspec-artifact-generate-agent`，主代理不再撰写四件套正文**: `artifact_review_mode=per_batch` 会跑「生成 × 4 + 批内审查 × 最多 5 轮/批」，此前四批产物正文、`openspec instructions` 的 JSON 载荷、依赖产物重读、评审报告回读全部堆在同一个主会话里 —— 在 Trae 上实测上下文溢出，流程中断在中途（典型断点是 `design` / `tasks` 批审查）。现 `per_batch` 下每批派发一个全新上下文的 `openspec-artifact-generate-agent`（新增 agent，`assets/zh/agents/`，`tools: Read, Write, Edit, Bash, Glob, Grep`，model 取 `model.propose` 槽位；因声明了 `Read` 而走 D-1 路径引用型，主代理不预读材料）：子代理自己跑 `openspec instructions <batch> --json`、按 `template`/`instruction`/`context`/`rules`/`dependencies` 生成并写入 `resolvedOutputPath`，只回报 `status`/`artifact_path`/`concerns`。主代理只做三件事：派发、机械校验（`openspec status` + 路径存在且非空，**不回读正文**）、落游标 `runtime.plan.next_batch`。§4.4 的修复同样走派发（主代理重写整份产物会把省下的上下文原样加回来）；`after_all` 保持 inline 生成不变。退化口径与 build 一致：平台 `inline`/`unsupported` 或无该 agent → 本批改 inline 生成并同步改写 `runtime.plan.generate_mode`，**state 记的方式必须等于实际执行方式**。入参模板 `assets/zh/skills/coding/plan/assets/generator-prompt.md`。skill version：plan 0.7 → 0.8
- **`plan` 5.3 同行评审（Outside Voice）按档位分流**: 此前 5.3 一律「询问后可选」，与 `strict` 档的端到端强度不匹配，`strict` 任务可以一路跳过同行交叉评审。现读 `state.yaml` 的 `workflow.mode` 查表：`tweak` 不执行（不问不派发，记 `skipped:tier=tweak`）、`normal` 询问后执行（沿用 OV-1 复杂度建议 + OV-2 决策点）、`strict` 必须执行（**不呈现跳过选项**，宿主无独立 subagent 时阻断，提示换平台或由用户显式降档，不接受静默跳过）。`tweak` 档通常不进 `plan`（`modePhases.tweak` 无 `plan`），该行只对存量/回落任务生效。共享协议 `policies/outside-voice.md` 补档位优先条款：阶段技能声明了档位表时以其为准，OV-1/OV-2 的默认询问只适用于未声明档位表的阶段；OV-2 的「宿主无 subagent 自动跳过」明确不适用于 `strict`

### Changed

- **`polaris init` / `update` 在项目根 `.gitignore` 登记「取消忽略 Polaris 资产」的托管块**: 平台目录（如 `.trae/`）通常被项目 `.gitignore` 整目录忽略，Polaris 装进去的技能、命令、agents 也跟着进不了版本库，团队其他人拉下代码后还要各自 `init` 一遍。现项目范围安装时，若检测到平台目录被忽略，就在**项目根** `.gitignore` 末尾追加一段带起止标记的托管块（`# >>> polaris-flow managed block: .trae >>>`）：重新纳入平台目录后，对 `skills/`、`commands/`、`agents/`（及有规则文件时的 `rules/`）逐个「放行子目录 → 忽略全部内容 → 只放行 Polaris 的条目」，其余文件保持原有忽略状态。放行范围严格限定 Polaris 自己的资产：`skills/polaris*`、`commands/psfl/`（Cursor 为 `commands/psfl-*.md`）、逐个列出的 Polaris agent 文件；宿主配置文件（`hooks.json` / `settings.local.json`）与附带的第三方技能（`archify` 等）不在其内。之所以写在根 `.gitignore` 而不是平台目录内：git 发现目录被忽略后不会进入该目录，目录内的 `.gitignore` 不会被读取。每条子目录规则必须先放行子目录再筛选内容，否则父目录被排除后子路径无法重新纳入。托管块幂等（`update` 新增 agent 时整块刷新）；平台目录不再被忽略时自动撤掉旧托管块，避免其中的 `<平台目录>/*` 反过来造成忽略；`polaris uninstall` 移除全部托管块并在摘要里报告数量。忽略规则来自仓库内上级目录的 `.gitignore` 时根 `.gitignore` 无法覆盖，此时只给出提示、不写入
- **`plan` Step 4.2 改为「组装派发输入」，`read_file intention.md` 从主代理移除**: 生成已搬到 `openspec-artifact-generate-agent`，但 4.2 仍在主代理 `read_file intention.md` 全文并持有「intention 节 → 四件套」映射表 —— 读者（主代理）已无撰写动作，读进来的正文没有消费者。现拆成两半：**撰写下放** —— 映射表、模板节序、`RequirementType=technical` 的 MUST/SHALL 契约措辞全部并入唯一源 `assets/zh/skills/coding/plan/assets/generator-prompt.md`（writer 必读，SKILL 不再复制），`RequirementType` / `SourcePrompt`（fallback 用用户原始需求替代 intention）作为派发字段传入；**判据留上** —— 4.2 只准备 `Intention` 路径 / `SourcePrompt` / `RequirementType` / `Frozen` 四项派发输入，`skip_specs` 判定仍属编排（`RequirementType=technical` + 纯内部重构），但判据改为 `sed` 只取 intention 的 `## 任务范围` 与 `## 结论` 两节，不再读全文；判定成立则 `specs` 批不派发、游标直接前进并记 `skipped(skip_specs)`。连带修正两处模板头部指向（`design-template.md` 原写「Step 4.2 组装输入时读取」、`tasks-template.md` 原写「调用 `/opsx:propose` 前重读」）—— 改为「`per_batch` 下由 writer 通过 `materials` 读取」。契约测试新增一条断言（4.2 不得含 `read_file intention`、映射表只在 writer prompt）
- **`plan` 批内审查改为只读报告速览块，`review-log.md` 改为尾部锚点追加**: 生成侧搬到子代理后，父会话剩下的两个大头是「每轮 `read_file` 评审报告全文」（4 批 × 最多 5 轮 = 20 份正文）与「每轮读整份 `review-log.md` 再 `Write` 覆写」（文件单调增长，等于把日志写 20 遍）。现 `openspec-artifact-review-agent` 的报告模板强制首部「速览块」（`<!-- review-glance:start/end -->`，≤20 行：`change_id` / `batch` / `reviewed` / `counts` / `consistency` / `verdict` / 每条 🔴🟡 一句话），§4.2 回读只用 `sed -n '/start/,/end/p'` 取这一块、四项核对即可，**禁止 `read_file` 全文**（正文只在 findings 有歧义或 5.2 汇总时按段打开）；速览块缺失或超 20 行判本轮无效，不拿正文硬读凑合。§4.3 追加日志改为 `tail -n 20` 取尾部做 `Edit` 锚点（文件不存在才 `Write` 创建），**禁止**整份读后覆写。摘要直接取自已在上下文里的速览块，不再从正文提炼。契约测试新增两条断言（速览块存在性与 ≤20 行、尾部锚点写法、禁止覆写）
- **`plan` 5.2 的行数判定改用命令统计，不再预读四件套**: 判定「一次性 vs 分段主审」前要先算 materials 合计行数，原写法只说「先算」没给手段，实际执行就是把 proposal / specs / design / tasks / intention / review-log 全读一遍 —— 为**选派发方式**先把上下文灌满，与本步「防溢出」的目的正好相反。现明确用 `cat ... | wc -l`（`specs` 只计非空文件、缺失文件跳过、`|| true` 兜住 `set -e` / `pipefail`），只把行数写进回显，并明文禁止为此 `read_file` 任何产物。同一版本不重复升 skill version（plan 已在本版本升到 0.8）
- **`plan` 5.1 机械终检改为派发 `plan-mechanical-check-agent`，主代理不再读产物正文**: 终检名为「机械」，此前除 `tasks-lint` 外全部由主代理把 `proposal.md` / `design.md` / `intention.md` 读进上下文后自行判断 —— 生成侧搬到子代理后，这里是父会话第一次重新持有产物全文的地方；其中「生成前已读模板」一项在 `per_batch` 下已失效（读模板的是 `openspec-artifact-generate-agent`，主代理无从核对）。现整步派发给新增 agent（`assets/zh/agents/review/`，`tools: Read, Write, Bash, Grep, Glob`，model 取 `model.review` 槽位）：可用命令判定的项（四件套存在且非空、proposal 四要素关键词、design 必含节与两张前置结论表非空、`### 5.1` 对比矩阵 ≥2 方案 × 5 维、`### 4.11` 风险关键词、`### 4.12` 映射表非空、design 节名与节序遵循模板、`tasks-lint`）全部改为命令并以输出为证据；必须看内容的项（不突破 intention 前提 / 下游约束、无代码级细节、推荐依据、风险三项有实质内容、每个组件有业务映射）由 subagent 只读 `design.md` 判定。失效的「已读模板」一项改为核对**结果**：`design.md` 的节名与节序是否遵循 `design-template.md`（允许末尾追加新节，与模板强制规则第 2 条一致）。主代理只做派发、`sed` 取报告首部速览块（`<!-- final-check-glance:start/end -->`，14 个条目行）、按 `result` 处置；速览块缺失、超限或 `change_id` 不符判本次无效，重派一次仍无效则阻断。宿主无 subagent 或 agent 未安装时，主代理按同一清单 inline 执行并标注。终检清单的唯一来源是 agent 定义，SKILL 不复制
- **`update --prune` 覆盖 agents，按历史记录判定归属**: 此前 prune 只清 skills / commands，理由是 agents 目录与用户自有 agent 共用、无法判定归属 —— 代价是 agent 改名（`openspec-review-agent` → `openspec-ov-review-agent`、`design-review-agent` → `detailed-design-review-agent` 等）后旧文件永久残留，且 `--prune` 报告里看不出。现 `.polaris/install-state.json` 增加 `agents` 字段（platformId → 上次落盘的 agent 文件名，init 与 update 都写），`--prune` 只删「记录过但本次清单里没有」的文件；老项目没有该记录，另设一张 `LEGACY_AGENT_NAMES` 一次性迁移名单（`plan-reviewer` / `plan-review-agent` / `plan-mechanical-check-agent` / `openspec-review-agent` / `design-review-agent`）—— 只对这批 Polaris 专有名字判归属，用户自建 agent 与目录内其它文件（含非 `.md`）一律不碰。改名后第二轮回退由记录差集处理，名单只增不删、下个 major 可整表移除

- **`response-posture.md` 改为 `coding` 族流程级约束：`design` / `verify` 新增，`specify` 从 Step 3 上移**: 该 policy 首部自称约束「设计阶段」、要求「每轮回复自检」，但实际只有 `specify` 在 3.0 子流程前引用一句 —— `design` / `verify` 命中数为 0（design 的 3.1 追问、4.2 专项预检、5 主审报告呈现全无约束；verify 的 7.2 红名单确认、15 评审呈现、16 人工验证说明同样无约束），`specify` 自己的 4.1 / 4.2 命名与分支确认、5.5 判档、7 出口汇报也落在字面约束外。现三个技能统一把引用提升为**流程级前置**（`## 流程` 标题下、Step 0 之上），措辞写「每一次面向用户的回复」，并逐一点名该技能的挂点 —— 挂在某个 Step 下等于技能自己把范围改小，policy 自称的「阶段级」随之失效。三处「上下文压缩恢复」的重载清单同步补 `policies/response-posture.md`（姿态内容随压缩丢失，不重读则后续回复失去约束，位置放哪都救不了）。`response-posture.md` §首部的引用描述改为不带位置的表述（「被 `coding` 族技能在流程入口引用」），避免每加一个技能就要改一次。skill version：specify 0.13 → 0.14、design 0.5 → 0.6、verify 0.11 → 0.12

- **`response-posture.md` 覆盖 `build` / `intake`，补齐 coding 族的两个关键提问点**: 上一条只覆盖 specify / design / verify，`build` 与 `intake` 仍是 0 引用，而这两个恰是最容易失手的环节 —— `intake` Step 2 的判档提问写成「你觉得该用哪个档」会把档位判低（判低后整条链路按 `tweak` 走，plan / design 全跳），`build` 在 apply 受阻时用「基本完成」掩盖未完成项则把问题推给 verify。现两者统一加**流程级前置**引用并各带一条针对性禁令：`intake` = 判档提问必须给出 AI 的档位倾向与依据；`build` = 受阻报告必须写「哪一步、什么证据、缺什么」。`intake` 无独立的压缩恢复段，重读要求写在前置块内；`build` 的「上下文压缩恢复」重载清单补 `policies/response-posture.md`。skill version：intake 0.10 → 0.11、build 0.7 → 0.8

### Fixed

- **`plan` 的 `skip_specs` 不再被 5.1 机械终检误判失败**: 纯内部重构任务按 4.2 判定 `skip_specs` 后 `specs` 批不派发，OpenSpec 也要求此时 `specs/` 下不得有文件；但 5.1 第 1 项仍要求 `specs/` 含非空文件，这类任务到终检必然 FAIL、进不了主审。终检 agent 的第 1 项现以变更目录 `.openspec.yaml` 为准：声明 `skip_specs: true` 时不要求 `specs/` 存在（输出 `OK (specs: skipped)`），但此时 `specs/` 下仍有文件则 FAIL（与 OpenSpec 的冲突校验同口径）；未声明时要求不变。同时写明 4.2 的落盘方式：`skip_specs: true` 只能追加到**已存在**的 `openspec/changes/<task_id>/.openspec.yaml`（该文件由 OpenSpec 创建变更时生成，`schema` 为必填项），文件不存在时不新建、停下报告。终检 agent 独立为 `openspec-artifact-mechanical-check-agent`
- **agent 改名后全链路的引用与派发入口收敛**: 四个 agent 改为可读名（`plan-review-agent` → `openspec-artifact-review-agent`、`plan-mechanical-check-agent` → `openspec-artifact-mechanical-check-agent`、`openspec-review-agent` → `openspec-ov-review-agent`、`design-review-agent` → `detailed-design-review-agent`）时只改了 plan 一侧：design 技能与 5 份 design policy 仍按旧名派发（`subagent_type` / `id=` 取不到 probe 项 ⇒ 主审必然失败），Outside Voice 的旧名残留在 design / tasks 两个技能、共享协议 `policies/outside-voice.md`、三个阶段的派发模板与 `SessionStart` 的 model 注入名单里。现全链路改为实名（OV 25 行、design 18 行、机械终检 6 行）；`SessionStart` 的注入名单收敛为四个评审/挑战 agent —— 撰写（`openspec-artifact-generate-agent`）与机械终检（`openspec-artifact-mechanical-check-agent`）用各自 frontmatter 的撰写模型，不再被挑战者模型覆盖，名单同时去掉已删除的 `plan-reviewer` / `openspec-review-agent`，避免每次会话刷 warn
- **三阶段评审报告统一落 `openspec/changes/<id>/reviews/`**: 此前 plan 已把报告写进 `reviews/`，design / tasks / build 仍按变化根目录读写，导致 `design` 的入口校验找不到 `plan-review-report.md` 就静默放行 plan 的 `BLOCK` 结论。现三个主审的 `output_path`、`state.yaml` 的 `review_report` / `outside_voice_report` 字段、下游读取点、`tasks` 的 policies/references、`outside-voice.md` 的阶段对照表、`assets/zh/skills/README.md` 的产物树与 `docs/design/coding-workflow-flows.md` 的阶段表全部指向 `reviews/`；`code-review-report.md` / `verify-report.md` 不在本次搬迁范围。skill version：plan 0.8 → 0.9、design 0.4 → 0.5、tasks 0.6 → 0.7

### Tests

- **`coding-review-output-contract` 同步 plan 0.9 与 §4.4 节标题**: 版本断言改为 `plan: 0.9` / `design: 0.5` / `tasks: 0.7`；批内审查日志小节的终点标记由「主代理修复」改为「修复」（`per_batch` 下修复已走派发，标题不再以主代理为主体）。agent 安装侧实测：`openspec-artifact-generate-agent` 落盘 `.trae/agents/`，`tools` 正确映射为 `Bash, Edit, Glob, Grep, Read, Write`，`model` 取 `model.propose`
- **评审契约测试对齐实名与 `reviews/` 路径**: 4 处章节锚点（`#### 5.2 主审`、`#### 5.3 同行评审`）、`subagent` 变体名断言、已删除 agent 文件的读取路径、报告 `output_path` 断言全部更新为新名与新目录；`agents-install` 的 trae-cn 用例改读 `openspec-ov-review-agent.md`。`coding-review-output-contract` 35 用例全绿
- **`update-prune` 新增 agents 三例**: 有历史记录时只删「改名后不再产出」的文件、用户自建 agent 与 `README.md` 保留；无记录时只清 `LEGACY_AGENT_NAMES` 里的旧名；agents 目录不存在时返回空结果。`install-state` 的 `agents` 字段读写另行实测（写入后 `readInstallState` 原样返回）

## What's Changed [0.12.0] - 2026-12-02

### Added

- **`task-entry` 新增 `--create`：已有正式任务在途时可并行新建第二个任务**: 此前 `task-entry` 按游标在途数量分三路（零个 → `create`、一个 → `resume`/`handover`/`block`、多个 → `select`），**只有零个那条路能建任务** ⇒ 游标非空即永不可能新建，「已有任务在途时再开一个」无路可走（`intake` SKILL.md 虽给了「1 个在途 → B 新建」，但 Step 3 拿回 `handover` 后按 policy 只能回 Step 1 重判，形成死循环）。现新增显式 `--create` 开关：带上后跳过按数量的恢复分发直接走 `create`，与 `--task-id` 互斥（同一次调用不能既选任务又建任务）。**draft 态在途仍被禁止**：`createTask` 内部新增守卫，游标里存在已注册但尚未 finalize 的 `draft-*` 任务时返回新出口 `draft-in-flight`（交出 `drafts` 列表 + `reason`），不建目录、不注册游标 —— 该任务需求仍在澄清中、名字未敲定，此时并行开第二个任务会让两个 draft 抢同一个「唯一 draft 槽位」（`draft-create` 的单 draft 锁）且澄清上下文互相污染；须先让它走完 `specify` 的 finalize。**draft 态判据刻意只有「游标 `task_id` 以 `draft-` 开头」一条**，与 `draft-create` 的单 draft 锁同源；不看 `phase` / `runtime.specify.status` —— finalize 之后 `phase` 仍是 `specify`（要等 `complete-phase` 才推进）、`runtime.specify.status` 在 finalize 之后推进之前是 `completed`，两者都会把「已 finalize 的正式任务」误判成 draft。守卫放在 `createTask` 内部而非 `--create` 分支上，任何到达 create 的路径都绕不过去；不带 `--create` 时行为完全不变。`resolve-drafts`（磁盘有**未注册**的孤儿 draft）与 `draft-in-flight`（游标有**已注册**的 draft）语义就此分开，不再混用
- **发版前验证准备脚本 `devops/verify-prep.mjs`**: 对目标项目执行 `polaris update`，但跑的是**当前仓库**这份代码，省掉手工核对三件容易漏的事：① 永远用 `node <仓库>/bin/polaris.js` 调用本地构建而不是全局 `polaris`；② `src/` 比 `dist/` 新（或 `dist` 缺失）时自动 `pnpm run build`，只改 `assets/` 时跳过；③ `dist/commands/i18n/messages.yaml` 与 `src/` 不一致时补同步（它由 `build.js` 复制，只跑 `tsc` 不会更新，漏了会打旧文案甚至 `i18n not loaded`）。效果与直接敲 `polaris update <项目>` 一致：默认范围 `framework` = 程序本体 + 资产，第三方依赖默认不动（要更得显式 `--only deps`）；目标项目没装过 Polaris 时 `update` 会跳过资产层，脚本不代跑 `init` 兜底 —— 那不是 update 的效果，首次安装请直接 `polaris init`。`--force` / `--prune` / `--only` / `--skip` / `--lang` / `--scope` / `--json` 原样透传给 update（与 `polaris update --help` 的选项一一对应）；脚本自己的 `--build` / `--no-build` / `--dry-run` 不透传。不代建目标目录、不代跑 `git flow init`，结束时打印人工待办（git flow 初始化 / `doctor` / `status` / 端到端跑一次入口技能）。已接入 `devops/dev.sh` 菜单第 10 项：`bash devops/dev.sh 10 <目标项目路径> [verify-prep 选项]`（不带路径则交互询问，回车取消，不猜路径；第三参数起原样透传），`h 10` 看用法
- **`polaris init` 接管 git 初始化、worktree 容器与 git-flow 提示**: 为配合 git-flow 工作流，`polaris init` 在安装资产之外新增三步。① **git 初始化**：项目目录尚未纳入 git（自身与所有祖先目录都不是仓库根）时弹菜单让用户选主干分支名（`main` / `master`），随后执行 `git init -b <主干分支>`；`--yes` 非交互下不问、取 `main`。只在 project 范围生效 —— global 范围可能在任意目录（甚至主目录）执行，不替用户建仓；项目嵌在父仓库里时视为已托管，不建嵌套仓库；本机没有 git 时跳过（原有的缺失提示照常打出）。此前未 git 化的项目要等到新建任务才被 `task-entry` 拦下，现在在 init 就补齐。② **worktree 容器**：在项目内创建 `.worktree/`，并把 `/.worktree/` 登记进 `.git/info/exclude`（不出现在 `git status`、不产生提交），建好打出路径；创建失败（同名位置被文件占住）打红字报原因，不再像其它布局目录那样静默跳过 —— 否则 init 看起来成功，要到 worktree-create 才暴露。③ **git-flow 提示**：结束时提示执行 `git flow init`，只提示不代跑；未装 git-flow 时提示里带各平台安装命令。`--json` 输出新增 `worktreeDir` 与 `git`（状态 + 主干分支名）两个字段。本条只负责初始化与提示；Polaris 自身接入 git-flow 见下方「新建任务前检查 git-flow」「功能分支与 worktree 的决策点前移」「ship 不再做分支管理」三条
- **新建任务前检查 git-flow 是否已初始化，并新增功能分支创建命令**（git-flow 分支模型接入的第一步，运行时层）: Polaris 的分支管理改为建立在 git-flow 之上 —— 每个任务一个功能分支、起点 `develop`。`task-entry` 新建任务时在原有「未 git 化」检查之后追加一道检查：`git config gitflow.branch.develop` 缺失即阻断（exit 3），提示人工执行 `git flow init`；`git flow init` 是交互式的分支模型配置，不代跑。检测只读各 git-flow 实现通用的配置键（`gitflow.branch.master` / `gitflow.branch.develop` / `gitflow.prefix.feature`），不要求 `git-flow` 命令在 PATH 上。新增运行时命令 `feature-branch-create <task_id> <repo_root> [--checkout]`：建 `<feature 前缀><task_id>`，起点本地 `develop`，本地没有时退到 `origin/<develop>`，两处都没有则失败并说明；分支已存在、未初始化、task_id 不合规均失败并带原因，不替用户改用其它名字。`--checkout` 决定主目录是否切到新分支（工作目录模式切换、worktree 模式不切换）。`worktree-create` 随之改为**只检出已存在的功能分支**、不再自己建分支：分支不存在时阻断并指向 `feature-branch-create`；主目录还停在目标分支上时阻断并提示先切回 `develop`（同一分支不能在两处检出）；worktree 目录名直接用 `task_id`，原先给缺 hash 的任务名补随机后缀的逻辑删除（分支名现由 task_id 唯一确定，后缀没有意义）；git 报错时带出原始原因而不是只有一句「失败」
- **功能分支与 worktree 的决策点从 `plan` 前移到 `specify` 出口**（git-flow 分支模型接入的技能层）: `specify` Step 5.5 由「① 判档 → ② 推进」改为「① 判档 → ② 分支准备 → ③ 推进」。前移的三个理由：`plan` 写出的 `openspec/changes/<task_id>/` 文档应落在功能分支上而不是 develop 的检出里；`tweak` 档跳过 `plan`，决策点留在 `plan` 就永远覆盖不到 `tweak`；`worktree-create` 搬任务目录的机制原样复用，只是提前一个阶段。放在判档之后是因为 `tweak` 不问 worktree，放在推进之前是因为分支准备被阻断时 `phase` 不推进。分支准备的规则：主目录在 `develop`（或其生产分支）时直接新建功能分支；在别的分支上时问一次「是否采用当前分支」（采用 = 沿用，否 = 仍从 develop 新建，不从当前分支堆叠）；`normal` / `strict` 再问一次是否用 worktree，`tweak` 固定工作目录模式。「采用当前分支 + worktree」时主目录必须先干净再切回 develop（同一分支不能在两处检出）：不干净则三选一——代为提交（起草含 `task_id` 的概要提交信息，**范围排除 `.polaris/`**，否则主目录切回 develop 后游标 / 锁 / 任务档案会从工作区消失）/ 自己提交 / 不用 worktree；干净检查同样排除 `.polaris/`，因为本任务自己的 `intention.md` 就在里面。落盘：`isolation=worktree|branch`、`worktree.branch`、`runtime.plan.worktree_decision`。`plan` Step 2 从「Worktree 决策」改为只读的「定位工作位置」，并在 HARD-GATE 里禁止本阶段建分支 / 建 worktree；`plan` Step 6 不再重写 `worktree_decision`；`intake` Step 3.2 对「未 git flow 初始化」的阻断补提示话术；`hard-stops.md` 中「worktree 决策由谁做」的说明改指 `specify`。**这是对 12-02「coding 链路唯一提交点 = ship Step 2.5」的修订**：提交点变为两处 —— 分支准备时（仅「采用当前分支 + worktree + 不干净」且用户同意）与 ship Step 2.5。**未覆盖**：`debug/diagnose` 仍按旧契约调用 `worktree-create`（期望它自己建分支），现在会以「分支不存在」阻断，待缺陷修复族单独接入 git-flow。skill version：specify 0.5、plan 0.7、intake 0.5

### Tests

- **`task-entry` 补 `--create` 并行新建的 8 个用例**: 正式任务在途 + `--create` → `create`（游标两个条目，新任务 mode 落自己的 state.yaml）；多个正式任务在途 + `--create` → `create`（跳过 `select`）；已注册 draft 态在途 + `--create` → `draft-in-flight` 且不写盘；**判据回归**——已 finalize 的任务（`phase` 仍是 `specify`）不得被误判成 draft；零个在途 + `--create` 与不带开关等价；`--create` 缺 / 非法 `--mode` → exit 3 且不留游标条目；`--create` + `--task-id` → exit 3；未注册孤儿 draft + `--create` 仍走 `resolve-drafts` 而非 `draft-in-flight`。原「唯一 + skill 是别的技能 → handover」用例的断言语义收窄为「**不带 `--create` 时**不得新建」

### Fixed

- **`specify` worktree 模式的状态写进了主仓空壳**: 5.5.2 在 `worktree-create` 之后写 `isolation` / `worktree_decision` 时用的是主仓根目录，而 `worktree-create` 已把主仓的任务目录改名为只读快照 —— 这条写入在主仓**静默新建一个只有 `state.yaml` 的空壳任务目录**（exit 0，看似成功），worktree 内真正的 `state.yaml` 却拿不到这两个字段，后续阶段判断工作位置就会出错。现改为写入 worktree 内，并加一条写后校验：主仓不得重新出现同名的任务目录
- **`worktree-create` 的 `worktree:` 块改走 `task-state-entry`，不再裸 `appendFile`**: `worktree.ts` 的 `create()` 此前用 `appendFile` 往 worktree 内的 `state.yaml` 追加顶层 `worktree:` 块 —— 这是全仓唯一绕过 `task-state-entry` 统一写入口的 state 写入：不持 `task-state-<id>.lock`（与技能并发的 `set` / `complete-phase` 存在覆盖窗口）、无写后校验、且**重复调用会留下重复的顶层键，`yaml` 解析直接抛错**（10-16 审计已标记，一直未修）。现改为调用 `runTaskStateEntry({ op: 'set', statePath, skill: 'worktree-create' })` 写六个字段（`created_by_polaris_flow` / `path` / `branch` / `origin_repo` / `created_at`（`@now`）/ `status`）：走同一把锁、整文件 RMW（不可能产生重复键）、带写后校验。写入失败不再静默 —— worktree 已建成、任务目录已搬走，此时返回 exit 1 并提示「勿重跑本命令（会撞路径已存在）」，交人工补写

### Tests

- **`worktree-create` 断言改为语义化**: 原用例用 `expect(state).toContain('branch: "feature/fix-login-bug"')` 断言 state.yaml 的**字符串形态**，把序列化格式（是否给值加引号）钉死了 —— 改走 `task-state-entry` 后由 `yaml` 库整文件重写，不再加引号，断言即失败。现改为 `parseYaml` 后 `toMatchObject` 断言 `worktree` 块的字段语义（并顺带覆盖 `created_at` 为字符串、`origin_repo` 指向主仓），序列化格式变化不再误报。`worktree-create` 7/7，全量 73 文件 704/704

### Changed

- **功能分支创建前移到任务名敲定之后（`specify` 新增 4.1.1），5.5.2 只管工作位置**: 此前功能分支在 `specify` 出口（5.5.2，判档之后）才建，而分支名 = `task_id`、名字早在 4.1 就敲定了 —— 澄清、评审、全文确认全部走完，才可能撞上「同名分支已存在」，此时改名要返工已落盘的 `intention.md` 与正式目录。现拆成两步：**4.1.1 分支准备**紧跟 4.1，此刻除名称外零产物，建分支失败改名零成本，4.2 起的产物从一开始就落在功能分支上；**5.5.2** 收窄为只决定任务在哪工作（worktree 还是工作目录），因为它取决于定档结果（`tweak` 不建 worktree），必须留在判档之后。规则：主目录在 `develop`（或生产分支）⇒ 问一次确认后基于 `develop` 新建 `feature/<task_id>` 并切过去；在别的分支上 ⇒ 问是否采用当前分支，否掉即视为确认新建；`feature-branch-create` 报「分支已存在」⇒ 回 4.1 重新选名（其它失败仍按 H12 阻断，不改用别的分支名或起点）。并行护栏 **a-0**（主目录被另一个在途任务占用时不得采用它、不得切走它）随之前移：被占用时 `tweak` 仍在 4.1.1 阻断，`normal` / `strict` 只建分支不切换，到 5.5.2 固定走 worktree。🔴 两条落盘口径：① 分支**先写进 draft `state.yaml` 的 `worktree.branch` 再动 git**（反过来则「分支建了、状态没写」时中断后无从判断分支归谁），且此时 state 还在 draft 目录，写入必须带 `--state-path` —— 用 `--task-id "$task_id"` 会在正式目录位置新建一个空壳，5.4 的 `mv` 随即撞「目标目录已存在」（已实跑复现）；② 5.5.2 的幂等判据由 `worktree.branch` 改为 `worktree.status`（`active` / `main`），因为分支名现在在 4.1.1 就有值。连带：建分支提前切过去之后，`normal` / `strict` 选 worktree 时主目录要切回 `develop` —— 新建分支与 `develop` 指向同一提交时直接切、未提交改动原样带回 `develop`，不再触发清场提交提问（否则 `develop` 上有未提交改动的用户每次都要多答一问，而那些改动本来就在 `develop` 上）；清场提交三选一只留给「采用了带自己提交的分支」的情形，提交点规则不变。`docs/design/coding-workflow-flows.md` 的流程图同步。skill version：specify 0.7 → 0.8
- **`specify` 补「worktree 只能由脚本创建」禁令**: 5.5.2 的 c-1 只写了「调 `worktree-create.mjs` 建 worktree」，没有禁止绕过脚本自己建 —— AI 可以自己敲 `git worktree add` 把工作树落到任意位置（项目外的目录、旧的 `.worktrees/` 等），而脚本单点决定的容器位置是**项目内 `.worktree/<task_id>/`**（`polaris-paths.getWorktreeRoot`）。历史项目里残留的空 `.worktrees/` 目录（旧版本 init 留下的）会诱发这条错路。现 c-1 补三道：① 明确 `worktree-create.mjs` 是**唯一**创建通道，禁止自行 `git worktree add`、禁止自己拼路径；② 后续一律以脚本返回的 `target_path` 为准，不猜、不改写、不「顺手挪位置」；③ 脚本报出的 `target_path` 不在项目内 `.worktree/` 下即视为异常，按 H12 阻断并把原始输出交用户，**不得**自行改路径重试。代码层未改动（`worktree.ts` / `polaris-paths.ts` / `layout.ts` 三处本就同源）。skill version：specify 0.6 → 0.7
- **`specify` 分支准备补并行护栏：不得抢占另一个在途任务的主目录**: 批 1/2 放开并行新建后，`specify` Step 5.5.2 原本的假设失效 —— 它只看「主目录当前分支是不是 `$DEVELOP`」，不是就问「本任务是否采用它作为功能分支」。任务 A 走**工作目录模式**时主目录停在 `feature/<A>`，此时任务 B 到本步会踩三个坑：① 用户一句「是」就把 B 绑到 A 的分支上，两个任务共用分支、产物混淆；② 即使选「新建」，**工作目录模式的 `--checkout`（`git switch -c <B> $DEVELOP`）同样会把主目录从 A 切走** —— 这一条此前未被识别，只盯「采用当前分支」是不够的；③ 连带地，「采用 + worktree」会走到 c-2 的清场提交（`git add -A -- . ':!.polaris'`），把 **A 的未提交改动**当成 B 的清场提交进去。注：`createFeatureBranch` 的起点固定 `$DEVELOP`，所以「新建」本身不受主目录当前分支影响，风险只在「主目录会不会被切走」。现新增 **a-0 主目录占用检查**（先于 a）：`get-active-changes --format full` 取其它在途任务的 `state_path`，逐个 `task-state-entry get --path worktree.branch`，任一等于 `CUR` 即判定主目录被占用。**被占用时**「采用当前分支」与「工作目录模式」双双禁止，只放行「新建分支 + worktree」（只建分支、不动主目录）；`normal` / `strict` 跳过 b 的询问固定 worktree，`tweak` 档因固定工作目录模式而**按 H12 阻断**，请用户自行 `git switch $DEVELOP` 让出主目录或等该任务收尾 —— **本技能不代用户切分支、不 stash、不代为提交占用任务的改动**（与 ship「不做分支管理」同一口径），也不留逃生口。读不到某行 state 或它没有 `worktree.branch` 时**不断言占用**（无法确认就不抢），但把该行标给用户知情。`CUR` / `DEVELOP` 的取值从 a 提到 a-0 之前，避免变量未定义。已知边界（刻意不管）：占用任务尚未到 5.5.2（`worktree.branch` 未写）时判据覆盖不到 —— 那时主目录在 `$DEVELOP`，其上的未提交改动属用户自己的事，git 切换时自行拒绝或带走。HARD-GATE 补第三条三档通用禁令（禁止抢占 / 代管另一个在途任务的主目录）。skill version：specify 0.5 → 0.6
- **`intake` 技能层接入并行新建，消除「B 新建」死循环**: 代码层的 `--create` 落地后，技能仍说旧话 —— `intake` SKILL.md Step 1 给了「1 个在途 → A 继续 / **B 新建** / C 取消」，但 Step 3 调 `task-entry` 不带开关，1 个在途只会拿回 `handover`，而 policy 又规定 `handover` 不建新任务 + 回 Step 1 重判 ⇒ **选 B 是死循环，用户想开第二个任务无任何合法路径**；「多个」那行更是连新建选项都没有。现四件套同步：① Step 1 的「1 个」与「多个」两行都补 **B 新建并行任务**（多个时 A 改为「继续其中 1 个」），并注明「新建不是无条件可用 —— draft 态在途时由 3.2 权威阻断，Step 1 只标注 draft 态行、不自行阻断也不隐藏 B 选项」；② Step 2 / Step 3 标题由「**仅「零个」时**」改为「**新建路径**：零个在途，或用户选了新建并行任务」；③ Step 3.2 的 `task-entry` 调用**必带 `--create`**，并新增 `draft-in-flight` 分派（按 policy §5.3 暂停告知用户：先去 finalize 那个 draft / 取消，**不做任何删除**）；④ HARD-GATE 补两条 —— 禁止把「新建并行任务」当成绕过 Step 1 的后门（准入检查照做）、禁止在 draft 态在途时改用别的路径硬建。`policies/task-entry.md` 同步：调用位置不再写「仅零个在途时」、§1 补 `--create` 必带说明与 draft 态判据单源（只看 `task_id` 前缀，不看 `phase` / `runtime.specify.status`）、§2 分派表新增 `draft-in-flight` 行并把「后四个出口不该出现」的理由从「该步只在零个时执行」改为「该步带 `--create`」、新增 §5.3 裁决节、§5 由两组分支改为三组。`flow.md` 与 `commands/coding/strict.md` 的「仅零个在途任务时」措辞同步，并补并行新建的 draft 态边界。skill version：intake 0.5 → 0.6
- **`polaris init` 的 git-flow 提示收敛为一句话**: 结束时统一提示「请为项目初始化git flow。推荐使用sourcetree来做Git Flow初始化。」，不再按「`git-flow` 是否在 PATH 上」给两套文案（原先已装 → 提示执行 `git flow init`；未装 → 附带 macOS / Debian / Fedora 安装命令）。随之删除 `gitFlowNotInstalled` 翻译键与 `hintGitFlowInit` 里的 PATH 探测分支 —— 两套文案已无差异，探测没有意义。init 仍只提示、不代跑 `git flow init`；`task-entry` 的 git-flow 初始化检查不受影响
- **worktree 容器定在项目内 `.worktree/`**: 0.11.x 的容器位置随安装范围变化（global 范围的配置写 `~/.polaris/.worktrees`，实际创建 worktree 时又落在项目内 `.worktrees/`，配置与实际两处不一致）。本版本先统一为项目同级 `<项目名>-worktree`，随后实测发现部分 AI 平台（Trae）禁止访问项目目录以外的路径 —— `specify` 走到 `worktree-create` 时直接因授权失败，这个限制无法从 Polaris 侧突破。故容器定在项目内 `.worktree/`，位置仍不随安装范围变化；每个任务的工作树是其下的 `<change_id>/` 子目录。容器在仓库内，所以创建时把 `/.worktree/` 登记进 `.git/info/exclude`（仓库本地配置，不入库），`git status` 不会报未跟踪目录，技能里的「工作区是否干净」检查与 `git add -A` 不受干扰；**不**像旧版那样往项目 `.gitignore` 追加并自动提交 —— 那个提交绕过了 hooks，也违反「coding 链路的提交点只有 specify 5.5.2 与 ship 2.5」。`.polaris/config.yaml` 的 `worktree-dir` / `layout.worktree` 与任务 `state.yaml` 的 `worktree-dir` 随之指向新位置；三个模板的占位符改为 `<project_root>/.worktree`。旧位置（`<项目名>-worktree` / `.worktrees/`）的 worktree 不做迁移，升级前已存在的需自行处理。随之删除 `worktree-create` 的「主仓根是文件系统根」保护 —— 容器不再由项目名拼出，该场景不复存在。skill version：specify 0.8 → 0.9
- **`polaris uninstall` 把 worktree 容器列进待删清单**：容器（项目内 `.worktree/`）属于 assets 层，随 `.polaris/` 等一起列出；它可能含未合并的工作树，所以路径在清单里单独可见，用户确认后才删（`--dry-run` 只看不删）

- **人工验证节点（HV）只在 verify 做，build 不再为它暂停**: 0.10.0 引入 HV 时 build 在批间与统一出口各设一次人工暂停，0.11.0 又给 verify Step 16 补了「回读清单再签收」以兑现 tasks 模板的承诺，结果是同一个实物被人看 2–3 次（试用反馈「同一个点确认了 3 次」的成因之一）；且 build 的 HV 收口排在它自己的最终代码审查之前，审查发现严重问题回 Step 4 修复后实物会被改掉，再过出口又要签一次 —— 实际是「先人工、后机器」。现按「先机器、后人工」收口为一处：build 删去批间人工验证暂停与 4.C 收口（三种派发模式都不再因人工验证停顿）；verify Step 16 成为唯一的人工验证点，先由 AI 拿证据（UI 按验证动作走一遍并截图 ≥2 张存证，真实外部服务复用 Step 13 的真实调用证据；拿不到实物则如实标注交人自己看），再一次性请用户逐项签收，UI 实物验收与 HV 签收合并为一次询问；tasks 5.5 与 tasks-template 去掉「触发时机」「≥2 个（MVP + 收官前）」和批次标题的触发点注释，清单只写验证动作 / 预期结果 / 验证人，数量改为每个用户可见的核心场景、每个关键外部调用各 ≥1 个。已知代价（接受）：首版界面做偏时，要等 build 与 verify 的机器检查跑完才发现。skill version：build 0.7、tasks 0.6、verify 0.10
- **澄清提问只问缺口，不再凑数 3 问**: `specify` 3.0 此前对 normal / strict 档硬性要求「≥3 个探索性问题 + 覆盖 ≥3 类 + 等用户全部回答」，技能正文及其细则全文不提 `需求内容`，用户第一次提示词里已经写明的信息仍会被再问一遍（试用反馈「第一次给过的信息后面还会再问」）。现改为：覆盖 ≥3 类的要求保留，但答案来源可以是需求原话或用户回答，原话已明确答出的类型不再提问；提问数量改为只问缺口、无下限（原话已覆盖 ≥3 类且无模糊项时可 0 问），并禁止为凑数提无关问题。防漏问两道：已答项必须在摘要里逐条摘录原话并标明对应类型（AI 推断的不算已答）；3.0 新增显式的「摘要确认」阻塞点（一次性展示五项摘要 + 已答项清单）—— 此前 Step 4 内容来源表写着「3.0 摘要（含整体确认）」，但 3.0 正文从未定义这一步，现补齐。HARD-GATE 第 1 条、技术契约维度的引用、tweak 档「明确不做」对照表、中断恢复四处同步措辞。同一版本不重复升 skill version（specify 已在本版本升到 0.4）: `intake` 入口粗判此前只有「幅度为点 / 线，且需求原文明写是表层改动」才落 `trivial`，其余一律落 `standard`——单模块加校验、改一处状态流转这类小改动全被送进完整澄清，是试用反馈「简单需求也走长流程、token 消耗大」的成因之一。现改为：幅度为点 / 线且未命中风险一票即落 `trivial`，深度交给 `tweak` 档的轻量调研读代码后判，勘察发现复杂（结构 / 核心链路、风险一票、需拆分）仍在 `specify` 出口升档（零返工）；幅度不明仍落 `standard`。依据是误判代价不对称：入口判高了完整澄清已跑完无法挽回，判低了升档时产物只有 `intention.md`。`entry-tiering.md` / `intake` Step 2 规则复述 / `implementation-complexity.md` 的消费切片说明三处同步。skill version：intake 0.4、specify 0.4
- **auto-transition 协议修正自相矛盾并明确适用范围**: `assets/zh/policies/auto-transition.md` 此前一处说 `state.yaml.phase` 是阶段的唯一存放处、另一处又说它是「非权威镜像」不要读，而 `state next` 读的正是它；现统一为「`phase` 只回答下一个阶段是谁，本技能做到第几步看落盘产物」。`NEXT: done` 原写成「流程已完成」，实际还包含任务已不在途、当前是入口或旁路阶段、`state.yaml` 读不到三种情况，现改为「没有可衔接的下一阶段」，并要求出口先确认 `state.yaml` 可读，读不到按故障回报。新增「适用范围」：manual / auto 两套衔接只属于有调度层 `intake` 与档位入口的 coding 族；prd / testing / prototype / debug 四族出口只告知下一阶段、不经调度层衔接，层级 C 提示语模板相应新增「只告知」一套。去重：manual / auto 命中条件、`<SKILL>` 不是调用目标、非法组合各只保留一处，补上「未声明即 manual」的出厂默认；auto 执行序由六步减为五步，删去「把下一步写进落盘文件」（未指明文件，且与「`state.yaml` 不记步骤进度」冲突 —— 下一阶段已由 `phase` 落盘）。「阶段名的合法值」一节与衔接无关，迁至 `docs/specs/2026-09-19-phase-truth-unification-design.md` §九；压缩动作表（五平台 × IDE / CLI 形态）连同 `CONTEXT_COMPRESSION_ACTION` 的生成规则从设计文档内联进本文件「压缩动作表」，技能不再需要跳到 `docs/specs/` 才能看懂提示语里的动作从哪来
- **阶段出口与 auto-transition 协议对齐**: `state next` 手动模式的 `HINT` 原写「请新开会话并执行 /<技能全名>」，把技能名当命令、且与协议相反（coding 族应从入口技能进入、由 `intake` 转交，不直接加载下一技能）；现按族区分：coding 族提示「新开会话并从入口技能进入，由 intake 转交」，其余四族提示「新开会话后加载 <技能名>」，技能名不再加斜杠。prd / testing / prototype / debug 十个阶段技能的出口样例原先仍是旧形状「下一步：/<SKILL>（建议新开会话 | 可同会话继续）」，现统一改为协议层级 C 的「只告知」一套：`<SKILL>` 与「操作」行按 `NEXT` 取自 `state next` 输出，技能正文只填状态行与「恢复」行。顺带修掉三处过期内容：`tasks` Step 3 引用本协议里不存在的「同级原则」、`prd refine` 恢复清单仍称 `state.yaml.phase` 为「非权威镜像」、`config.example.yaml` 的 `auto-transition` 注释仍写「输入下一技能名」。skill version：tasks 0.5、prd discovery 0.11 / draft 0.7 / refine 0.7、testing discovery 0.2 / draft 0.2 / refine 0.2、prototype blueprint 1.2.0 / build 3.8.0
- **技能不再复制衔接协议**: 16 个阶段技能（coding 的 specify / plan / design / tasks / build / verify，四族的 10 个）各自带着同一份「## 自动衔接下一阶段」小节（指向协议的说明 + `state next` 命令）和一条恢复节末尾的纯指针「用词、模板见 `auto-transition.md`」，内容全部来自 `assets/zh/policies/auto-transition.md`，违反协议自己定的「技能正文只填自己的读什么 / 从哪继续」。现两处删除，出口只留一句显式指令「运行 `state next`，`read_file ./policies/auto-transition.md`，按层级 C 模板输出衔接提示」加技能自己的状态行与恢复行；指向协议的位置由三处变一处，但从被动提及改成显式读取，不读协议自己编提示语的情况反而更难发生。链路终点技能（三个 `ship`、`debug/closeout`）保留「不调用 `state next`」一节，那是技能自己的事实。skill version：coding specify 0.3 / plan 0.6 / design 0.4 / build 0.6 / verify 0.9（四族 10 个已在上一条升过，同一版本不重复升）
- **ship 不再做分支管理，交付边界改为「代码在功能分支上」**: `ship` Step 3 原是分支收尾——调用外部技能 `superpowers:finishing-a-development-branch`，把功能分支合回 `origin/HEAD`（即 main）。接入 git-flow 后这条路与分支模型直接冲突：功能分支应合回 develop，而合并是用户的 `git flow feature finish`，不该由 ship 代做。现 Step 3 改为只读核对（当前分支 = `worktree.branch`，不符则阻断、不代为切分支），原本的整合选项与「丢弃」一并退役——丢弃 = 删分支，属于分支操作，与「ship 不碰分支」一致，不想要任务时由用户 `git branch -D`。Step 4 收窄为「脏检查 → 先合回产物、再移除 worktree、最后主目录 `git switch` 回功能分支」：删去「未合并时询问」「rebase 到主干后 ff 合入」「保留 worktree」三条分支，不再 `git branch -d`；第三步失败（主目录有会被切换覆盖的改动）时停止并报告，不代为 stash 或强制切换——此时 worktree 已移除、代码已在功能分支上，用户处理后再切分支即可，不必重跑 ship。两种隔离模式收尾后主目录都停在功能分支上，交付摘要给出 `git flow feature finish <task_id>` 作为下一步，并在 Step 7.1 清理后检查工作区。Step 2.5 的提交范围改为**排除 `.polaris/`**（原先写的是「`.polaris/` 是否入库由项目 `.gitignore` 决定，本步不替项目判断」）：`.polaris/` 是 Polaris 运行态（游标 / 锁 / 任务档案），提交进去后 7.1 清理任务档案会留下一批待提交的删除，挡住随后的 `git flow feature finish`——本仓库里被跟踪的 `.polaris/.locks/task-state-c-1.lock` 就是这么来的。现与分支准备的清场提交同一口径；项目若确实想把 `.polaris/` 纳入版本管理，由用户自己提交。连带两处：Step 2.5 的「是否需要提交」检查与 Step 4.2 的脏检查同样排除 `.polaris/`；Step 4.3 的 `git worktree remove` 改带 `--force`——worktree 里留着未跟踪的 `.polaris/`，不带会被 git 拒绝，而 4.2 已确认 `.polaris/` 之外没有未提交改动、产物也已合回，所以是安全的。`runtime.ship.merge_strategy` 字段删除（取值 `local-merge|rebase-ff|pr-only|abandoned|n/a` 全部失去意义），`harness_sync` 去掉 `skipped_worktree_retained`，`worktree.status` 的收尾值改为 `removed`。H9 由「三段式」改为「两段式」并加「禁止删功能分支 / 合并进 develop」；`polaris-sync.md` 的触发条件与步号、`ship-lock.md` 的共享资源清单、`docs/design/coding-workflow-flows.md` 的流程图与决策点表同步。skill version：ship 0.4 → 0.5

### Fixed

- **Trae IDE 形态的压缩提示只有「手动」两个字**: `platforms.ts` 里 `trae` 的 `compressionAction.ide` 一直是占位值 `'手动'`，与 `trae-cn` 的完整描述不一致；Trae IDE 下 auto 衔接提示语注入给用户的就是「请压缩上下文（手动）」，用户不知道该点哪。现 `trae` / `trae-cn` 统一为 `手动点击 “压缩”按钮`，`subagent-capability.test.ts` 两处断言同步，`auto-transition.md` 的压缩动作表对齐

### Tests

- **worktree 容器迁移与 git 初始化的回归防线**: `worktree-create` 覆盖容器落在项目内 `.worktree/` 并登记进 `.git/info/exclude`、`git status` 不报容器、不写 `.gitignore` 或产生提交、非法 change_id 不建容器；`install/layout` 覆盖 `getWorktreeRoot` 的路径推导、容器首次创建 / 再次返回已存在 / 同名位置被文件占住时报失败、git 仓库内登记 exclude 且重复调用不重复写、非 git 目录照常建容器、旧容器名 `.worktrees` 不再出现；新增 `git-init` 覆盖 `git init -b main|master` 建仓与主干分支名生效、嵌在父仓库里视为已托管、目录不存在时失败并带原因、`--yes` 取缺省 `main`。受影响的 4 个既有测试文件按新位置同步（容器在项目内，随临时项目一起清理）
- **git-flow 检测与功能分支的回归防线**: 新增 `git-flow` 覆盖三个配置键的读取、缺 `gitflow.branch.develop` 即判未初始化、前缀按仓库配置读、只建分支不切换 / 切换并带走未提交改动、本地无 `develop` 时退到 `origin/<develop>`、两处都没有时失败、分支已存在不改名、未初始化时失败；`worktree-create` 改为覆盖检出已存在的功能分支、前缀不写死、分支不存在 / 主目录停在目标分支 / 未初始化 / 非法 task_id 四种阻断；`task-entry` 补「已 git 化但未 git flow 初始化 → exit 3」

### Removed

- **退役「合回主干」链路**: 运行时命令 `worktree-merge-status`、`worktree-rebase-ff`（含 `core/hooks/worktree.ts` 的 `merge` / `rebase` 与 `assets/shared/scripts/` 下两个薄包装）——它们回答的是「功能分支合没合进主干」，git-flow 下这个问题不再由 Polaris 回答，ship 的脏检查改为直接 `git status --porcelain`。`ship/policies/finishing-a-development-branch.md`（本版本开发期间由外部技能转化而来、从未发布）随 Step 3 退役一并删除。`runtime.ship.merge_strategy` 字段从类型（`task-state.ts`）与模板中删除。hotfix 族仍在用的 `hotfix-branch-create` / `git-branch-merge` 不在本次范围——它们的「主干」仍是 `main` / `master`，git-flow 下应为 `git flow hotfix start`，另行处理

## What's Changed [0.11.0] - 2026-11-30

### Fixed

- **verify 不再把「本 change 的改动未提交」判成硬闸门失败，提交动作补回 ship**: `build` 按约定不提交、`tasks` 模板禁止子任务提交、四处资产写「提交交给 ship」，但 ship 全文没有提交步骤，而 verify Step 2 又把属于本 change 的未提交改动判为失败并指回 build —— 正常走完 build 的任务必然在 verify 入口被拦，按提示回 build 也不被允许提交，形成死循环（运行时代理还会自行编出「回 build 补提交」的选项）。现 verify Step 2 改为「登记工作区状态」：只登记、不阻断、不提交；证据里的 commit SHA 在工作区不干净时写成 `<HEAD SHA>+dirty:<工作区指纹>`（指纹 = 已跟踪 diff + 未跟踪文件内容的摘要，算法唯一出处为 verify Step 2），其余「命令 + 退出码 + 输出摘要 + commit SHA」的证据口径不变。ship 新增 Step 2.5「提交本 change 的改动」：终验通过后、分支管理前，工作区不干净时展示提交信息草稿与改动文件数，三选一（代提交不 push / 用户自行提交 / 先放着），提交范围与 debug 族 closeout 的 `git add -A` 同口径；HARD-GATE 禁止跳过该确认，交付摘要与退出条件同步列出。`docs/design/coding-workflow-flows.md` 的 verify / ship 流程图与决策点表同步。skill version：verify 0.8、ship 0.3
- **coding 评审报告统一由 SubAgent 直接落盘**: plan 一次性主审、分段主审的各段报告与 Mode A 批内审查，以及 design / tasks 主审和三者 Outside Voice，均改为子代理自写 `output_path`；主代理只校验 `artifact_path`、回读实际报告并消费结论，不再代写、补写或覆盖报告。同步移除 `doc_review` 的绝对禁写冲突、OV 全文代写和跳过时修改主审报告的通道；批内无效产出不写 `review-log.md`、不计轮次、不冻结，按既有决策协议选择重试、跳过或阻断。plan 分段主审的最终跨段报告仍由主代理汇总生成。skill version：plan 0.5、design 0.3、tasks 0.4
- **build 技能补齐 implementer 派发契约的三处缺口**: build 的 implementer 不经 `subagent-dispatch`、靠最终汇报文本返回结果，此前派发层失败（未返回 / 超时 / 宿主报错）无规则可循、状态词与 dispatch 词表无映射、单批派发缺少出口强校验。现新增「派发层失败」规则：先核对磁盘实况（`tasks.md` 勾选 + git status），原因复用 `runtime.build.pause_reason` 落盘，再按决策协议二选一（同模式重派续跑 / 阻断交人工），禁止静默重试，不提供中途切换派发模式（`build_mode` / `batch_dispatch` 在 Step 2 一次确定，改模式只认用户主动要求）；显式声明 `completed` / `paused` / `errored` ↔ `DONE` / `BLOCKED` / `FAILED` 的映射，build 内不混写；单批派发补与逐批同口径的出口强校验（完成数 + 无越界，不靠 implementer 自述）；Step 6 明确续跑后完成数以 `tasks.md` 勾选状态为准、不按各次汇报相加。不接入 `subagent-dispatch`（宿主直派是 H13 许可路径），不新增 state 字段。同步修正 Step 3 探测退化转 inline 的落盘：此前仅进入本会话执行而 state 仍记 `subagent_dispatch`，现将 `runtime.build.build_mode` / `workflow.build_mode` 一并改写为 `inline`、`batch_dispatch` 置回默认 `false`（两个退化触发点共用），Step 6 校验 3 相应移除「退化」例外。skill version：build 0.4

- **决策点未调用询问工具就掉文本降级**: 平台注册表命中（如 `trae-cn` → `AskUserQuestion`）时，策略仍留有「无询问工具 → 直接降级」的自判分支，模型可凭「本会话大概没有这个工具」预判直接输出文本选项，人工决策点失去选择框；现 `ask-question-react.md` 与 `decision-point.md` 收紧为「已发出调用且失败」或「选项超限」两种触发，未调用不得降级，降级须先写明触发原因并附宿主返回的错误原文；`flow.md` 内联口径同步对齐
- **条件依赖的子问题与工具模式冲突**: `build` Step 2 原要求「一次性」询问 `build_mode` / `batch_dispatch` / `review_mode`，但 `batch_dispatch` 是否要问取决于 `build_mode` 的答案，工具模式下无法同轮发出；现 `ask-question-react.md` 新增「条件依赖」拆问原则（前一问单独一轮，后一问与其余子问题合并下一轮），`build` Step 2 改为两轮：第 1 轮只问 `build_mode`，第 2 轮合并 `review_mode` + `batch_dispatch`（仅派发模式带）

### Tests

- **询问策略降级契约**: 新增 `ask-question-policy.test.ts`（5 个用例）守住注册表命中时须先发真实调用、降级只认两种触发、降级须写明原因附错误原文、条件依赖子问题不得同轮，以及 `decision-point.md` 与 `flow.md` 的口径一致；`coding-build-dispatch-contract.test.ts` 补 Step 2 两轮询问的断言并把版本断言升到 0.5
- **coding 评审落盘契约**: `coding-review-output-contract.test.ts` 以 7 个用例覆盖主审、批内审查与 Outside Voice 的 SubAgent 自写和主代理只读边界、派发前目录准备、共享回读门禁、无效产出不计轮次且不冻结，以及 plan 分段最终汇总例外，防止恢复主代理代写或破坏批次轮次语义
- **build 派发契约**: `coding-build-dispatch-contract.test.ts` 以 11 个用例覆盖派发层失败规则存在且禁止静默重试、失败处理只复用 `pause_reason` 不新造 state 字段、不提供中途切换派发模式、退化转 inline 同步改写 state 且校验 3 不留例外、状态词表映射、implementer 返回契约不混入 dispatch 词表、单批与逐批派发均有出口强校验、续跑后完成数以勾选状态为准

## What's Changed [0.10.0] - 2026-11-25

### Added

- **`polaris init` 新增生成项目级 AGENTS.md**: 初始化时可勾选（或 `--agents`）生成项目级 AI 协作文档 AGENTS.md（供 CodeBuddy / Claude Code / Cursor 等读取）。勾选后自动探测项目技术栈 / 包管理器 / 框架 / monorepo / 常用命令 / 顶层目录结构，按通用 AGENTS.md 最佳实践生成「项目概述 → 常用命令 → 目录结构 → 编码规范 → 测试规范 → 提交规范」；内容随 init 语言输出中文 / 英文。已存在 AGENTS.md 时按 `--overwrite`（覆盖）→ `--skip-existing` / `--yes`（跳过）→ 交互确认的优先级决定是否覆盖（默认不覆盖，防误删用户手改内容）；仅 project 范围生效，`--yes` 非交互缺省不生成；空项目（未检测到技术栈清单 = 未建立工程结构）跳过生成并提示引导，避免产出「技术栈未知 + 通用空话」的误导性文档
- **verify 技能新增「测试削弱检测」**: 原 Step 7.2 三段判读的 c 段只查「删测试 / 加 skip / 注释断言」，漏掉更隐蔽的「改断言变宽松 / 改期望值匹配 bug / 改测试数据」——AI 靠改松判卷标准骗绿灯（Harness 官方 Trust Gate 抓的 reward-hacking 典型案例）。现 c 段升级为「测试削弱检测」并补齐方向性判读：删 / 禁 / 注释默认 Critical（除非能证明覆盖代码本次同步删除），改断言 / 改数据默认列清单交人工确认（防误杀 spec 变更导致的合理改断言）；判定口诀是「更容易过」而非「改了测试」。检测范围从单元轨专属扩展到契约 / 集成 / 功能轨（Step 11 / 12 显式声明 c 段仍生效，Step 13 经「判读同 Step 11」继承）
- **codereview 技能新增「排查指引」段**: 报告模板新增可选节「排查指引」（§6），rubric 补对应判据——只对复杂根因的 Critical / Major（缓存 / 并发 / 时序 / 配置 / 异步等「看着对、跑起来才错」的问题）写，每条格式「如果 [症状] · 大概率在 [位置] · 看 [字段 / 方法 / 日志]」，禁止「如果出问题就看代码」这类水话。给未来接手的人留一张排障地图（借鉴 Harness peer-reviewer 的「排查指引」设计），不计入评分但空洞需返工
- **retro 技能新增「健康度仪表盘」**: 复盘报告新增「健康度仪表盘」节，对 5 个 scorer（audit-violation-rate / constitution-violation-count / test-coverage / complexity / doc-sync）的最近值做 🟢🟡🔴 分级（🟢 ≥80 · 🟡 60–79 · 🔴 <60，0–100 越高越好，🔴 线与 verify 的 `thresholds.solo.warn_below=60` 对齐）并算环比（±5 内持平，单条记录写「—」）。把原先平铺的 scorer 趋势表升级为「一眼看健康状态 + 变好变坏」的仪表盘（借鉴 Harness 五维健康度设计，按 polaris-flow 已有 scorer 维度重定义，不照抄五维口径）
- **verify 技能强化功能测试实物验收**: Step 13 补三处「防假收官」检查——① 运行态新鲜度前置（连已运行服务时校对实例是否 STALE，防测了旧服务）；② 深度点击（E2E 不只 goto 顶层 URL，按 spec 用户故事真实点击走完入口页→子页→子交互，查子页所有接口）；③ 真实服务实物（涉真实外部服务时必须跑至少 1 次真实调用拿 runId/traceId 证据，mock 反向契约 grep 0 命中）。Step 16 补「UI 实物验收」（涉 UI 的 change 需肉眼验收 + 截图 ≥2 张）。借鉴 Harness L1 门禁的 4.0/4e/4f 设计，按 polaris-flow 的「环境由项目负责」原则落地为轻量可选项
- **tasks 技能新增「人工验证节点（HV）」**: 规划阶段显式标出 HV——涉真实外部服务或用户可见 UI 的 change 须列 ≥ 2 个（首个用户故事 MVP + 收官前），纯内部重构写「无」。tasks.md 头部新增「人工验证节点」清单，厘清分工：HV 是规划时布点、verify Step 16 是验证时收口。防「执行代理一路自动跑到收官才让用户验收」（借鉴 Harness planner 的 HV 强制识别）
- **verify 技能新增「模块边界检查」**: 新增 `policies/boundary-scope.md`，定义可选的 `scope.yaml`（in_scope / out_of_scope 模块路径前缀）——存在且非空时，Step 15 走读 diff 检查 in_scope 是否新增对 out_of_scope 的跨模块引用，命中记 Major。防「改 A 模块顺手让 A 依赖了本该冻结的 B 模块」（借鉴 Harness 的模块边界纪律）。刻意轻实现：LLM 走读非机械 sensor（不写依赖图扫描脚本、不建 boundary-reviewer sub-agent、不引入 known_violations 防扩大），均留挂点
- **verify 模块边界检查补机械扫描 + known_violations**: 新增 `scripts/boundary-scan.mjs`（语言无关提取 import/require/use/include 并按 out_of_scope 目录名片段粗筛），scope.yaml 新增 known_violations 基线字段，检查规则从纯 LLM 走读升级为「脚本粗筛 + LLM 复核 + known_violations 对照」（NEW/EXPANDED 记 Major，KNOWN 不阻断）
- **build 技能新增 HV 暂停 + tasks 补触发点标记**: tasks 的 HV 触发批次标题加 `<!-- HV-M 触发点 -->` 注释，build 逐批循环（4.A.2）在该批完成后暂停等人工验证（通过才落盘游标、不通过回本批修复），补上增量 D 遗留的「HV 执行暂停」一环
- **coding 工作流支持技术型需求（`requirement_type` 维度）**: 新增正交维度 `requirement_type`（business-业务型 / technical-技术型，顶层字段、缺省 business、与 `kind` 平级），intake 准入时判定落盘，各阶段按它分派澄清对象与交付语义。入口准入（`requirement-admission`）三分类扩四分类，新增「技术建设」态（封装二方库 / 业务组件 / 中间件），放行并落 technical；风险一票补「对外 API / 契约变更」「并发 / 性能敏感链路」两条（intake 与 specify 同源同步）。specify 新增技术澄清维度（API 契约 / 封装边界 / 消费方 / 兼容性 / 错误语义 / 发布物，落 `policies/technical-clarify.md`，与 `workflow.mode` 的澄清强度正交）；plan 的 specs 对 technical 切契约规范措辞（MUST / SHALL 不变量 + 契约场景），纯内部重构允许 skip_specs 不硬编 requirement；design 专项预检新增「技术组件」面（接口契约 / 错误语义 / 并发安全 / 兼容演进 / 性能预算 / 可观测性，配套 `technical-component-design-template.md`）；verify 契约测试对 technical 以 public API 为契约源并补兼容性验证（下游消费方替换无回归）；ship 对 technical 生成发布物（changelog 条目 + 语义化版本建议 + 发布说明，只生成不自动发布）。解决技术型需求被入口误判为「非开发输入」、澄清维度错配、specs 空转、design 专项缺技术面、ship 无发布语义五个断点

### Changed

- **ask-question-react 策略精简冗余**: 同一规则此前最多重复 5 处（「超限 → 文本降级」在硬上限 / 能力差异表 / 核心原则 / 工具调用规范 / 失败降级小节各说一遍；「先真实调用再降级」「决策点内合并」「等待阻塞」「不硬编码工具名」等均重复 3–4 处），维护时改一处漏一处易口径漂移。现收敛为「每条规则一个权威定义 + 其余位置引用」：降级触发与流程唯一收敛在「失败 / 超限降级」小节（含「先发出一次真实调用、不得预判降级」）；「能力差异处理」与「拆问原则」两表合并为「拆问与能力适配」一张表（平台能力与拆问动作本是同一决策的两面，multiSelect / 条件依赖 / 等待阻塞各留一处）；核心原则压缩为纯索引；「单次询问呈现要求」删去与拆问表重复的「等待阻塞」条；修复「调用方 SKILL 职责」双 `4.` 编号错误与适用范围的行内粘连。所有降级纪律措辞原样保留，契约测试 5/5 通过
- **询问工具注册表查表源改用 SessionStart 注入的 PLATFORM_ID**: `policies/ask-question-react.md` 与 `commands/flow.md` 内联注册表原先指示读 `.polaris/config.yaml` 的 `platforms` 列表取第一个命中项——该机制已被 SessionStart hook 注入的运行时环境取代（会话上下文注入 `PLATFORM_ID`，并落盘 `.polaris/.cache/runtime-env`）。现统一改为：优先取会话注入的 `PLATFORM_ID`，未注入时（hook 未运行 / 上下文被压缩）读 `runtime-env` 的 `PLATFORM_ID` 行兜底；为空或未登记仍走文本降级。注册表工具名与能力列不变
- **decision-point 协议增补审批职责与轮次上限**: 新增「审批职责」节——默认审批人 = 当前会话用户，多人协作时按 需求方（语义/范围/验收）/ 技术负责人（方案/选型/档位）/ 实施者（执行方式/交付/归档）三角色分工，与 verify 内部既有「配置确认者/验证者/裁决者」细粒度切分不冲突（本表回答跨阶段、它回答 verify 内）。新增「轮次上限」总则——交互确认类 ≤3 轮、修复类 ≤3 轮，超限转停止条件或升级用户，收口此前分散在各技能的轮次口径
- **intake 入口升级提示改非阻塞预警**: 入口判档「粗判更高」原先按决策点制造确认，但它不落盘、不改任何已建任务状态（权威判档在 specify 出口），本质是预警——现改为非阻塞提示「信号表显示更像 X，specify 出口将权威复核」，不再制造确认
- **plan 去除与 specify 的重复确认**: plan Step 3.3「用户最终确认 intention」原先与 specify Step 5.3 对同一份已锁定文档双重确认——现降级为仅在 fallback（无 intention、以原始 prompt 为输入）时确认，文件完整路径直接进提案
- **build 代码审查模式改档位派生**: review_mode（off/standard/thorough）原先在 normal/strict 档人工选，与「只是选强度的询问改由档位派生」原则不一致——现按 current_tier 派生（critical→thorough、standard/trivial→standard），展示选项表 + 弹单选确认（推荐项 = 派生值，label 附 current_tier→review_mode 映射），不再作强制询问的必经决策点
- **`worktree-create` 自动补齐 change_id 的 hash 后缀**: 原先 `change_id` 必须严格匹配 `^[a-z][a-z0-9-]+-[0-9a-f]{6}$`，任务名不带 6 位 hex 后缀时直接阻断，导致 plan / diagnose 阶段用 `fix-login-bug` 这类名字建 worktree 必然失败。现改为无后缀时直接在名称后追加 `randomBytes(3)` 生成的 6 位 hex、已有后缀原样保留，增补后再校验一次格式。后缀只作用于 `.worktrees/<id>` 目录名与 `feature/<id>` 分支名（防同名任务撞路径 / 分支），任务目录、快照目录与 `state.yaml` 路径仍用传入的 `change_id`——`resolveTaskStatePath()` 按调用方持有的 `task_id` 定位状态文件，若连任务目录一起改名，主仓目录会找不到、state 写不进去、后续 `--task-id` 全部读空。非法字符（大写 / 下划线 / 路径穿越）仍阻断

- **plan 主审重审改增量闭环核验**: 原先主审消化（5.4）要求修订后「重跑 5.2」全量重读四件套 + 逐条对照 R1 裁决，R2 与 R1 成本相同、叠加 Flash 小窗口易打满。现派发 task_description 增 `PriorFindings` 字段（R1 findings 清单 + 修订点，仅 R2 提供），`openspec-artifact-review-agent` 新增「R2 增量核验」模式：收到 `PriorFindings` 时只读修订点做 diff 扫描、逐条判 `CLOSED`/`NOT_CLOSED`、仅新引入问题才新增 finding，不再全量重读

- **Outside Voice 输入改 findings 摘录**: OV（`openspec-review-agent`）原先要求「读主审报告全文 + 读完全部材料」，形成 R1→OV→R2 级联，材料行数 ×3 灌入小窗口。现改为优先读主审 findings 摘录（task_description 的「主审发现摘录」节）、按需读 findings 引用到的材料章节或 `PrimaryReport` 对应节，不要求通读全文

### Fixed

- **plan 分段派发措辞消歧义**: Step 5.2「同一 `openspec-artifact-review-agent` 按顺序派发 3 段」易被读成"同一个 Agent 会话连跑三次"——实际是同一 agent 定义分三次独立派发，每段一个新 subagent 任务、段间零记忆（subagent-dispatch 无状态单次派发）。现改写为明确表述，并补一句「为什么段 2/3 需要注入 UpstreamSummary」的因果说明（有记忆就不需要注入），防后续维护者按"同一会话"误解该机制。skill version 0.3 → 0.3.1
- **SessionStart 注入技能根锚点（SKILLS_ROOT / SKILLS_LAYOUT）**: SKILL.md 内 `./policies/xxx.md` 这类相对引用原先没有解析锚点——runtime 只注入 PLUGIN_ROOT（插件公共根，装 scripts/templates 等）与 REPO_ROOT，而 Trae 等平台加载技能时对文件内的相对路径不做任何改写，Agent 只能凭猜测拼技能目录（实测会把插件根当技能父目录、再臆造一层 `skills/`，拼出既不 flat 也不 nested 的路径），Read 失败后只能靠 Glob 全量检索兜底（1 次失败 Read + 2 次 Glob）。现 SessionStart 注入新增 `SKILLS_ROOT`（技能安装根 `<contextDir>/skills`，由 core 层 `getPlatformSkillsDir` 计算）与 `SKILLS_LAYOUT`（flat/nested，按平台查 `getSkillsLayout`），并把 additionalContext 引导语中误导性的 "prefer $PLUGIN_ROOT" 替换为明确的路径解析规则：脚本与插件公共文件用 `$PLUGIN_ROOT`；SKILL.md 内 `./xxx`按布局解析——flat →`${SKILLS_ROOT}/<frontmatter name>/xxx`（flat 下技能目录名 == frontmatter `name`），nested → `$PLUGIN_ROOT/<family>/<name>/xxx`。Agent 用 frontmatter `name`+`SKILLS_ROOT` 即可零猜测命中技能内文件。runtime-env 文件同步多出这两行，技能兜底读取按行取 KEY=value，增量兼容
- **coding 族修复人工验证节点（HV）闭环断裂**: HV 暂停检查原先只写在 build 分批派发（4.A.2）路径，单批派发（4.A.1）与 inline（4.B）模式完全失效——而 build Step 2.3 默认推荐单批派发，导致涉真实外部服务 / UI 的 change 规划的 ≥2 个 HV 在默认路径下永远等不到人看。现将 HV 收口上移到 build Step 4 共同出口（4.C）：分批模式保持批间暂停，单批 / inline 模式在全部完成后一次收口。同时补齐 verify Step 16 缺失的「HV 清单逐项签收」动作，兑现 tasks 承诺的「验证收口」——三环「tasks 布点 → build 触发 → verify 收口」现已闭环

- **`polaris init` 交互输出默认中文**: 此前 init 的输出语言取 `--lang`，未传时落到 i18n 的英文兜底，导致 banner / 安装范围提问 / 技能语言提问全英文，与 `polaris --help` 默认中文的口径不一致。现默认中文，`--lang en` 时输出英文

- **review agent 补 Write 工具、报告改自落盘**: 4 个评审 subagent（plan-review / openspec-review / tasks-review / design-review）的 `tools` 均无 `Write`，而派发契约（subagent-dispatch 回报契约 + 各 coding 技能 `output_path` 约束）要求「报告写入文件后只回报路径」——矛盾致评审报告只能经回复全文回流主代理，叠加 `DeepSeek-V4-Flash` 小窗口，plan 分段主审（尤其 Segment 3）上下文打满。现 4 个 agent 补 `Write`、正文「严禁副作用 / 只读」精确化为「仅写 `output_path` 报告、不修改评审对象」、删除 3 个 agent 结尾「主代理负责落盘」退让语、同步 `outside-voice.md` 落盘表述。报告由 agent 自落盘、只报路径，主代理侧立省报告回流 token

- **trae IDE 压缩动作描述与注释一致化**: Trae IDE 的上下文使用率面板压缩按钮仅 SOLO Agent 可用（注释已声明但配置未同步），`trae.compressionAction.ide` 由「点击上下文使用率面板上的「压缩」按钮」改为「手动」，`subagent-capability.test.ts` 两处断言同步（ide 取「手动」，形态未知合并为「手动；或 输入 /compact」），修复构建检查失败

### Tests

- **SessionStart 路径注入**: `session-start-paths.test.ts` 新增 SKILLS_ROOT 字段映射、flat（trae）/ nested（claude）布局注入、未知平台回退 nested 三个用例，并断言 additionalContext 含「Path resolution rules」解析规则文本；`session-start.test.ts` 的 `paths` 全量断言补 `skillsRoot` 字段
- **worktree-create 后缀补齐**: 新增 `test/ts/worktree-create.test.ts`，覆盖无后缀自动补 6 位 hex（且 worktree 内任务目录名不变、主仓副本改名为 `.snapshot`）、已有后缀原样使用、非法 `change_id` 仍阻断且不建目录三个场景

## What's Changed [0.9.3] - 2026-11-23

### Added

- **依赖登记表与安装分派层**: 新增 `src/core/deps/registry.ts` 作为「polaris 需要从外部获取哪些组件」的唯一声明源，合并此前分裂的三份清单（`assets/sources.ts` 的 `SOURCES`、`integrations/bundled-skills.ts` 的 `BUNDLED_SKILL_SPECS`、`install/channels.ts` 的 `CHANNEL_COMPONENT_IDS`）。每条声明自带安装方式（`method` 判别联合：`npm-cli` / `npx-skills` / `github-copy`）、已装判据（`probe`）、本地保底载体（`fallback`）、重要度（`required` / `recommended` / `optional`）与版本追踪开关。配套新增 `deps/probe.ts`（判据执行器）与 `deps/install-dependency.ts`（安装分派器），把原先散在三处、各写一遍的「在线 → 镜像 → 本地」回退链统一到一条分派路径上。增补同类依赖（再引一个 GitHub 技能目录或 npm 全局 CLI）只需在登记表加一条 record，编译器的判别联合与结构性测试会拦住漏字段；引入全新安装范式（pip / zip / brew）仍需新增一个 `method.kind` 分支与 installer，这是有意保留的边界。**Polaris 自身不在表内**——它随 npm 包分发、由 `core/install.ts` 按平台落盘，没有「获取」这一步，其已装判据独立为 `probe.ts` 的 `POLARIS_SELF_PROBE`
- **`install.local-paths` 覆盖附带技能**: 本地目录通道的组件清单改为从登记表派生（非 bundled 即可配置），顺带补上 archify / diagram-design 此前无法按组件指定本机源码目录的缺口——它们只能靠 `POLARIS_BUNDLED_SKILLS_SOURCE` 整批覆盖源根。现支持 `install.local-paths.archify` 或 `POLARIS_ARCHIFY_PATH`，单条目录会先拷进 `~/.polaris/components/bundled-skills/<id>/` 再随平台分发，组件目录仍是唯一载体

### Changed

- **`polaris init` 改为表驱动编排**: 原先 OpenSpec / Superpowers / Codegraph / Diagram / Polaris 五段手写流程（各段自行推日志、判状态、写 lock、打失败原因，约 130 行同构代码）改为遍历登记表的循环。新增依赖不再需要改 `init.ts`。`prompts.ts` 的平台动作计划由四个硬编码字段（`polarisAction` / `spAction` / `osAction` / `codegraphAction`）改为 `actions: Record<depId, ComponentAction>`，交互提问范围由重要度推导（`optional` 不拦人），与原有「只问四个主组件」的行为一致
- **依赖失败语义按重要度分级**: 安装结果汇总从「平台失败 / Superpowers 失败」两档改为 `required` / `recommended` / `optional` 三档，分级来自登记表而非各组件自己的代码分支。Superpowers 归入 `required`（多数技能的 subagent 派发依赖它），Codegraph 为 `recommended`，图表技能为 `optional`。init 结束时的汇总按档位分别以红/黄/灰输出
- **`polaris update` 的依赖清单从登记表派生**: `UPDATE_DEPENDENCIES` 不再硬编码 `openspec / superpowers / codegraph`，`--only <dep>` / `--skip <dep>` 自动覆盖新增依赖；尚无自动升级实现的依赖会明确提示「请重新执行 polaris init」，不再静默跳过
- **`polaris update` 的依赖升级改为表驱动**: deps 分支原来为每个组件手写一段 `if (plan.deps.includes('xxx'))` + 专用探测 + 专用安装调用（三段近乎同构，新增依赖不会自动获得升级能力），现改为遍历 `plan.deps` 逐条按登记表声明执行：探测上游版本由新增的 `deps/latest-version.ts` 按 `method.kind` 分派（`npm-cli` 查 npm registry、`npx-skills` 读仓库 tag、`github-copy` 不参与版本比较），安装统一走 `acquireDependency` 的 installer 分派。新增一条 `npm-cli` / `npx-skills` 依赖后 `polaris update --only <新id>` 即可真正升级，`update.ts` 不用改。探测与安装共用同一份 `resolveInstallChannelConfig()` 结果，避免「查到的版本」与「实际装到的版本」来自不同仓库。真实差异未被「合并成一次调用」抹平：codegraph 在 update 场景要连已装 CLI 一起重拉 @latest（init 场景不需要），为此 `acquireDependency` 新增可选的 `AcquireOptions.upgradeInstalled`，仅由 codegraph 分支透传给 `installCodegraph` 的 `upgradeCli`，installer 签名未动；openspec 的 `Platform[]` 与 superpowers 的 `string[]` 差异本就在 `acquireDependency` 内部消化，update 侧不再自行转换。判定与写锁语义原样保留：`up-to-date` / `unreachable` / 需安装三种结果各有日志与结果记录，安装失败仍不写版本（下次 update 才会重试），`--force` 仍绕过版本比对；`github-copy` 若因声明改动进入依赖清单，明确提示「暂无自动升级实现」并记 `skipped`，不静默跳过
- **`polaris init` 不再每次重装已装的 OpenSpec CLI**: 原先 `ensureOpenSpecCli` 里的 `alreadyInstalled` 只用来把日志词从 `Installing` 改成 `Upgrading`，随后照样执行 `npm i -g @fission-ai/openspec@latest`——机器上早就有 CLI 也每次联网改全局，内网或 registry 不可达时要先白等 npm（120s）+ git + 本地三条通道依次失败，才走到「沿用既有版本」的兜底。现与 codegraph 的 `ensureCodegraphCli` 对齐：已装且未要求升级时直接返回 `ready`，只跑项目侧的 `openspec init` 落盘；CLI 升级改为由 `polaris update --only openspec` 显式触发（`AcquireOptions.upgradeInstalled` 透传到 installer 新增的 `upgradeCli` 形参，`installOpenSpec` 其余签名与调用点不变）。判定抽成纯函数 `resolveOpenSpecCliAction`，5 条单测覆盖「未装 / 已装 × 是否要求升级」。三通道全失败且原本已装时仍保留 `OpenSpec upgrade failed, using existing version` 兜底，不阻断项目初始化
- **包名与超时收敛到声明**: `@fission-ai/openspec` / `@colbymchenry/codegraph` 的字面量此前散在 init / update / uninstall / 两个 installer 共 5 处，现统一从 `method.pkg` 取；`npm i -g` 的超时（120s / 180s / npx 300s）也改为随声明走，不再在各 installer 里写魔法数字
- **`hasSkills` 走 probe 判据**: 组件「是否已装」的判定从 `detect.ts` 的 switch + `SUPERPOWERS_MARKERS` 副本改为消费登记表的 `probe` 声明（只取 skills 目录部分，不因全局装了 CLI 就认为项目内已装）。`probe.ts` 与 `bundled-skills.ts` 共用 `BUNDLED_REF_MARKER` 常量，避免写入与读取的标记文件名分叉

- **`polaris doctor` 改为按依赖登记表逐条检查**: 此前只查 `openspec` 一条，`superpowers`（required）完全没检查，`codegraph` 与两个图表技能也不在诊断范围内；且 openspec 用 `isCommandAvailable` 只看 PATH，而 init 在全局 npm 目录不可写时会把 CLI 装到 `~/.polaris/cli/bin`，导致已装的被误报成缺失。现逐条走 `probeDependency`（与 init 完全同源的判据，多平台任一命中即算已装），按 `requiredness` 分级：`required` 缺失为 `fail`（doctor 以非零码退出，并给出 `polaris init` / `install.local-paths.<id>` 与本地保底载体路径的指引）、`recommended` 缺失为 `warn`、`optional` 缺失为新增的 `skip` 级别（空心圈、不告警、不影响退出码）。`DiagnosticStatus` 因此扩展为 `ok|warn|fail|skip`；dashboard `/api/check` 把 `skip` 归入 `ok`（面板只有三态，映射成 warn 会让可选组件缺失变成常态告警）

- **`polaris doctor` 增加基线漂移检查**: `openspec init` 的产物是项目里的技能与命令文件，不是指向全局 CLI 的引用——所以「项目技能的版本」等于上次 init 时那个 CLI 的版本。用户手动 `npm i -g @fission-ai/openspec@latest` 升级 CLI 后，项目里的 `openspec-*` 技能会静默过期，而 probe 只能回答「在不在」，回答不了「旧不旧」。现在 doctor 比对 `install-state.json` 的生成基线与 `openspec --version` 实测值（不走 `npm list -g`——用户级安装查不到），不一致时报 `openspec-skills` warn 并给出 `polaris update --only openspec` 的修复指引。任一侧不可比时**不判断也不输出该项**（宁可少报不误报）；忽略 prerelease 差异。superpowers 与 codegraph 不做此检查：前者 npx 通道无本地版本号（要比对得联网），后者项目产物是可重建索引

- **`polaris doctor` 诊断文案跟随 init 时选择的语言**: 此前诊断消息硬编码英文（部分中英混杂），init 选了中文的用户看到的是 `installed (required)` / `not found in PATH` 这类输出。现 `runDiagnostics` 增加 `lang` 参数，doctor 文案表（en / zh 双语）随判定逻辑放在 `core/doctor.ts` 内（core 依层不可 import `commands/i18n`，且 dashboard 也能用同一份表）；CLI 与 dashboard `/api/check` 均从 `.polaris/config.yaml` 的 `language` 取值传入，config 缺失时落 zh（与 `polaris update` 的取值约定一致）。`--json` 输出的 `message` 字段随之本地化

- **全部用户面命令的交互输出跟随 init 时选择的语言**: `polaris init` 之外的 5 个用户命令现在统一从 `.polaris/config.yaml` 的 `language` 取输出语言——`status` 此前硬编码英文（`Main repository:` / `Coding tasks` 等），`uninstall` 此前硬编码中文，`dashboard` 的启动横幅与错误提示中英混杂；现均双语化（`update` / `doctor` 已在此前条目落地）。语言解析收口为共享函数 `resolveProjectLanguage()`（`commands/i18n`），config 缺失时落 zh；`status` / `uninstall` / `update` 的 `--json` 输出保持机器可读、不本地化（status 的 `error` 字段维持 `not a git repository` 稳定值）。i18n 模块新增带 `{name}` 占位符插值的 `tf()` 助手与 40 余条 status / uninstall / dashboard 双语键

- **`polaris --help` 与子命令帮助跟随语言输出**: 此前 help 在命令动作之外输出，i18n 的懒加载（preAction）覆盖不到，描述与选项文案全部硬编码英文。现在 CLI 入口在注册命令**之前**解析语言（`.polaris/config.yaml`，缺失落 zh）并传入注册函数，6 个子命令的 description / argument / option 文案与 `update` / `uninstall` 的 after-help 全部双语化；Commander 内置的 `Usage:` / `Arguments:` / `Options:` / `Commands:` 段标题及 `display help for command` / `output the version number` 固定提示语由 `localizeHelpOutput()` 在 `helpInformation()` 输出层替换。`polaris-flow` 运行时入口（hooks/scripts 机器链路）不本地化

- **全局配置不再记录已装组件**: `~/.polaris/polaris.yaml` 的 `plugins` 段删除。它是全局框架配置，而组件按作用域落在各项目、记录在项目的 `.polaris/install-state.json`——全局再写一份是假多源。且原实现 `if (!overwrite && existed) return` 让该段从第二次 init 起永久冻结（实际数据里 `superpowers: failed` 挂了三个月），又是除 init 外无人读的死数据。模板与写入代码同步移除；已装机器上的残留由新增的 `removeYamlTopLevelKeys()` 在下次 init 时就地清掉（保留注释与其余配置，键不存在时不改写文件）。顺带把 `install.local-paths` 的写入从硬编码三组件改为遍历 `localPathComponentIds()`，新增依赖自动获得配置位

### Removed

- **`src/core/assets/sources.ts`**: `SOURCES` 数组与 `getSuperpowersSource` / `getOpenspecSource` / `getCodegraphSource` / `getPolarisSource` 全部移除（`getPolarisSource` 本就是死代码）。`SkillSource` 类型由 `registry.ts` 的 `SkillsPlacement` 取代，`installSource` 只接收落盘位置，不再持有依赖身份字段
- **`BUNDLED_SKILL_SPECS` 与 `CHANNEL_COMPONENT_IDS` 硬编码数组**: 改由 `githubCopyDependencies()` / `localPathComponentIds()` 从登记表派生
- **`bundled` 安装方式与 Polaris 自身条目**: 依赖表只描述「从外部获取什么」，`bundled` 这个 kind（只服务 Polaris 自身）随之失去用途一并移除；`install-dependency.ts` 的对应分派分支删除。Polaris 的已装判据搬到 `deps/probe.ts` 的 `POLARIS_SELF_PROBE`，`hasSkills(skillsDir, 'polaris')` 的 4 个调用点（doctor / update / uninstall / prompts）行为不变
- **`autoUpdateDependencyIds()`**: 与 `trackedDependencyIds()` 语义重合（差异原本只为排除 bundled 的 Polaris），合并为后者
- **`DependencyOutcome.version` 死字段**: 安装分派层自报的版本无人消费——init 写 lock 走 `resolveDependencyVersion(spec, outcome)` 从安装产物反查（npm 全局包版本 / 仓库 tag），update 写的是探测到的上游版本。保留它要让 openspec / codegraph 分支在安装成功后额外 spawn 一次 `npm list -g`（本机实测 0.75s/次），`update-deps` 回归用例因此从 73ms 涨到 5.7s。现 `DependencyOutcome` 只留 `status` 与 `errors`
- **`.polaris/skills-lock.json` 的 4 个死字段**: `lang` / `scope` 以 `.polaris/config.yaml` 为准、`installedAt` / `updatedAt` 无人消费，全部删除；语言与作用域不再在记录里留第二份真相

### Breaking

- **`polaris update` 的范围词表与默认行为重构**: `--only` / `--skip` 的可选值收敛为 6 项——`framework`（程序本体 + 全部资产五类，**并成为默认范围**）、`deps`（三方依赖组）、`all`、`openspec` / `superpowers` / `codegraph`（单个依赖）。两处不兼容：① 旧的 `program` / `assets` / `skills` / `commands` / `agents` / `rules` / `hooks` 不再是合法项——资产五类由同一份清单一起生成、一起过期，按类别挑着更的场景不成立，细粒度重写改用 `--force` 配合指纹门控；② 默认（不带参数）从「全量含依赖」改为「只更程序本体 + 资产」——依赖升级要联网探测、慢且有失败面，改为显式选择（`--only deps` / `--only openspec` 或 `all`）。配合 `--only` 与 `--skip` 的语义不变：`--skip` 仍是全量减去指定项
- **`polaris init --json` 输出结构变更**: `results[].openspec` / `results[].superpowers` 两个固定字段被 `results[].dependencies`（`depId → status` 映射）取代，Codegraph 及附带技能的状态也一并纳入。消费该 JSON 的外部脚本需同步调整

- **安装状态记录改名并重构**: `.polaris/skills-lock.json` → `.polaris/install-state.json`。旧名两处不准——`skills` 覆盖不了它同时记录的 commands / agents / rules / hooks 五类资产指纹，`lock` 会被读成包管理那种「锁死精确版本保证可复现」的 lockfile（有 integrity、锁传递依赖），而它实际只记「上次操作的结果」。结构上 `sources[]` 从 `{ id, version }` 扩为 `{ id, version, status }` 并纳入附带技能（archify / diagram-design 此前完全不记录，装没装、哪版都查不到），失败也记 `status` 以便区分「没装过」与「装了但当时失败」。`sources[].version` 的语义明确为**上次安装基线**而非当前实际版本——CLI 是机器级共享的，随时会被 `npm i -g` 改，要当前版本只能现查。`UpdateResult.lockPath` 随之改名 `statePath`。**旧文件不兼容**：不提供迁移，首次 `update` 读不到记录会全量重写一次资产（慢一次，不坏）

- **`polaris update --json` 输出字段变更**: `lockPath` → `statePath`

- **离线三包统一为 tgz**: `package.sh` 此前把 superpowers 以源码目录形态拷进离线介质的 `components/superpowers/`，与 openspec / codegraph 的 tgz 形态不一致；vendor 缓存也散在 `vendor/tgz/` 与 `vendor/superpowers/` 两处。现三包统一产出 `components/<name>-<version>.tgz`，vendor 缓存集中到 `devops/vendor/components/`，bundle-manifest 中 superpowers 类型改为 `tgz`。生产端用 `tar -czf` 并设 `COPYFILE_DISABLE=1` 避免 macOS 把扩展属性写成 AppleDouble（._*）条目污染解包目录；安装端 `polaris-preseed.cjs` 用 Node 内置 zlib 加极简 tar 解析把 superpowers tgz 解包成目录，运行时拿到的仍是目录路径（`installSource` 只接受目录），`src/` 无需改动。多版本选版由字典序改为点分数字比较，避免 `1.9.0` 被误判为高于 `1.16.1`。旧介质里的源码目录形态不再兼容

### Fixed

- **升级失败被当成成功，导致升级永不重试**: `ensureOpenSpecCli` / `ensureCodegraphCli` 在三条通道（npm → git 镜像 → 本地目录）全部失败、但机器上原本装着 CLI 时，都选择「沿用既有命令」并让上层拿到成功状态——openspec 返回 `ready`、codegraph 返回原命令。installer 于是报 `installed`，`polaris update` 把**根本没装上的新版本**写进 `install-state.json`；下次 update 探测到的上游版本与记录一致，判定 `up-to-date`，于是永远不会再重试。现区分两种场景：init（未要求升级）照旧沿用既有 CLI、不阻断后续步骤；要求升级时一律报 `failed`（openspec 直接返回 `failed`，codegraph 让 `ensureCodegraphCli` 返回 null），update 因此不写版本、下次仍会重试。附带修掉 codegraph 无 `.codegraph` 索引的分支忽略 `upgradeCli` 的问题——那条路径此前连升级都不尝试，却照样记录新版本。升级失败时保留既有 CLI 的事实由日志说明（`keeping the installed CLI`），不再伪装成功

- **附带技能升级脚本吞掉 git 真实错误**: `sync-bundled-skills.mjs --update` 拉取上游时，`fetchToTemp` 的 `catch {}` 丢弃了 git 的 stderr，网络超时/连接失败被误判成 tag 命名不对，接着把 `v<tag>` 与裸 tag 两种形式各试一遍、每次白等 180 秒，最后只抛一句 `clone tag <ver> 失败`，看不出是网络还是 tag 问题。现保留最后一次 git 错误并在异常消息里带上仓库 URL 与真实原因；识别到网络类故障立即停止重试；升级循环捕获拉取失败，按脚本约定以退出码 2 结束并提示内网可设置 `POLARIS_GITHUB_MIRROR` 或直接重跑。钉值文件在所有技能升级成功前不会写入，失败不留半成品

- **doctor smoke 测试误被依赖缺失打断**: 依赖登记表重构后 superpowers 标为 `required`，doctor 按设计在依赖缺失时以退出码 1 结束；而 `cli.test.ts` 的 doctor 用例用 `execFileSync`，子进程非零退出直接抛错，断言根本没执行，导致 `dev.sh` 构建检查失败。现改用 `spawnSync` 并断言诊断标题与 node 输出，只验证命令能跑，不要求测试机装齐全部依赖

- **附带技能维护脚本未跟上依赖登记表重构**: 钉值合并进 `src/core/deps/registry.ts` 的 `DEPENDENCIES` 后，`sync-bundled-skills.mjs` 仍按旧 `BUNDLED_SKILL_SPECS` 解析，菜单 4 直接抛「找不到」；同一处字符串还用于 `--update` 回写钉值与 `package.sh` 补版本标记，菜单 5 也会挂。现三处统一改为从 `DEPENDENCIES` 中筛 `method.kind === 'github-copy'` 的条目，按顶层块解析 `id` / `targetDirName` / `repo` / `pin.version` 或 `pin.commit` / `subdir`；回写只替换对应条目的 pin 行，不动其它四条声明。vendor 文档中的裁剪规则引用同步更新

- **dev.sh 菜单执行期间长时间无输出**: `dev.sh` 用 `exec` 调子脚本，执行前没有任何回显；`sync-bundled-skills.mjs` 又因为先循环做 `git ls-remote`（每次可能 60 秒超时）、再统一打印表格，等待期间完全静默，容易被误判为卡死。现 `dev.sh` 在 `exec` 前统一回显实际命令；同步脚本改流式输出——标题、每个技能的「正在查询」与查询结果即时打印，且用 `fs.writeSync` 而非 `console.log`，避免 stdout 是 pipe 时被 `execFileSync` 阻塞、进度排队到结束才出现。升级阶段的「▶ 升级」同样在 clone 前即时输出

### Tests

- **CLI 获取语义的回归防线**: `openspec.test.ts` 增 4 项、新文件 `codegraph.test.ts` 增 5 项，把三条获取通道（npm / git 镜像 / 本地目录）换成桩，用 `resolveCliExecutable` 作为「机器上是否已有 CLI」的唯一自变量，断言两件事——init 场景（未要求升级）**一次全局安装都不发起**，要求升级而三通道全失败时**必须报 `failed` 而不是 `installed`**。codegraph 侧另覆盖「有索引 → 升级失败仍报 failed，且不重建索引」与「无索引分支确实透传 upgradeCli」。这两个断言是「升级失败被当成成功」那个 bug 的直接防线：把修复回退后，三处断言分别以 `expected 'installed' to be 'failed'` / `expected 'ready' to be 'failed'` 报错，已用变异验证确认

- **离线预种解包与选版回归**: 新增 `test/ts/polaris-preseed.test.ts`，在隔离 HOME 下以子进程运行 preseed，覆盖三包 local-paths 写入与多版本选择、superpowers 解包后目录优先、重复执行不残留旧文件、路径穿越 / 绝对路径 / 符号链接 / AppleDouble 条目拒绝

- **依赖登记表结构校验**: 新增 `test/ts/dependency-registry.test.ts`，12 项声明自洽性检查——id 唯一、必填字段非空、`method.kind` 都有对应 installer、`method` 与 `fallback` 载体形态匹配（npm 包配 tgz / 目录源配 dir 或 skills-dir）、`required` 集合固定为 openspec / superpowers、本地目录通道覆盖全部依赖、只有能取到可比版本的依赖才参与 lock 追踪、Polaris 自身不在依赖表内且其判据独立可判定。目的是让「增补一条依赖」在编译期之外有第二道保险

- **init 分级汇总与附带技能钉值校验**: `init.test.ts` 适配 `dependencies` 映射与新分级（required 失败计入失败、recommended / optional 分组不误报）；`skills-install.test.ts` 的钉值校验改为遍历 `githubCopyDependencies()`，版本标记用例改用登记表里的真实声明（含 pin 升版后视为缺失的回归）

- **doctor 依赖覆盖与分级**: `doctor.test.ts` 新增 6 项——断言登记表里每个依赖 id 都出现在诊断结果中（防止加依赖后漏检），以及 `dependencyDiagnosticStatus` 的分级规则（已装一律 ok、required 缺失 fail、recommended 缺失 warn、optional 缺失 skip），并确认 `skip` / `warn` 不影响退出码

- **安装状态记录改名回归**: `update.test.ts` / `update-deps.test.ts` 适配 `install-state.json` 与新结构——`sourceEntries` 断言补 `status`、`lockPath` 断言改 `statePath`、指纹种子改用 `saveInstallState`；`update-deps` 的「脏值只装一次建立基线」用例同时覆盖附带技能纳入记录后的行为

- **doctor 基线判定与版本解析**: `doctor.test.ts` 增至 16 项，新增 `classifyOpenspecBaseline` 的 6 项（一致 / 升级漂移 / 降级漂移 / 忽略 prerelease / 四种不可比场景返回 null）与 `extractSemver` 的 2 项（`1.7.0` / `openspec 1.7.0` / `v1.7.0-beta.1` 均能取到，`unknown` 与空串返回 null）

- **全局配置废弃键清理**: `yaml-io.test.ts` 新增 `removeYamlTopLevelKeys` 的 3 项——删键后其余键与注释保留、键不存在时不改写文件、文件不存在不抛

## What's Changed [0.9.2] - 2026-11-09

### Changed

- **Trae / Trae-CN 命令改用 `namespaced-flat` 布局**: 命令落在 `commands/psfl/` 下但不建子目录，分类压进文件名（`psfl/coding-normal.md`）；命令名与 Claude Code 保持一致，仍是 `/psfl:coding:normal`——`{{CMD_SPR}}` 全展开为 `:`，分类命名空间改由 frontmatter 的 `name` 承担（新增 `{{CMD_NS}}` 占位符，落盘 `name: coding:normal`，配合固定不变的 `command_prefix: psfl`）。14 个中文命令源文件的 `name` 由裸 stem 改为 `{{CMD_NS}}<stem>`，`triggers` 与 `command_prefix` 不变；`{{CMD_NS}}` 在 `nested` / `flat` 及顶层命令上展开为空，故 Claude Code / Qoder / Cursor 的落盘产物完全不变。技能布局保持 `flat`（技能名 `polaris-coding-normal`）。仅 Cursor 保留 `flat`——其 CLI 只读命令目录顶层 `.md`。此变更撤销 0.9.0 的「Trae 命令触发名不可用」处置、0.9.2 中途的纯 `nested` 方案，以及同一轮里「分类改用连字符命令名」的中间方案

- **菜单 99 同步技能超时可跳过继续**: 全流程构建的「同步附带技能」此前任何失败都中止整条链，网络慢导致 `ls-remote` 超时时发布与打包要全部重来。现按 `sync-bundled-skills.mjs` 退出码分档：退出码 2（查询上游失败，脚本保证未改任何文件）询问是否跳过，选 y 则沿用上一次的附带技能版本继续跑完发布与打离线包；升级阶段异常（非 0/2，vendor 可能已部分替换而钉值未落盘）一律中止并提示核对，不提供跳过，避免把版本不一致带进发版

- **离线包随附 CHANGELOG**: `package.sh` 此前只拷 `docs/releases/` 下的安装手册、使用帮助与速查卡，使用者拿到离线包看不到版本变更记录。现在把仓库根 `CHANGELOG.md` 一并拷入 `release-<version>-<YYYYMMDD>/`，使用者可直接核对本次离线包对应的变更；缺失只告警不中断打包，与使用者文档的处置一致

- **`polaris init` 首屏显示当前版本号**: ASCII banner 的 `POLARIS FLOW` 字样下方此前只有分隔线与组件说明，用户无法从启动画面确认装的是哪个版本。现在分隔线后、`OpenSpec + Superpowers + Polaris Workflow` 之前显示 `v<版本号>`，取自 `getCurrentVersion()`（读 `package.json`，与 `update` / `printVersionInfo` 同源），不用资产清单的 `manifest.version`（那是组件版本，非产品版本）。JSON 模式不打 banner，行为不变

- **`flow` 命令恢复开发档位二级菜单**: 此前「开发」类别不分档、去掉了第 2 级询问（档位全由 `intake` 粗判 + `specify` 出口判定）。现在开发类别重新有二级菜单：`C01` 简单 / `C02` 一般 / `C03` 复杂分别声明 `tweak` / `normal` / `strict` 档（等价于直跑对应 thin 命令，交薄编排技能声明后由 `intake` 复核），新增 `C09` 自动判断（不声明档位，仍由 `intake` 粗判）。档位的权威判定仍在 `specify` 出口、选 C01–C03 不等于锁定档位

- **dev.sh 新增菜单 9 快速发版**: 菜单 9 依次执行菜单 2（构建 + lint + test）、带 `--force` 的发布与菜单 5（打离线包），跳过菜单 99 的附带技能同步步骤，用于技能版本无需更新时的快速发版；与菜单 99 共用参数化后的同一套流程实现，保留发版前置检查、任一步失败即中止与结束回显，发布统一带 `--force`（单独发版菜单 8 仍不带），`h 9` 与 `h 99` 一样指向脚本自身的用法头部

### Fixed

- **`polaris update` 版本检查提示未汉化**: 首屏版本提示 `You are on the latest version.` 及有新版时的 `New version ... available. Run ... to upgrade.` 硬编码在 `src/core/deps/version.ts`，不跟随 `--lang` 或项目配置切换语言。现将两句纳入 `messages.yaml`（新增 `versionCheckUpToDate` / `versionCheckNewAvailable`，以 `{version}` / `{package}` 占位符承载版本与包名），`printVersionInfo` 改为接收调用方注入的翻译函数，避免 core 反向依赖命令层 i18n；中文环境下首屏输出「当前已是最新版本。」

- **离线包打包在 macOS bash 3.2 下报 unbound variable**: `package.sh` 的使用者文档缺失分支原写作 `warn "...$doc（跳过）"`，bash 3.2 在 UTF-8 locale 下会把 `$doc` 后紧跟的中文首字节吞进变量名，报 `doc<乱码>: unbound variable`，导致任一文档缺失（如被 .gitignore 排除、本地未生成的 PDF）时整包打包中止。现改为 `${doc}` 显式终止变量名并补防回归注释；当前工作区恰好缺速查卡 PDF，已在 bash 3.2.57 下重放该段验证通过（5 份文档 + CHANGELOG 全部拷入，退出码 0）

- **命令布局注释与规范文档的过时结论**: `platforms.ts`、`install/commands.ts` 的布局注释与 `assets/zh/adapters/command-registration.md` 的三平台规则表按 `{{CMD_NS}}` 机制重写；`README-zh.md`、`使用帮助.md`、两份速查卡、`命令使用说明.md` 统一为「Claude Code / Qoder / Trae / Trae-CN 用 `:`，仅 Cursor 用 `-`」的两类口径

- **Trae 升级后新旧命令并存**: `pruneOwnedFiles` 的 nested 分支只清 `commands/psfl/` 整棵树，0.9.1 按 flat 落在 `commands/` 顶层的 `psfl-*.md` 不在树内，升级到 `namespaced-flat` 后会与新命令并存成两套触发名。现 `prune` 与 `uninstall` 在 `namespaced-flat` 平台顺带清一次顶层 `psfl-*.md`（按归属判定，幂等）

- **Dashboard 推进阶段时锁落在错误的仓库**: `advanceTaskPhase` 调 `runTaskStateEntry` 时未传 `repoRoot`，原语回退到 `git rev-parse` 解析 CLI 进程所在仓库，导致所有项目的阶段写入共用同一把 `task-state-<id>.lock`（全量测试里多个 worker 因此互相自旋，直到 5s 测试超时，并在真实仓留下 stale 锁）。现与 `setTaskCheckbox` 对称，显式传 `repoRoot: projectRoot` 与 `taskId`；`写完不残留锁文件` 用例补上「`.polaris/.locks/` 必须存在于目标项目根」断言，钉住锁归属而非只验「文件不存在」

- **离线包附带技能缺版本标记**: `package.sh` 此前把 `devops/vendor/bundled-skills/` 原样拷进 `release-*/components/`，手工拷入的技能（如 archify）没有 `.polaris-bundled-ref`，而 `sync-bundled-skills.mjs` 只给「有新版」的技能写标记，缺标记会一路带进离线包。运行时 `ensureBundledSkillsSource` 把无标记副本判为历史副本「缺失」，内网离线安装时白跑一次联网重拉并报 Diagram failed（本地副本其实仍会安装，是假告警）。现打包时按 `BUNDLED_SKILL_SPECS` 钉值补齐缺失标记；只补缺失、不覆盖已有值，标记与钉值不一致仍由运行时重拉纠正，运行时判定与既有测试不变

- **`polaris update` 汇总段中英混杂**: 依赖状态、资产类别、范围与语言值在汇总段直接拼接英文枚举（如 `openspec: up-to-date`、`skills 476, commands 14`、`范围： project 语言： zh`、`(assets 0.1.0)`）。现依赖 id 映射为人类可读展示名（openspec → `@fission-ai/openspec`、Superpowers、Codegraph），依赖状态、资产类别、`scope`/`language` 值、`assets` 全部走 i18n（新增 `depStatus*` / `assetKind*` / `scopeValue*` / `languageValue*` / `assetsLabel` 一组 key），英文分支保持原样

### Tests

- **Trae 命令落盘与三值布局回归**: `commands-install.test.ts` 的 Trae / Trae-CN 用例断言 `commands/psfl/` 一层平铺、`name: coding:normal`、全冒号的 `/psfl:coding:normal` 命令名、`polaris-coding-normal` 技能名，并守子目录与 flat 顶层文件不残留；Claude / Cursor 用例补上「`name` 不带命名空间」断言；新增 `resolveCommandNamespace` 三类用例（分类/顶层/多级目录）与 `expandCommandNames` 各布局断言（含孤立占位符兜底）

## What's Changed [0.9.1] - 2026-11-09

### Fixed

- **`polaris update` 版本未变仍重装第三方依赖**: openspec / superpowers / codegraph 的「已装版本」此前靠 `npm list -g` 现场探测（查不到返回 `0.0.0`），「上游版本」靠 `npm view` / `git ls-remote`（失败返回 `null`），任一探测失效就被判成「有更新」；superpowers 写进 lock 的 `npx-latest` 等占位符恒被判不可比，导致每次 update 必重装，而安装器一律拉 `@latest`，装完仍是同一版本，还会重写项目内的 openspec 配置。现统一以 `skills-lock.json` 的 `sources[].version` 作为已装版本，判定下沉到 `src/core/update/dep-version.ts` 并返回结构化结果：版本未变回显「已是最新」并跳过，上游版本无法确认时同样跳过但明确提示可用 `--force` 重试，只有安装成功才把可比较的上游版本写回 lock；`--force` 仍强制重装。版本探测与安装改用同一套通道配置（npm registry / GitHub 镜像），避免「查到的版本」与「装到的版本」不同源；`init` 不再把 `0.0.0`、`npx-latest` 等不可比占位符写进 lock，缺失记录只触发一次安装以建立基线

- **state.yaml 时间戳为 UTC 导致误读**: 所有时间记录统一走 `new Date().toISOString()`，落盘形如 `started_at: 2026-11-09T06:37:48Z`——人裸读会把 `06:37` 当本地时间（实际是北京 14:37），被当成「时间记录错误」误报；新增 `src/utils/time.ts` 的 `localIso()` 输出本地时区 ISO（`2026-11-09T14:37:48+08:00`，仍可被 `new Date()` 解析，排序 / 比较语义不变），替换 state / workflow / task 游标、锁文件、install-time、create_time 等 15 处写入点；存量 UTC 串无需迁移，两种格式均可解析

### Tests

- **依赖版本判定与 deps 分支回归测试**: `update-deps-version.test.ts` 迁移到 core 判定模块，覆盖版本相等跳过、已装更新不回退、有更新安装、上游不可达跳过、不可比占位符建立基线、`--force` 强制六类边界；新增 `update-deps.test.ts`，mock 三个安装器与上游探测后断言「版本未变 / 上游不可达时安装器零调用且 lock 不变」「有更新才安装并回写新版本」「脏占位符只装一次」「安装失败不把期望版本记成已装版本」「探测与安装通道一致」等此前完全未被覆盖的 deps 分支行为

- **localIso 时间格式化测试**: 新增 `test/ts/utils-time.test.ts`，覆盖本地时区偏移格式（`±HH:MM`）、与输入时刻的往返一致性、GMT+8 换算（`06:37:48Z` → `14:37:48+08:00`）与缺省当前时间可解析性

## What's Changed [0.9.0] - 2026-10-30

### Added

- **coding 准入性质判定**: `intake` Step 3 准入从「需求内容非空」升级为「非空 + 性质判定」——新增私有 policy `coding/intake/policies/requirement-admission.md`，对输入做功能开发 / 缺陷修复 / 非开发输入三分类；非功能开发输入（迁移方案 / 开发思路 / 设计文档 / 排期 / 闲聊）拒绝并路由，缺陷修复拒绝并路由 debug 族
- **实现复杂度两轴判定模型**: 新增 `coding/specify/policies/implementation-complexity.md`（变更幅度 × 落点深度 + 风险一票，4×4 合成矩阵定档），取代 risk-signals 的降档门 / 升档信号；配套 `intake/policies/entry-tiering.md`（入口粗判只判幅度轴）与 `verify/policies/complexity-review.md`（用 diff 复核深度轴 + 风险）
- **PRD 终稿新增「页面与交互」节**: 第 5 章补 5.3（页面清单 / 页面信息架构 / 跳转与返回 / 交互状态六态全集 / 界面文案与校验提示），补上 UI 与交互设计这条读者线——此前只有功能点级的「UI 交互说明」，设计师需自行从功能点反推页面；配套加勾稽（有界面的功能点必须在页面清单落位）与第 5 章界面覆盖自检
- **PRD 族前置条件声明**: README 新增「前置条件」表——`polaris-flow` CLI、`$PLUGIN_ROOT`/`$REPO_ROOT` 注入、Node ≥ 20、subagent 能力与降级、终端语义，并逐项写明缺失时的行为；此前环境不满足只能在 Step 0 报错时才知道
- **询问协议打通多选题**: 平台询问注册表（`policies/ask-question-react.md` 与 `flow.md` 内联表）新增「支持 multiSelect」能力列——AskUserQuestion 系平台每个 question 独立传 `multiSelect: true/false`（不得省略）；不支持多选的平台禁止发多选题，改拆单选或文本降级；文本降级格式同步标注「多选题可回复多个编号」——此前宿主工具原生支持多选但协议层未登记，SKILL 声明的「多选」无传参依据

### Changed

- **dev.sh 全流程发布统一带 --force**: 菜单 99（2→4→8→5 全流程构建）的发布步骤改为 `publish.sh --force`——版本号已发布过时允许经 Nexus Allow Redeploy 覆盖，不再因「版本已存在」中断整条链；单独发版（菜单 8）保持不带 --force，维持「先升版本号」的正常路径
- **`intake` HARD-GATE 措辞拆分**: 把「禁止判断需求是否合格」精确拆为「intake 判需求性质（是不是功能开发）、不判需求质量（够不够详细）」，消除准入与澄清的职责混淆
- **risk-signals 重构**: 删除被两轴模型取代的原 §3 降档门 + §4 升档信号，保留档位映射 / glob 兜底 / 两轴合成；消费切片改为三技能各持判据（intake / specify / verify 各自私有 policy，同源标注）
- **specify 判档切两轴**: Step 5.4.1 分级初判与 Step 5.5 出口判档从「降档门 / 升档信号」改为「幅度 × 深度合成矩阵 + 风险一票」；留痕字段与状态行同步改记幅度档 / 深度档 / 风险项
- **flow 开发入口取消复杂度分档**: `flow.md` 第 2 级删除 C01 / C02 / C03 三个选项——选「开发」后不再问复杂度，直接进附加上下文收集并加载 `coding/intake`（**不声明档位**）；档位改由 intake 入口粗判（信息不足落默认 `standard`）+ `specify` 出口冻结决定。已知档位可直跑 `/psfl:coding:tweak|normal|strict`，接续在途任务走 `/psfl:coding:resume`；原「阶段链与产物」表按档位（`tweak` / `normal` / `strict`）重写，不再是菜单选项
- **PRD refine 步骤编号统一**: 正文以 `### Step 0~6` 为准，把并存的 `S2.5 / S3 / S4` 一套、以及指向不存在步骤的「Step 3.3」「refine Step 3.0/3.1」全部校正为 `Step 3 合并 / 4 评审 / 4.3 修复 / 4.0~4.1`，README 的流程表与双评审子步骤同步改号——编号是中断恢复的坐标系，留两套会让续跑找错位置
- **PRD draft 模板与 5 文件流程对齐**: 删掉模板里多出的「五、更新记录（05-更新记录.md）」与「六、待决事项」「七、图表索引」两个伪章节，待决事项并入 02 章与风险提纲并列、图表索引归文档头部；SKILL 侧「6 章文件名不变」「04/05 版本记录」改为「5 个分章文件」「04-版本记录」，模板与产物不再错位
- **PRD 复杂度定档补冲突仲裁**: 主轴与 §2 评分表并存可能给出不同档位，新增 §4.3 仲裁——主轴结论优先、高危信号优先于主轴、主轴无法判定时按评分表定档并标注；回显须同时给出三项，不一致且未标仲裁依据视为定档未完成
- **PRD 评审报告模板瘦身**: `review` / `testability` 报告模板删掉与 SKILL.md 完全重复的「检查点逐项记录」表（7 + 4 张，含整列检查方法），改为一张维度覆盖汇总表 + 按维度的问题明细；检查点定义以 SKILL.md 为唯一源，模板从 405/409 行降到 325/360 行，每次评审少读一整份重复内容
- **PRD 族技能 node 化**: discovery / draft / refine / ship 的 bash 片段（变量捕获、循环、条件分支、文件操作、`$(date …)`）全部移除，技能内命令均为单条 node 调用，Windows 原生终端可直接执行；discovery 的删除流程收进新增 `discovery/scripts/drop-tasks.mjs`（dry-run 清点默认、`--confirm` 才删、task_id / 路径边界内建），ship 的交付迁移收进新增 `ship/scripts/deliver-prd.mjs`（mode 分档、冲突 exit 3 不覆盖、不写 state）
- **task-state-entry 支持 `@now`**: `--set key=@now` 写入当前 UTC ISO 时间戳，技能无需再拼 `$(date -u …)`（bash 语法）；`append-active` 的 `started_at` 缺省由空串改为当前时间（与 task-entry create 同约定）——两处均为向后兼容增量，其他族现有用法不变

### Fixed

- **publish.sh --force 挡不住 npm 客户端的重复版本检查**: `--force` 此前只放行脚本自身的重复发布前置检查，实际发布命令仍是不带参数的 `npm publish`——npm 客户端发布前会自查 packument，版本已存在时直接本地报「You cannot publish over the previously published versions」，请求根本到不了 Nexus，Allow Redeploy 无从生效；现按 `--force` 开关把参数透传给 npm publish，由客户端放行后交 Nexus Allow Redeploy 决定覆盖落盘（默认路径不带 --force，维持「先升版本号」）
- **Trae 命令触发名不可用**: Trae 此前命令按 nested 布局落盘（`.trae/commands/psfl/coding/tweak.md`），实测触发名被宿主推导为 `/psfl/coding:tweak.md`（带 `.md` 且不折叠 `/`→`:`），且官方明确命令名仅支持小写字母 / 数字 / 短横线——预期的 `/psfl:coding:tweak` 形态无法成立；trae / trae-cn 改声明 `commandLayout: 'flat'`，命令扁平落盘为 `psfl-coding-tweak.md`，触发名 `/psfl-coding-tweak` = 文件名，`{{CMD_SPR}}` 随布局展开为 `-`，命令体交叉引用自动一致（与 Cursor 同构）
- **非需求输入被 coding 接受**: 此前只做「非空」校验，代码迁移设计方案 / 开发思路等非需求输入会照单全收进入澄清；现按性质判定拒绝并给出路由 / 补全提示
- **flow.md 文档断层**: HARD-STOP #11 声称「需求三要素判定由 intake Step 2 执行」，但 Step 2 实为入口判档、从未实现该判定；改为指向 Step 3 准入性质判定，交接口径同步修正
- **flow.md 交接说明编号笔误**: debug 交接项写作「M01 生产 / M04 测试」，M04 并不存在，改为 M02
- **旧编号 C0x 残留清理**: `coding/tweak.md` / `normal.md` / `strict.md` 的 description 去掉「C01 / C02 / C03 单入口」前缀；`docs/releases/使用者速查卡.html` 与 `维护者速查卡.html` 的入口判档说明由「C0x → 档位」改为按命令名声明档位 + flow「开发」类别不声明档位，并补 `/psfl:coding:resume` 的续跑路径；`AGENTS.md` 的编号边界去掉 C 前缀举例、明确「开发」类别无编号，档位表述由「完整链路」改为 `strict`；使用者速查卡命令表补 `coding:resume` 一行（13 → 14 个命令）
- **简单功能优化被误判常规需求**: 原降档门判据引用 design.md / specs 等下游产物，在入口 / 出口判定点均不可用，简单需求被锁死 normal；改为两轴判定后，「改核心模块单字段」这类幅度小、落点深的变更能正确判 critical，简单需求（点 × 表层）能正确落 trivial
- **coding 族 frontmatter 补齐 version**: build / design / retro / ship / tasks / verify 六个技能缺 `version` 字段，补齐为 `0.1`，与同族其余六个技能一致
- **design 技能笔误修复**: 模板文件 `domain-model-disign-template.md` 拼写错误（disign→design）并同步 design-domain-model-policy.md / detailed-design-precheck.md 三处引用；`design/SKILL.md` 的 `.polaris/policies/outside-voice.md` 路径笔误改为 `./policies/outside-voice.md`
- **PRD 简单档轻量链路未生效**: 0.8.0 已为 `requirement` 声明 `tweak = discovery → draft → ship`，但 `discovery` / `draft` / `refine` 三个技能仍显式传 `--next-phase`，覆盖了按 `workflow.mode` 的派生，简单需求被强推进终稿阶段；改为不指定下一段、由阶段表派生，标准 / 复杂档序列不变，简单档按设计跳过 `refine`
- **PRD 简单档误入终稿阶段**: `refine` 入口新增档位校验，`workflow.mode=tweak` 直接阻断并指向 `ship`，不再对简单需求产出 11 章终稿与双评审
- **PRD ship 阻断提示误导**: 零匹配提示原先只说「请先执行 refine」，简单档照做会再次碰壁；改为按档分流（标准 / 复杂 → `refine`，简单 → `draft`）
- **PRD draft 语言探测命令语法错误**: `LANG = $(...)` / `LANG_EXIT = $?` 的等号带空格在 bash 中不是赋值，改为 `LANG=$(...)` / `LANG_EXIT=$?`
- **PRD 族陈旧引用清理**: README 目录结构把 `prd_template.md` 写成 `prd-template.md`，并列出已不存在的 `backup/` 与 `prototype/{generate,review}`（实为 `{blueprint,build,review}`）；`review` / `testability` 的 description 仍写「refine 的 Step3 调用」，统一改为 Step 4 调度
- **CodeBuddy / WorkBuddy 宿主询问全部掉到文本降级**: 平台询问注册表（`policies/ask-question-react.md` 与 `flow.md` 内联表）未登记 `codebuddy` / `workbuddy` 平台 id，这两类宿主下所有决策点查表落「未登记 → 文本降级」，人工交互失去选择框；现把两个 id 登回 `AskUserQuestion` 行（含单次多 question、5 槽选项能力），与 trae / claude / cursor 同能力
- **询问注册表查表字段与 config 脱节**: `ask-question-react.md` 与 `flow.md` 均指示读 `.polaris/config.yaml` 的 `platform` 字段，但该字段自 2026-09-01 起已更名为 `platforms`（列表）——按字面执行查不到平台，一律落「未登记 → 文本降级」；现统一改为读 `platforms` 列表并取第一个命中注册表的 id，列表为空 / 字段缺失 / 全部未登记才走文本降级

### Tests

- **阶段显示名改名同步测试**: `plan` 阶段中文名 提案→规划（e46bcec）后，`task-entry` / `workflow-entry` 共 6 处断言仍写死 `提案` 导致红测；同步为 `规划`，并修 `task-kind-layout.ts` 内与阶段表矛盾的文档注释；`detect.test.ts` 的 `beforeEach` 补残留清理（先 rm 再 mkdir），杜绝被中断的运行留下带 marker 的 `.tmp-detect-test` 污染下一次断言
- **PRD 阶段推进守卫**: 新增 `test/ts/prd-skill-next-phase-guard.test.ts`，断言 prd 族技能不显式传 `--next-phase`、且 `complete-phase` 调用必带 `--kind requirement`，防止简单档轻链路再次被写死参数覆盖
- **PRD node 化脚本与运行时增量测试**: 新增 `prd-drop-tasks`（task_id 校验、路径边界、清点无副作用、删除 + 游标打桩、失败码语义）与 `prd-deliver-prd`（mode 分档表、交付名拼装、命名缺失报错、拷贝实测）两组脚本测试；`parseSetValue('@now')` 与 `append-active` 缺省 `started_at` 各加断言

### Security

- **PRD 删除类操作加保护**: `discovery` 的「重新开始 / 丢弃所有」在删除前必须先清点回显（将删目录数 + 其中已有产物数）并单独二次确认；删除改用 `rm -rf --` 且路径只接受 `$REPO_ROOT/.polaris/tasks/<task_id>` 直接拼接，禁止通配符与 `.polaris` 上级目录，`task_id` 为空 / `.` / `..` / 含 `/` 时立即中止
- **PRD 敏感信息不入档**: `discovery` HARD-GATE 新增——密钥、Token、口令、证书、真实个人身份信息与生产数据样例不得写入需求基线、澄清纪要或终稿，确需引用时脱敏或只记「见来源，未摘录」

## What's Changed [0.8.0] - 2026-10-30

### Added

- **PRD 复杂度定档人机确认与回溯**: `discovery` 二次校准后回显系统评估（档位 / 总分 / 主轴信号 / 高危 / 豁免）与理由，用户四档直选可人工覆盖（上调直接生效、下调显式确认）；系统评估值 + 最终值 + 覆盖理由落 `state.yaml` 的 `complexity` 块，供事后校准阈值——落地 policy「基于历史交付数据校准」所缺的回溯数据来源
- **简单档轻量链路**: `requirement` 增 `modePhases`，简单档（tweak）走 `discovery → draft → ship`（跳 refine），draft 一次成稿单页 / 变更说明即交付——解决简单需求与复杂需求共用 4 阶段全流程、被 16~30 次人工确认拖死的问题

### Changed

- **PRD 复杂度判定主轴重构**: 从「逻辑复杂度」改为「变更的风险与代价」（变更幅度 + 回归风险 + 可回滚性 + 现状复杂度），逻辑复杂度降为全新场景代理——修正「研发口径的简单需求主体是既有功能迭代/完善/增加业务逻辑」被逻辑复杂度轴误判到标准/复杂档的问题
- **简单豁免扩两类**: CRUD 豁免扩为「简单豁免」，覆盖全新极简 CRUD + 既有功能轻量迭代；只豁免规模类加分（需求变更幅度 / 数据模型变更幅度 / 跨系统 / 第三方对接），风险类（回归与可回滚 / 现状复杂度 / 高危）永不豁免
- **评分表与阈值重定**: 技术复杂度三处改造（新增核心数据实体→数据模型变更幅度、发布与迁移→回归与可回滚风险、技术栈适配→现状复杂度），满分 50→54，阈值重定 0-7 / 8-20 / 21-33 / 34+
- **逐章/整稿按档**: draft / refine 的逐章 vs 整稿确认由 `workflow.mode` 决定（tweak/normal 整稿、strict 逐章），删除 refine 的 A/B 询问——消除「draft 硬性逐章、refine 反而可选」的轻重倒挂
- **testability 标准档降级**: 标准档从独立 subagent 全量检查降为 inline 精简 checklist（验收可判定 / 规则可判定 / 指标可量化），不产评级与逐条 GWT 补全——省的是第二次 dispatch 开销，不是验收可判定性检查本身
- **readiness 简单档免评**: 新增 0.0 路径，tweak 档直接 PASS（免评）——简单档交付物为单页 / 变更说明，无需五维度技术设计支撑度评估
- **ship 按档交付**: 交付名与评估对象按档区分（tweak→`prd-draft.md` + 需求说明；normal/strict→`prd-final-v1.0.md` + 需求终稿）

### Tests

- **task-kind-phases 补 requirement 三档序列**: requirement 登记 `modePhases` 后，原「非 coding 落回全序列」断言排除 requirement，新增 tweak 跳 refine、normal/strict 全序列断言

## What's Changed [0.7.0] - 2026-10-25

### Added

- **新增 `/psfl:coding:resume` 接续命令**: 新开会话接续未完成 coding 任务的独立入口——不声明档位，直接加载 `intake` 走恢复分发，按任务 `state.yaml` 的 `phase` / `skill` 转交到当前阶段技能；消除此前「接续必须重新执行 `tweak` / `normal` / `sdd` 入口（会多余地声明档位）」的负担

### Changed

- **`sdd` 命令重命名为 `strict`**: `assets/zh/commands/coding/sdd.md` → `strict.md`，命令名 `/psfl:coding:sdd` → `/psfl:coding:strict`，与入口技能名 `strict` 对齐，消除「命令名 sdd 与技能名 strict 刻意不同名」的历史不一致；同步修正 flow.md、command-registration.md、skills/README.md 与 README-zh、docs/releases、docs/design 中的命令引用

### Removed

- **移除 `/psfl:coding:sdd` 命令名**: 旧命令名不再可用（破坏性变更），统一为 `/psfl:coding:strict`；workflow.mode 的历史值 `sdd`（`src/core/config/task-state.ts` 等）不在本次范围、仍可读

## What's Changed [0.6.1] - 2026-10-25

### Fixed

- **修复 `polaris update` 依赖机器默认 registry 导致私有包查不到**: `getLatestNpmVersion`（`npm view`）与 `buildGlobalInstallInvocation`（`npm install -g`）此前不带 `--registry`，走机器全局默认 registry（未配置 Nexus 时是公网 npm）；而 `polaris-flow` 是纯私有包（公网 404），导致程序本体更新在这类机器上永远 `unreachable`、卡在旧版本无法自愈。现统一走 `resolveNpmRegistry()`——`POLARIS_NPM_REGISTRY` 环境变量 > 默认公司 Nexus 聚合仓库（`DEFAULT_NPM_REGISTRY`，与 `install.sh` 对齐），`npm view` 与四种包管理器（npm/pnpm/yarn/bun）的全局安装命令均显式加 `--registry`。环境变量名唯一源收敛到 `polaris-constants.ts` 的 `POLARIS_NPM_REGISTRY_ENV`，`channels.ts` 的 `CHANNEL_ENV_KEYS.npmRegistry` 改引用之（消除重复字符串）。

## What's Changed [0.6.0] - 2026-10-24

### Added

- **实现 `polaris uninstall` 命令**（取代原占位 stub）：从项目卸载 Polaris 组件。卸载对象分三层、与 `update` 的 plan 对称——`assets`（默认，Polaris 自有资产：`.polaris/`、各平台 `skills/polaris`、`commands/psfl`、hooks 托管条目、`.worktrees/`）、`deps`（`openspec`/`codegraph` 项目内落盘）、`program`（`~/.polaris` + npm 全局 `polaris-flow`/`openspec`/`codegraph`）。删除是破坏性操作：默认列出待删路径并交互确认，`--yes` 跳过、`--dry-run` 只看不删、`--json` 结构化输出、`--keep-data` 保留 `.polaris` 运行时数据（tasks/sessions/metrics/archive）。边界沿用 `core/update/prune.ts` 的权威口径——`agents`/`rules` 与用户自有内容共用目录不卸载；`superpowers` 是独立技能包不自动卸载（结果里给 `npx skills remove obra/superpowers` 手动指引）。新增 `core/install/hooks.ts` 的 `removePolarisHooksForPlatform`（移除宿主 hooks 配置里的托管条目、保留用户自有条目）。README（zh/en）由「占位」改为三层范围说明。

## What's Changed [0.5.1] - 2026-10-24

### Fixed

- **修复 `polaris update` 程序本体更新链断裂**: `src/core/deps/version.ts` 的 `PACKAGE_NAME` 从错误的 scoped 名 `@polaris/polaris-flow` 对齐为实际发布的裸名 `polaris-flow`（包名早已改裸名，此处漏改导致版本检查永远 404）；`getLatestNpmVersion` 从硬编码公网 `registry.npmjs.org` 改为走 `npm view` 使用用户配置的 registry（`npm config get registry`，内网 Nexus 与公网 npm 均可查询），并加 `--fetch-timeout=10000 --fetch-retries=0` 让 registry 不可达时快速返回 null 而非长时间挂起。修复后 `polaris update` 能在内网 Nexus 上正确查询并更新程序本体；同步修正 `assets/shared` 三个运行时脚本、`docs/build/构建操作说明.md`、`test/shell/debug-session-start.sh` 中残留的 `@polaris/polaris-flow` 安装提示文案。

## What's Changed [0.5.0] - 2026-10-24

### Changed

- **运行时全链路去 bash 依赖（skill 运行时 100% node 化）**: 分五个阶段把运行时脚本从 `.sh`（bash）等价迁移为 `.mjs`（node）——① 宿主 `SessionStart` hook 启动（`hooks/session-start.sh` → `.mjs`，宿主 `hooks.json` 的 command 从 `bash "…"` 改为 `node "…"`）；② skill 的 17 个 `scripts/` 薄包装 + 公共库 `_polaris-cli`；③ 自包含脚本 `detect-test-command` / `get-language-name`；④ verify 打分器 `scorers/` 5 个；⑤ codereview 扫描脚本 `analyze`。迁移后 `polaris init` 与技能运行均不再依赖 bash——此前 Windows 缺 bash（Git for Windows 默认只把 `git.exe` 加进 PATH）时 hook 会**静默失效**，现在 node 是 `engines.node >= 20` 的硬依赖，`.mjs` 天然免疫 CRLF。各脚本 stdout 契约（scorers 单行 JSON / detect-test-command 的 `key: value` / analyze 文本）逐字节保持
- **移除 bash 诊断与警告**: `doctor` 删除 `checkBash` 与 `windowsGitBashCandidates`（运行时已不依赖 bash，缺失 bash 不再判 `fail`）；`install.ps1` 删除「缺 bash 警告」块；`docs/releases/安装手册-Windows.md` 删除 bash 前置条件、「安装 bash」节与故障排查 bash 行
- **清理 SKILL.md/policies 中的裸 `.sh` 旧名与幽灵引用**: 前几批改 `.mjs` 时仅替换了带 `scripts/` 前缀的调用点，正文里不带前缀的裸文件名描述（`task-state-entry.sh`、`constitution-validity.sh` 等 14 处）与 ship 阶段两处指向不存在文件的 `.sh`（`polaris-sync.sh` → `policies/polaris-sync.md`；幽灵脚本 `change-locate.sh` → 「`change_id` 即 `task_id`」）统一收口，`assets/zh` 下已无指向 `.sh` 的引用
- **AGENTS.md 固化 Shell 边界**: 「Shell 脚本规范」新增「Shell 边界」小节，沉淀「运行时脚本一律 `.mjs`、禁止新增运行时 `.sh`」的判定原则，保留 `.sh` 仅限 `install.sh` / `devops/*` / `test/shell/*` 三类非运行时链

### Fixed

- **analyze 脚本 full 模式崩溃**: 原 `.sh` 第 64 行 `$MAXDEPTH，`（变量后紧跟中文全角逗号）在 macOS bash 3.2 下把逗号首字节吃进变量名、触发 `set -u` unbound variable，导致「文件类型分布」及之后所有 section 不输出；node 版完整输出
- **doc-sync-scorer「无 docs 扣分」分支从未生效**: 原 `.sh` 用 `grep -ciE ... || echo "0"` 统计，`grep -c` 无匹配时退出码 1 触发 `|| echo "0"` 追加第二个 `0`，`DOC_COMMITS` 变非法整数、扣分分支恒不触发；node 版实现正确语义

### Tests

- **detect-test-command 回归夹具**: 62 场景改经 `node` 驱动 `.mjs`，全绿
- **session-start-mjs.integration.test.ts**: 由 `session-start-sh.integration.test.ts` 改名重写，覆盖 PATH 无 polaris-flow 时 exit 1、stdin cwd/session_id 落盘、CLI 位置参数优先；顺带修掉 `.mjs` 漏转发位置参数
- **manifest / install-layout / hooks / skills-install / commands-install / update-prune / update-fingerprint 测试**: 样本文件与断言从 `.sh` 同步为 `.mjs`，`bash` 调用断言改为 `node`

## What's Changed [0.4.1] - 2026-10-24

### Fixed

- **Windows 上「git 可用、bash 找不到」时无从下手**: `polaris doctor` 此前只打一行 `✗ bash: not found in PATH`，用户不知道该装什么、该改哪里。根因是 Git for Windows 默认安装只把 `cmd\`（含 `git.exe`）加进 PATH，而 `bash.exe` 在 `bin\` 下默认不加，于是出现最迷惑的组合——git 正常、bash 缺失。现在 `DiagnosticItem` 增加 `hint`，`checkBash()` 分三种情况给可复制命令：① Git 已装但 bin 不在 PATH → 打印把该目录写进用户 PATH 的 PowerShell 命令（临时 + 永久两条）；② 完全没装 → 给下载地址并说明 PowerShell 不能替代（hook 与 verify 打分器是 27 个 `.sh`，用了 POSIX 语法与 coreutils）；③ 非 Windows → `apt install bash` / `yum install bash`
- **`install.ps1` 的 bash 探测漏掉非默认安装路径**: 原来只试 `C:\Program Files\Git\bin\bash.exe`，非管理员安装的 Git（落在 `%LOCALAPPDATA%\Programs\Git\bin`）和 32 位安装在警告里被误判为「没装 Git」，给出错误的处置建议。改为四候选探测——`Program Files\Git\bin`、`Program Files (x86)\Git\bin`、`Program Files\Git\usr\bin`、`%LOCALAPPDATA%\Programs\Git\bin`，与 `doctor.ts` 的 `windowsGitBashCandidates()` 逐项一致（两个列表须同步维护）
- **`install.ps1` 打印的 PATH 修复命令把 `$gitBinDir` 原样输出**: PowerShell 单引号字符串不展开变量，`'…$gitBinDir;…'` 会让用户照抄到一条无效命令。改成字符串拼接，输出的是真实 bin 目录

### Changed

- **`安装手册-Windows.md` 的 bash 章节补可执行步骤**: 「把 `…\Git\bin` 加入系统 PATH」原本只是一句无操作细节的说明。现在给出完整 PowerShell 命令，并强调 `SetEnvironmentVariable` 不影响已打开窗口、必须重开终端；`doctor` 章节改为「它会直接打印修复命令，照抄即可」；排障表新增「git 正常但 bash 找不到」这一具体现象

### Tests

- **`doctor.test.ts`（新增 2 项）**: bash 项必须存在，且「可用时不给 hint、不可用时必须有 hint」的对称约束；`windowsGitBashCandidates()` 必须给出 `bin\bash.exe` 且不含 `cmd\`（`cmd\` 只有 `git.exe`，指错目录等于没修）

## What's Changed [0.4.0] - 2026-10-23

### Added

- **离线包自带使用者文档**: `package.sh` 从 `docs/releases/` 拷入 6 份成品到 `release/`——`安装手册-macOS.md`、`安装手册-Windows.md`、`安装手册-Windows.pdf`、`命令使用说明.md`、`使用帮助.md`、`使用者速查卡.pdf`。此前离线包只有安装介质，用户解压后没有任何「怎么装、怎么用」的说明，还得另外找文档。清单写死而非 glob，`release/` 里出现其它文档不会被自动带出去；任一文件缺失只告警不中断（PDF 是本地生成物，`.gitignore` 已排除，没有源文件的人打不出来）
- **`--zip` 改用 bsdtar 打标 UTF-8 文件名**: macOS 自带 Info-ZIP 3.0 写中文文件名时不设 UTF-8 flag（`0x800`），Windows 解压按本地代码页解释 → 六份文档名全成乱码。改用 bsdtar 的 `tar -a -cf` 后中文名正确带标（实测 707 个条目中非 ASCII 名全部置位）；非 bsdtar 环境回退到 `zip` 并告警
- **伴生 CLI 用户级安装通道（普通用户无需 sudo）**: 全局 npm 目录不可写时（如系统 node 的 `/usr`），OpenSpec / Codegraph 不再报 EACCES 并要求 root，改装到 `~/.polaris/cli`（`npm install -g --prefix`）。`resolveCliExecutable` 按 PATH → `~/.polaris/cli/bin` → pnpm 全局 bin 顺序定位，用户级目录不在 PATH 上也能直接按绝对路径执行；`openspec init` / `codegraph install` 的调用点同步改为使用解析出的绝对路径。init 结束时提示把 `~/.polaris/cli/bin` 加进 PATH（不加以不影响 polaris 内部调用）

### Changed

- **`polaris init` 拒绝以 root / sudo 运行**: `init` 会往项目目录写 `.polaris/` 与平台目录，以 root 运行后这些文件归属 root，普通用户既改不了文档也提交不了。检测 `process.getuid() === 0` 时直接拒绝并打印正确顺序（`sudo bash install.sh` 一次 + 普通用户 `polaris init`）与 `chown` 补救命令；容器 / CI 用 `POLARIS_ALLOW_ROOT=1` 放行
- **init 启动时检测 git 缺失**: 未检测到 git 时提示 Superpowers / 图表技能的在线通道不可用、将回落到 `~/.polaris/components` 本地副本，不再让用户在日志里自己猜为什么 clone 失败
- **`install.sh` 文案与预装清单对齐**: 结尾的预装建议从「只装 openspec」改为「openspec + codegraph 缺哪个列哪个」，并明确「sudo 只用于装 CLI，初始化项目必须由普通用户执行」；全局目录不可写的拒绝理由去掉已不成立的「init 会继续报 EACCES」，只保留 PATH 与 `polaris update` 两条
- **`install.ps1` 同步同一口径**（保持 UTF-8 BOM + CRLF）: 头部注释、全局目录不可写的拒绝理由、结尾预装提示同步改写；结尾从「只提示 openspec」升级为按缺失情况列出 openspec / codegraph 的可选预装命令，并加一句「初始化项目不要用管理员身份」
- **两份安装手册改准 sudo 分工**: `安装手册-macOS.md` 与 `安装手册-Windows.md` 删掉「`polaris init` 装 openspec 要写全局目录、所以必须 root」这个已失效的理由（保留 `polaris update` 升级本体与 PATH 两条真实理由）；新增「不要 sudo / 管理员身份跑 init」的醒目提示与 `chown` 补救命令；新增「伴生 CLI 落在 `~/.polaris/cli`」的落点说明与加 PATH 的一行命令；排障表补两条 root 归属相关现象

### Fixed

- **`npx skills add` 在非交互环境挂死**: 原命令 `npx skills add obra/superpowers -y` 的 `-y` 只传给了 skills CLI，npx 自己仍会停在 `Need to install the following packages: skills@1.7.4 / Ok to proceed? (y)` 等输入 —— CI、hook、管道里直接卡住（超时 300s 后 Superpowers 回退到 git 通道，git 又缺则整段失败）。改为 `npx --yes skills add ... -y`：`--yes` 给 npx 自动装包，`-y` 仍给 skills 跳过自身确认，两者缺一不可

### Tests

- **`cli-installer.test.ts`（新增 8 项）**: `buildNpmGlobalInstallArgs` 的 prefix 组装（无 prefix / 带 registry / 带 prefix / 空串忽略）；用户级 bin 路径固定为 `~/.polaris/cli/bin`；用户级绝对路径判定、PATH 裸命令名判定、PATH 提示文案
- **`init.test.ts`（新增 4 项）**: `evaluateRootGuard` 的四种组合——普通用户放行、Windows 无 `getuid` 放行、root 默认拦截、`POLARIS_ALLOW_ROOT=1` 放行
- **`superpowers.test.ts`（新增 1 项）**: `--yes` 必须在包名之前（`indexOf('--yes') < indexOf('skills')`），且 `-y` 仍独立存在、不是末位参数——防止再次把 npx 的自动确认与 skills 自身确认混为一谈

## What's Changed [0.3.0] - 2026-10-23

### Changed

- **概要设计（plan 的 `design.md`）产出「干练、重点突出」**: 六个规范让高层方案聚焦核心决策、不再平均用力——① 结论前置：开篇新增 `## 0. 核心结论`（核心架构决策清单 + 核心风险清单），决策与风险放最前；② 候选方案量化对比：`## 5.1` 强制 ≥2 方案 ×（性能 / 成本 / 复杂度 / 交付周期 / 运维门槛）5 维量化 + 推荐依据，未选方案附「背景 / 选型理由 / 取舍权衡」；③ 业务-技术映射：`### 4.12` 每个技术组件标业务场景 + 业务价值；④ 风险三件套：`### 4.11` 强制覆盖「过度设计 / 首版遗漏 / 最可能重构」；⑤ 粒度红线：禁表字段 / 具体错误码 / 方法名（`### 4.9` API 清单保留为「接口存在性契约」锚点）；⑥ 数据流闭环：`### 4.6` 必须含失败 / 降级 / 熔断分支。配套 Step 5.1 机械终检新增 5 项质量自检（不突破硬约束 / 无代码级细节 / 候选对比 / 风险三件套 / 业务映射）
- **详细设计（design 的 `detailed-design.md`）「锚定概设 + 闭环完整」**: 新增 `## 0. 继承锚点` 前置节——一行一条引用 plan 高层 `design.md` 已冻结的不可突破决策，不复制原文（守住唯一源）；接口契约补「重试策略」「超时时间」（`restful-api` 专项 + 约束 A8）；数据模型补「事务隔离级别」「数据一致性方案」「分库分表」（`data-model` 专项 + 约束 M8）
- **前置输入约束三层分列（specify 的 Premise Challenge）**: 6 类前提显式归为三层——硬约束（红线：算力 / 内存 / 并发 / 技术栈 / 合规 / 成本 / 周期，必覆盖）/ 判断输入（团队能力、现有系统基线，非红线）/ 优先级锚点（核心矛盾）；新增 `## 核心矛盾` 节（intention.md 的 Top3 全局主次，指导设计「抓核心、不平均用力」，流入 `design.md` `## 1. 概述`）
- **防幻觉溯源 + 责任边界标注**: 概要设计强制规则新增「技术特性 / 版本能力 / 性能数据标来源，禁『经测试满足』等未证实结论，拿不准标 TBD / 待核验」；两份设计模板正文首行标注「本文为 AI 生成初稿，标注『待人工核验』的项需人工确认」，区分 AI 填充与人工终审职责

### Fixed

- **`pnpm lint` 无法通过**: YAML 解析失败时把原始异常挂到 `cause` 上；去掉赋值后立刻被覆盖的初值、未引用的导入和从未调用的 `normalizedKeepAsIs`；技能相对路径正则去掉字符类里多余的 `\/`；终端可见宽度改为用码点构造 ESC，不再把控制字符写进正则字面量

## What's Changed [0.2.0] - 2026-10-22

### Added

- **附带技能：`archify` + `diagram-design`**: `polaris init` 会安装两个第三方图表技能到平台 skills 根目录（`.claude/skills/archify/`、`.claude/skills/diagram-design/`）。分工是「设计文档正文用 Mermaid、交付图用它们」——`archify` 出结构化图（架构 / 时序 / 数据流 / 生命周期 / ERD / 类图等 10 类，JSON IR + schema 校验，可做架构 delta 对比），`diagram-design` 出编辑级视觉图（13 类，三种视觉变体，能吃 Mermaid / drawio / Excalidraw 源码）。两者都输出自包含 HTML，可导 PNG/SVG/PDF。选它们而不是把图塞回设计文档，是因为 `design-review-agent` 只读文本：HTML 或 `.drawio` 里的图既进不了 PR diff，也不在评审视野内
- **安装通道与外部组件统一（GitHub 优先，本地兜底）**: 新增 `src/core/integrations/bundled-skills.ts`：`init` 先 `git clone --depth 1` 到 `~/.polaris/components/bundled-skills/`（已有副本则跳过），再把本地副本拷到各平台 skills 根目录。拉取失败或超时**只记 missing、不阻断 init**，本地已有副本照常安装；`POLARIS_BUNDLED_SKILLS_SOURCE` 可显式指定本地源（显式指定后不联网）。不接 `npx skills add`：它内部仍要 clone GitHub，等于同样的超时风险再付一次，且落盘目录由外部 CLI 决定（装错目录比装失败更糟）
- **版本一律钉死（可复现）**: `BUNDLED_SKILL_SPECS` 是升级上游版本的**唯一入口**——`archify` 钉 tag `3.2.0`，`diagram-design` 上游没有 release tag，钉 commit SHA。为此新增 `fetchRepoAtCommit()`：`git fetch --depth 1 origin <sha>` 后 checkout（`clone --branch` 不认 SHA）。同一 polaris 版本在任何机器、任何日期装到的技能内容一致
- **源统一收在 `devops/vendor/bundled-skills/`**: 与 `superpowers/` 同性质——本地后备副本，优先从上游下载，**不提交 git**（`.gitignore: devops/vendor/*`）。`package.sh` 打包时拷进 `release/components/bundled-skills/`，随离线包一并分发，`install.sh` 的 preseed 落到 `~/.polaris/components/` 后走同一条本地通道
- **`copyDirContents` 支持 `shouldCopy` 过滤**: 附带技能按目录整拷，同时用谓词过滤掉 `PROVENANCE.md` / `README.md` 与 `archify/examples/*.html`（15 个渲染成品，12MB；同目录 33 个 `.json` schema 示例保留）。不采用「拷完再删」——删除动作既多余，又会触发沙箱拦截
- **安装手册补充**: macOS / Windows 两份手册在 `polaris init` 一节说明这两个技能装在哪、为什么不在命令菜单里、以及网络失败时的提示
- **维护者升级工具 `devops/sync-bundled-skills.mjs`**: 检查模式对比钉值与上游最新（只读）；`--update` 一条命令改完三处——钉值、`vendor/` 整目录、`PROVENANCE.md`——拉取失败不留半成品。不做定时自动升级：技能升级会改变行为且无测试覆盖，是否升级由发版前人工决定
- **本地副本带版本标记 `.polaris-bundled-ref`**: 修复「装过一次就永不更新」——此前只以 `SKILL.md` 是否存在判断副本齐备，改钉值后老用户（含开发机）永远拿不到新版；现在标记与钉值不一致即视为缺失并重拉。标记本身不随安装下发
- **维护者入口 `devops/dev.sh`**: 一条命令看清「现在是什么状态、该按什么顺序做」。顶部状态区（分支 / 版本 / 未提交改动 / CHANGELOG 顶部是否与 `package.json` 一致），下接按「日常 / 发版」分组的命令菜单，编号可直接当参数用（`bash devops/dev.sh 5`）以便脚本化。**菜单不复制各脚本的参数**（参数归脚本自己的用法头部，`h <编号>` 现读），发版项会先跑前置检查（版本号未升 / CHANGELOG 不一致 / 工作区脏 → 要求二次确认）

### Tests

- `skills-install.test.ts` 新增 `bundled skills 安装` 用例组（fixture 源，不依赖真实技能）：落 skills 根目录且不进 `polaris/`、不注入 `policies/`、`PROVENANCE.md` 不下发、本地源缺失时跳过且不阻断安装、trae flat 布局下不被扁平化成 `polaris-archify`、版本标记与钉值不一致时判为缺失

### Fixed

- **附带技能拉取的目标 URL 拼错**: `fetchRepo` / `fetchRepoAtCommit` 期望完整 URL（镜像改写只对 `https://github.com` 前缀生效），此前传的是 `owner/repo`，导致 `git` 报「does not appear to be a git repository」且失败被吞成「没装上」。现统一拼成完整 URL
- **拉取失败原因被吞**: `ensureBundledSkillsSource` 原先只返回 `missing` 名单，`init` 只打印技能名，无法区分网络问题与配置问题；现额外返回 `errors`（每个技能一行原因），`init` 逐条打印
- **密钥扫描误拦 vendored 副本与工作记忆导致发布中断**: `devops/prepublish-check.js` 改为按相对路径整体跳过 `devops/vendor/`、`release/`、`.workbuddy/`。前者是第三方 vendored 副本（`.gitignore` 排除、不进 npm `files`），命中的是 `superpowers` 上游测试夹具里的假 token；`release/` 是 `package.sh` 的产物，内容就是 vendor 的副本，重复扫描只会放大同一批噪声；`.workbuddy/` 是 AI 工作记忆，按设计会记录「什么写法会命中密钥规则」，天然带 token 字面样例（`dev.sh` / `publish.sh` 的脏检查同样排除它）

### Removed

- **发布包内的非分发文件（60 个）**: `assets/` 整目录在 npm `files` 白名单内且无任何过滤，此前把内部资料一起发出去 —— 清掉 `assets/.workbuddy/memory/` 32 个（内部项目记忆，等于把仓库约定与历史决策随包发给每个用户）、`assets/tmp/skills/coding/{normal,tweak}/` 14 个（已弃用的技能旧版实现）、`assets/zh/skills/prototype/build/evals/.work/` 7 个与 `.proto-verify.*.html` 7 个（evals 测试残留）。包内文件 748 → 688、解压体积 5.02MB → 3.65MB；`.gitignore` 同步补四条规则（`assets/.workbuddy/`、`assets/tmp/`、`assets/**/evals/.work/`、`**/.proto-verify.*`）防复发

### Changed

- **`prd` 技能族防「篇幅膨胀 / 内容空洞 / 表述冗余」**: 需求文档生成此前只堵「空洞」（基线唯一来源 + 事实假设分离 + 锚点禁复制），不堵「冗余」（有而啰嗦）。本轮四层补齐：前置约束（读者定位「禁科普/禁铺垫」、文风负面清单、按复杂度三档的篇幅/条目上限 800/2000/4000 字）、过程管控（冗余自检「可无损删减 ≥20% 才达标」、极简主义者角色锚定）、后置精炼（refine 合并时全篇冗余扫描）、评审兜底（review 维度4「无模糊表述」扩充空泛词/铺垫句/同义重复）。落点 `assets/zh/skills/prd/` 的 draft / refine / review

> 技能判据侧改动按双语言约定，待英文同步后补记本 Changelog：
>
> - `design` 阶段：图表要求与主审 S3.5 / S4.1 / S4.7 / S1 判定口径。

## What's Changed [0.1.2] - 2026-10-13

### Added

- **内网分发改到 Nexus 3（Nexus 2.15.1 方案作废）**: 原 Nexus 2.15.1 没有 npm 仓库插件（`npm-hosted` 实为 maven2 provider），`npm publish` 只把 packument 存成单个 leaf 文件、tarball 从不落盘——表现为元数据 200 / `npm view` 正常，但 `npm install` 与 `npm pack` 全 404（连经它代理的 34 个公网依赖 tarball 也 404），且「packument 已占同名路径、建不出目录」形成死锁，据此弃用。分发改到 `http://192.168.103.96:8081/repository` 上的 **Nexus/3.90.1-01 (COMMUNITY)**，三仓：`npm-hosted`（发布）/ `npm-proxy`（代理 registry.npmjs.org）/ `npm-group`（聚合读）；**发布只能进 hosted，group 只读**。认证按 Nexus 3 口径：启用 `npm Bearer Token Realm` 后 `npm login --auth-type=legacy` 写 `_authToken`（默认 30 天过期，Community 版无 User Token 过期配置项），需要长期发布改用 Basic `_auth=base64(user:pass)`（永不过期，两种写法不可并存）；匿名读须给 `nx-anonymous` 加 `npm-group` 的 browse / read，否则使用者装包直接 `E401`。`install.sh` / `install.ps1` / `publish.sh` 的 registry 常量、发布指南与两份安装手册同步换新地址与新口径，`publish.sh` 增补 tarball 下载检查——发布后验收判据由「metadata 200」改为 **tarball 可直接下载 + 全新缓存 `npm pack` 通过**
- **npm 分发与一键安装**: 包名由 `@polaris/polaris-flow` 改为裸名 `polaris-flow`（npm 上未占用，用户安装命令更短，同时移除 scoped 专用的 `publishConfig`）；新增根目录 `install.sh`（校验 node ≥ 20 与 npm → 全局安装 → 引导 `polaris init`，兼容 macOS/Linux/Git Bash）；新增 GitHub Actions `publish.yml`
- **源码在 GitHub、分发走内网 Nexus**: 托管 runner 在公网访问不到 `192.168.103.96`，故发布动作改由内网机器手动执行（`npm publish --registry <npm-hosted>`），`publish.yml` 相应改为 `Release Check`——推 `v*` tag 只做构建 + 密钥扫描 + `npm pack --dry-run` 文件清单自检、**不发任何包**；公网 npm 发布降级为 `workflow_dispatch` 手动触发并须显式勾选 `publish_public`（默认 false，杜绝推 tag 误发公网）。双平台并存方案废弃：**删除 `.gitlab-ci.yml`**（`.github/workflows/publish.yml` 成为唯一 CI），发布指南同步删掉 GitLab 相关注脚，通道 A 的「以后每次发版」改为「推 tag 校验 → 内网 checkout 该 tag 手动发布」两步
- **安装手册**: 新增《安装手册》——使用者视角的完整安装文档（现按平台拆分为 `docs/安装手册-macOS.md` 与 `docs/安装手册-Windows.md`）：前置条件自查、脚本/npm 两种安装方式、`polaris init` + `doctor` 初始化、升级与卸载、常见安装故障排查表、GitHub 不通时的镜像配置指引（单源引用 README-zh）与发布前的源码安装附则
- **发布操作指南**: 新增 `docs/发布操作指南.md`——维护者发版手册。按**通道拆分**成篇：开头对比两条通道（Nexus / 公网 npmjs）并声明「选一条走完，不混读」；第一节为与 registry 无关的共用前置（升版本、写 Changelog、自检清单、提交）；第二、三节分别是通道 A（Nexus 3：三仓布局、一次性准备五步——启用 `npm Bearer Token Realm` / 建发布角色与账号 / 开匿名读 / `npm login --auth-type=legacy` 或 Basic `_auth` / 读链路验收，手动发布或 `publish.sh`、四条验证、专属报错）与通道 B（公网 npmjs：账号与 token、包名确认、registry 校验、手动或 Actions 勾选发布、验证、专属报错）的完整平行流程；第四节撤包处置按通道标注差异（公网 72 小时限制 vs Nexus 无时限）；第五节为双通道同时发布的顺序
- **state.yaml 孤儿键登记（cs-foundation 审计批③）**: `TaskRuntimeVerifyState` 补 9 个技能已写入但未登记的键（`risk_escalation_reason` / `codereview_status` / `codereview_report` / `build_command` / `test_command` / `test_result` / `test_slots` / `semantics_review` / `semantics_skip_reason`）；`TaskRuntimeBuildState` 补 `constitution_exception` / `override`；`state.example.yaml` 同步登记并改写顶层 `verify_mode` 注释（裁定为保留且必须写入：verify 定档时与 `runtime.verify.verify_mode` 成对写入，非废弃键）
- **三方一致性校验修复**: `scripts/check_state_yaml_three_way.py` 的 TS 类型映射缺 `tasks` 段（`TaskRuntimeTasksState` 从未被解析），补一行后校验从基线 2 处失配转为全绿；技能侧 runtime/workflow 引用 66+11 条全部命中模板 + 类型
- **手动发布脚本 `publish.sh`**: 把《发布操作指南》通道 A 的步骤固化成一条命令，七步检查链——环境（node ≥ 20 / npm / pnpm，缺 `node_modules` 自动 `pnpm install --frozen-lockfile`）→ `package.json` 与 `CHANGELOG` 顶部版本一致 → git 分支/tag/工作区脏（`.workbuddy/` 排除，避免 AI 记忆误报）→ **该版本是否已存在于 registry**（存在即拦截，防 Nexus Allow Redeploy 静默覆盖，`--force` 才放行）→ `~/.npmrc` 认证 → `npm pack --dry-run` 清单与关键路径 → `npm publish` → 发布后四条验证（hosted / group / 版本号 / tarball 可下载，各重试 3 次）。参数 `--dry-run`（只检查不发）/ `--yes` / `--allow-dirty` / `--force` / `--registry`；凭据不进脚本，只读 `~/.npmrc`。发布指南 A-2、A-3、第五节同步改为脚本优先、手工命令留作等价备用
- **Windows 安装支持（`install.ps1` + 手册分平台）**: 新增根目录 `install.ps1`——`install.sh` 的 PowerShell 等价物，校验 node ≥ 20 与 npm → 从 Nexus 安装 → 定位 `npm prefix -g` 下的 `polaris.cmd` 验证版本；支持 `-Registry` 参数与 `NPM_REGISTRY` 环境变量，缺省仍指向 `npm-group`。Windows 适配细节（①–③ 平台适配，④–⑥ 安装期行为）：① 优先用 `npm.cmd` 而非 `npm`（PowerShell 里 `npm` 解析到 `npm.ps1`，会被执行策略拦住报「无法加载文件」）；② 文件存为 **UTF-8 with BOM + CRLF**（否则 Windows PowerShell 5.1 按 ANSI 解析导致中文乱码）；③ 安装前探测 `bash`，缺失时**明确警告**「hook 与 verify 打分器会静默失效」并给出 Git for Windows 与 PATH 配置指引（bash 是硬依赖：`hooks.json` 模板与 `hooks.ts:62` 均硬编码 `bash "…"`，`doctor.ts:135` 也将 bash 列为必检项）。安装手册按平台**拆分为两份独立自包含文档**：`docs/安装手册-macOS.md`（覆盖 macOS / Linux）与 `docs/安装手册-Windows.md`，原 `docs/安装手册.md` 删除、发布指南的引用同步更新。两份各自完整走完流程：前置条件自查、Windows 执行策略两种解法（单次 `-ExecutionPolicy Bypass` vs `Set-ExecutionPolicy CurrentUser`）、脚本与 npm 命令（Windows 用 `npm.cmd`）、`init`/`doctor` 说明（含 Windows 重点看 bash 项与环境变量的 `$env:` / `setx` 两种设法）、升级卸载、平台专属排查表、源码安装附则。安装期另加三项：④ 装前探测 `npm prefix -g` 指向的全局目录是否可写（建临时文件判断，目录不存在则向上找最近已存在祖先再探），**不可写直接退出**并给「管理员 PowerShell 重跑 / 把前缀改回 `%APPDATA%\npm`」两条路，不做 `--prefix` 静默替代；⑤ 新增 `-DryRun`（等价 `POLARIS_DRY_RUN=1`）与失败原因分类（E401/E403、E404、ETIMEDOUT、EPERM）；⑥ 装完若 `openspec` 缺失，直接给出安装命令。手册同步新增「需要管理员权限吗」判据小节（默认 `%APPDATA%\npm` 属当前用户 ⇒ 无需管理员；前缀指向 `C:\Program Files` 才需要）

### Fixed

- **hook 提示语不再写 /dev/tty**: `_polaris-cli.sh` 的 `_polaris_cli_tty` 原本优先向 `/dev/tty` 直写「polaris-flow CLI not found」等提示（宿主吞 stderr 时保证用户可见），但终端环境跑集成测试时子进程继承控制终端，消息绕过 stdout/stderr 导致 `session-start-sh.integration` 断言空字符串——两类场景无法区分。改为恒写 stderr（函数更名 `_polaris_cli_msg`），与测试契约一致、行为可测
- **`constitution_compliance` 模板值域对齐**: `state.example.yaml` 原注释声明 `true|false`，与 verify 技能实际写入的 `pass|violations:<N>|skipped:<reason>` 冲突（后者才能承载「文件缺失 + 用户批准跳过」的显式语义，与 build 段 `constitution_exception` 口径一致）——模板注释改为按实际值域声明

> 技能侧写点（`assets/zh/skills/coding/**` 的 workflow 全局字段同步、升降档留痕、plan 主审嵌套块等，见 `docs/plans/2026-10-20-zh-skills-state-audit-cs-foundation.md` §4 批②③）按双语言约定，待英文同步后补记本 Changelog。

### Changed

- **安装只支持全局安装（用户级 fallback 撤回）**: `install.sh` 原本在系统全局目录不可写时自动改装到 `~/.npm-global` 并把该目录写进 shell 启动文件，实测普通用户装完后 `polaris` 未能注册上 PATH；即使 PATH 修好，`polaris init` 装 openspec（`openspec.ts` 的 `ensureOpenSpecCli` 失败只返回 `failed`、不抛异常，降级继续）、`polaris update` 自升级（`self-update.ts:95`）、codegraph 安装（`codegraph.ts:72`）仍要写全局目录，等于得到一个只跑得起 `--version` 的残件，故该设计被否。现在：全局目录不可写 → **直接 `exit 1`**，只给 `sudo` 一条路；`--user-prefix` / `POLARIS_NPM_PREFIX` / `ensure_in_path` 整段删除，脚本**不写任何 shell 配置文件**（零副作用）；旧参数 `--user-prefix` / `--prefix` 报 exit 2。`install.ps1` 沿用同一原则，判据落地为「npm 全局前缀可写」（Windows 默认 `%APPDATA%\npm` 本属当前用户 ⇒ 不需要管理员）。两份安装手册同步改写安装方式 A/B、升级卸载命令与 `EACCES` 排查行，并新增「Linux 必须 sudo / Windows 何时需要管理员」的判据说明
- **`task-entry` 原语**: 新增 `polaris-flow task-entry --kind coding --as <技能> --mode <档>`，一次调用返回 `resume` / `handover` / `create` / `select` / `resolve-drafts` / `block` —— 把「选任务 → 判阶段 →（必要时）建任务」收敛成一条命令，判定全部留在代码里；新建时一步完成建目录 + 写 `workflow.mode` + 注册游标。`--mode` **只在新建时被写入**，判定阶段一律用任务**自己** `state.yaml` 里的值（工作流不被入口假设）
- **共享 policy `assets/zh/policies/task-entry.md`**: coding 三入口技能共用的「进入任务」流程。含刻意不放进命令的破坏性 / 需裁决分支（§5：孤儿 draft 的 A/B/C/D、「丢弃并新建」）。⚠️ **2026-10-14 已改**：执行层不再调用该原语 ⇒ 该文档**移入 `coding/intake/policies/` 成为 `intake` 私有细则**（随技能安装，不再注入其它技能）
- **候选列表的中文显示名**: `get-active-changes --format full` 每行新增 `phase_label` / `mode_label` / `skill_label`；中文名由 `phaseLabel` / `modeLabel` / `skillLabel` 从**既有阶段表与工作流表**派生（不新增任何映射表），技能只负责拼成 `中文(英文)`。取不到时为空串，显示层退回只显英文 —— 不猜
- **`append-active` 幂等**: 同一 `task_id` 已在列表里 → 视为成功且**不改动**已有条目。入口技能的「新建」与「采纳孤儿 draft」两条路因此可以**无条件**注册，不再需要「仅 `status=ok` 才执行」这类分支条件
- **`buildDispatchRow` 导出**: `--format full` 的单行构造从 `runGetActiveChanges` 抽出，供 `task-entry` 复用，避免第二份「运行态形状」
- **新建任务前校验 git 版本管理**: `task-entry` 的 `create` 出口在写目录前先确认项目已纳入 git（`git rev-parse --show-toplevel`），未纳入时 exit 3 并提示先 `git init` —— `.polaris/tasks/<id>` 产物需随仓走，无版本管理会让后续 ship / 归档找不到版本边界

### Changed

- **`tweak` 的 Step 0 从 154 行压到 23 行**: 编排段改为「引用共享 policy + 一条命令 + 按 `action` 分派」，`mode` 由调用方传入（`--mode tweak`）而非技能自己写死；`resolve-drafts` 与「丢弃并新建」两组分支移入 policy，技能不再各存一份
- **入口技能的两层重排**: `specify` / `normal` / `tweak` 把「选任务」与「判阶段」显式分层 —— 第一层只枚举游标、选出**一个** `task_id`（零个走创建流程），**不做**丢弃 / 新建；第二层只判「读得到吗 → 是不是本技能」
- **判定顺序与出口全族统一**: `plan` / `build` / `design` / `tasks` / `verify` / `ship` / `intake` 的 Step 0 统一为「**先判 `state_readable`、再判 `skill`**」，并补上 `skill=null`（旁路阶段 `retro` / 表外未登记阶段）的**阻断**出口 —— 此前这种行会落进「转交」分支去加载一个不存在的技能名
- **技能 Step 0/1 的写法向 `specify` 收口**: 候选呈现改为单行 `<task_id> (工作流：…，阶段：…，技能：…)`；判定项收敛为「`state_readable` → `skill`」两行；理由段降为 `<!-- -->` 注释；入口技能的「续写 / 丢弃并新建 / 取消」改用**字面标签**，不再与创建流程的 A/B/C/D 撞字母
- **术语统一：`workflow.mode` 的中文名统一为「工作流」**: 同一字段此前有两个名字（技能正文用「通道」、候选列表用「工作流」）。现把指代 `workflow.mode` 的 26 个文件统一为「工作流」（含 `快速工作流` / `常规工作流` / `工作流技能` / `工作流迁移` / `注册与工作流` 等）。**debug 族的 `channel` 与 SonarQube 的「探测通道」保持原词** —— 它们是另外两个概念，不参与本次统一
- **阶段只有一个存放处**: `.polaris/workflow.yaml` 的条目**不再承载 `phase`**，收敛为 `task_id` / `worktree_path` / `started_at` / `channel` —— 它只回答「有哪些在途任务」与「任务在哪」；阶段（顶层 `phase`）只存在于任务自己的 `.polaris/tasks/<id>/state.yaml`。读取位置由条目 `worktree_path` 决定（空 = 主仓；非空 = worktree 内同名路径），新增 `resolveTaskStatePath` 作为唯一解析入口
- **恢复分发改读 state.yaml**: `workflow-entry get-active-changes --format full` 的 `phase` 与 `mode` 现在同出一个文件，行结构新增 `state_path`（定位结果，便于排查）与 `state_readable`；`--phase` 过滤改为按各任务 state.yaml 的阶段过滤（默认 `ids` 格式仍不读 state.yaml，保持低成本）
- **阶段推进只走一个原语**: 所有技能的游标 phase 写入（`update-active --set phase=` / `append-active --phase=`）删除，阶段推进统一由 `task-state-entry enter-phase / complete-phase --next-phase` 完成
- **`tweak` / `normal` 的阶段语义与全链路统一**: 进入实施阶段不再写顶层 `phase: build`（进行中的事实由 `runtime.build.status` 承载）；顶层 `phase` 只承载「下一步该谁接手」，三条工作流自此同义
- **工作流名 `full` 更名为 `strict`**: 旧名与 `verify_mode` 的取值 `full` **同名不同义** —— 同一份 `state.yaml` 里两个 `full` 指向不同维度。新名描述真实特征（端到端全走、门禁不跳步），中文名由「完整」改为「严格」。写入侧白名单不含 `full`，误写会被 `task-entry` 以「未知工作流」拒绝。⚠️ **本条已修订**（2026-10-14）：初版曾写"存量数据无需迁移、读取侧归一"，但 `WORKFLOW_MODE_ALIASES` 与 `PHASE_ALIASES` **随后被删除** ⇒ `normalizePhase` / `normalizeMode` 已退化为纯 trim，**存量 `state.yaml` 写 `full` / `delivery` 不再被识别**
- **`polaris update` 第三方依赖按版本跳过重复安装**: openspec / superpowers / codegraph 安装前先探测「已装版本 vs 上游最新版本」，无更新时回显「已是最新 —— 跳过重复安装」并跳过（`--force` 仍强制重装）；codegraph 版本补记入 `skills-lock.json` 的 `sources`，与 openspec / superpowers 一致
- **`task-init` 回填仓库根与安装信息**: coding 任务 `state.yaml` 初始化时从项目 `.polaris/config.yaml` 回填 `main_repo_root` / `worktree_dir` / `install_time` —— 此前模板占位符 `<project_root>` 与样例安装时间原样落盘，任务全程无人修正，跨仓 / 归档消费时指向不存在的路径
- **阶段开始时间键名统一为 `started_at`**: `state.example.yaml` 与任务 state 类型此前声明 `start_time`，而 `task-state-entry enter-phase` 自脚本接管 state 写入起一直是 `started_at` —— 两条官方路径键名互相不一致，导致 specify 之后各阶段 `start_time` 恒空、真实时间落在类型之外。现模板 / 类型 / coding initPatches 全部对齐 `started_at`（与 requirement / testcase / debug 家族 initPatches 同名），存量 state 不做迁移

### Fixed

- **项目选择弹框「失效」徽章样式块未闭合**: `.badge--stale` 少写结束括号，后续项目操作按钮规则被吞进该块，Vite 压缩 CSS 时报 `Expected "}" to go with "{"`
- **入口技能采纳孤儿 draft 后永远进不了游标**: `task-init` 报 `status="existing"` 时选「继续最近 / 选择一个」的两条路都跳过注册，而它采纳的恰恰是**游标里没有**的 draft（这正是它成为孤儿的原因）。后果是该任务既无法被其它技能发现，还会在 `finalize` 的 `rename-active` 处以 exit 3 阻断，且每次重进命令都会再问一遍。现由 `append-active` 幂等 + 无条件注册修掉
- **采纳时工作流写入被跳过**: 同一分支此前一并跳过 `workflow.mode` 覆盖，会让任务停在模板默认的 `normal`（`tweak` 任务被当成常规工作流）。现与注册一并无条件执行
- **worktree 任务的阶段与工作流读错文件**: `--format full` 原先一律从主仓路径读 `state.yaml`，而任务目录被 `worktree-create` 搬进 worktree 后（主仓副本改名为 `<id>.snapshot`）该路径并不存在 —— `mode` 读成空串会让 `normal` / `tweak` 任务被误派给 `plan` / `specify` 技能，工作流丢失。现按条目的 `worktree_path` 定位
- **阶段白名单校验缺口收敛**: 原先绕过 `checkPhaseWrite` 的 5 处 `task-state-entry set --set phase=X` 改为 `complete-phase --next-phase`，阶段写入不再有第二条路径
- **入口技能的在途任务判定漏掉「恰好 1 个」**: `specify` / `normal` / `tweak` 的判定表把「长度」与「每行 skill」两个维度混在一张表里，单任务时只能靠猜；现统一为 `零个 / 唯一 / 多个` 三段
- **state.yaml 读不到时的静默降级**: 新增 `state_readable` 标记并写入各技能 Step 0 —— 该行**被选中时**才阻断（把 `state_path` 交给用户人工确认），不得当成「零个」新建

### Tests

- `task-entry.test.ts`（新增，13 项）：`create` 的落盘与注册、`create → resume` 链路闭合、六出口（`resume` / `handover` / `select` / `resolve-drafts` / `block`）判定、`--task-id` 直判、四类参数错误
- `task-entry.test.ts`：`tmpRepo` 改为先 `git init`（匹配新增的 git 前置校验）；新增「无 `.git` → exit 3 提示 `git init`，且不建目录 / 不注册游标」用例
- `workflow-entry.test.ts`：新增 worktree 任务按 `worktree_path` 读阶段（含 `state_path` 断言）、`state_readable=false` 时 `skill` 为 `null`、条目不含 `phase`、中文标签三类回归
- `state-next.test.ts`：新增「state.yaml 读不到 → `NEXT: done`」与「worktree 任务从 worktree 内解析」用例；全部用例的阶段改为写入 state.yaml
- `dashboard-scan.test.ts` / `dashboard-write.test.ts` / `delivery-cleanup.test.ts`：阶段来源改为 state.yaml 的断言改写；面板「推进阶段」改为写 `state.yaml` 并新增"state 缺失即拒绝"用例
- `update-deps-version.test.ts`（新增，7 项）：`isConcreteVersion` 识别 semver / 拒绝 `local`·`HEAD`·`npx-latest` 占位符；`hasNoVersionUpdate` 的相等、已装更新、有更新、版本缺失、不可比五类边界

## What's Changed [0.1.1] - 2026-08-04

### Added

- **测试用例设计命令**: 新增 `assets/zh/commands/testing/create-testcase.md`（→ `/polaris:testing:create-testcase`，testing 分类子目录），交出到 `testing:discovery`，用于启动测试用例设计工作流（澄清测试意图 → 编写用例集 → 完善与独立评审 → 准出交付）。前置为定稿 PRD 且含验收标准，缺失时提示先走 R02 / T02
- **验收标准编写命令**: 新增 `assets/zh/commands/testing/acceptance.md`（→ `/polaris:testing:acceptance`），交出到 `testing:acceptance`（同 flow 菜单 T02），用于把需求条目转换为 GWT 可判定验收标准（需求条目拆解 → 按场景编写 → 可验证性自检 → 输出清单）。前置为需求条目 / 功能点清单（PRD / 需求基线路径或口述功能点），缺失时阻断并提示先走 R02；flow.md T02 路由行、使用指南场景表与详情节、README-zh 同步该入口
- **需求族族级命令 `polaris:prd`**: `assets/zh/commands/prd/discovery.md` **迁移**为 `assets/zh/commands/prd.md`（→ `/polaris:prd`），交出到 `prd:discovery`。原分类子目录文件不再落盘，`prd/` 下只保留 `readiness.md`——与 prototype 族的「族级命令 + 同族子命令」结构对称。命令正文补注同族另一入口 `/polaris:prd:readiness`，并说明 R01 编写用户需求（`prd:userstory`）技能尚未提供、需要时可直接从原始描述起步
- **原型族独立入口命令**: 新增 `assets/zh/commands/prototype.md`（→ `/polaris:prototype`）与 `assets/zh/commands/prototype/review.md`（→ `/polaris:prototype:review`），分别交出到 `prototype:blueprint` 与 `prototype:review`。此前原型族 4 个技能只有 2 个命令入口、且都藏在 `/polaris:flow` 菜单后，用户想「改几个页面」或「单独把关一次」没有直达路径。`build` 刻意不给独立入口（返工诉求由链内流转承接）；`review` 命令标注必需输入（原型 `.html`，缺失阻断）与降级输入（需求文档 E1 / 已确认蓝图 E2，缺失不阻断但结论降级），**不写「基于需求」**，以免误导出「无需求文档即不可用」的结论
- **CLI 双入口分流**: `polaris` 仅暴露用户生命周期命令（init / status / dashboard / doctor / update / uninstall）；hooks/scripts 所用命令（workflow-entry、task-state-entry、worktree-* 等）仅挂在 `polaris-flow`；`uninstall` 仍为入口占位（尚未实现）
- **polaris dashboard**: 用户面单命令入口（`init` / `status` / `dashboard` / `doctor` / `update` / `uninstall` 六条生命周期命令之一）。**注**：本条原先描述的是「实现在同级 `polaris-web`、本仓只留启动器」的形态，该形态已在同版本内被下方「Dashboard 并入本仓 / 单进程单端口」取代 —— 保留此条仅说明命令归属，形态以 M1/M2 条目为准
- **hotfix-branch-create / git-branch-merge**: 核心模块 `git-branch.ts`（原 hotfix-branch）；`polaris hotfix-branch-create` 基于主干建 `hotfix/<issue_id>`；新增 `polaris git-branch-merge` / `scripts/git-branch-merge.sh` 将指定分支以 `merge --no-ff` 合入主干（脏检查、冲突 abort、源分支保留）；`diagnose` Step 3.1.B / `closeout` 生产收尾分别调用创建与合并脚本
- **worktree-commit-remove**: 新增 `polaris worktree-commit-remove` / `scripts/worktree-commit-remove.sh`：在 worktree 内 `add -A`+`commit`（已干净则跳过），再 `git worktree remove`；`closeout` 测试通道 worktree 收尾改调该脚本
- **init Superpowers 网络逃逸**: 支持 `POLARIS_GITHUB_MIRROR` 改写 clone URL、`POLARIS_SUPERPOWERS_PATH` 本地目录安装；git 默认 `HTTP/1.1` 以规避 HTTP/2 framing 失败
- **init 物化 docs/tasks 目录**: `initializePolarisCommonLayout` 按 `config.example.yaml` 的 layout 创建 `.polaris/tasks`、`openspec`、`docs/{prd,prototype,architecture,design,testcases}`；`generatePolarisConfig` 继续将 `layout.tasks.root` / `layout.docs.root` 写成项目绝对路径，docs 子键保持相对名
- **SessionStart subagent agents 缓存**: SessionStart 按宿主 `platformId` 扫描项目级 agents（算法对齐 `platform-probe.md`），写入 `.polaris/.cache/subagent-probe.json`（与 `subagent-probe` 输出同构），并注入 `SUBAGENT_PROBE_CACHE`；core `scanSubagents` / `buildSubagentProbeSnapshot`；probe 契约改为优先读该缓存再做 `task_type`/`subagent_id` 过滤
- **SessionStart subagent 能力注入**: SessionStart 按宿主 `platformId` 解析并注入 `SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`（与路径变量同渠道：additionalContext / Cursor env / `runtime-env` / `CLAUDE_ENV_FILE`）；能力来自 `Platform.supportsSubagent`；编排在仅用默认通用 Agent 时可跳过空转 probe
- **task-state-entry**: 新增 `polaris task-state-entry` / `scripts/task-state-entry.sh`，对 `.polaris/tasks/<id>/state.yaml` 做持锁 RMW；支持 `get`/`get-json`/`set`、`enter-phase`/`complete-phase`、`set-identity`/`get-identity`（身份字段均为顶层键，无 `naming` 块）；coding 走 `runtime.<phase>`，prd/prototype 走顶层阶段块
- **workflow `--kind prototype`**: `workflow.yaml` 新增 `prototype_tasks` 列表；`workflow-entry` / `task-init` / `draft-create` / `state next` / `status` 接受 `--kind prototype`（对齐 blueprint/build/ship 脚本调用）；原型任务不建 draft，须 `--task-id` 直建 `.polaris/tasks/<id>/`，初始 phase=`blueprint`
- **manifest ignoredFiles**: `assets/manifest.json` 的 `ignoredFiles` 在 `readAssets` 收集阶段生效；支持精确路径、`dir/name` 目录树同名、以及纯 basename（默认 `README.md` / `.DS_Store`）；skills 安装另有同名兜底跳过
- **polaris-flow 功能入口命令**: 新增 `assets/zh/commands/polaris-flow.md` 作为统一入口，让用户先选再做而非直接开工——按 `.polaris/config.yaml` 的 `platform` 查询问工具注册表确定工具名（不写死 `AskUserQuestion`），依次单选「功能类别（开发/维护/需求/测试）→ 具体功能（共 11 项）」，再收集附加上下文（文件/目录/文字说明），最后按选择路由到对应入口技能；命令本身只做选择与路由，不产出任何需求、设计、代码或测试产物
- **命令资产 `{{SKN_SPR}}` 展开**: `installPolarisCommandsForPlatform` 新增 `skillsLayout` 参数，落盘时把命令正文的 `{{SKN_SPR}}` 展开为 `:`（nested）或 `-`（flat），使命令内引用的技能名与落盘技能名一致；此前命令文件原样拷贝，跨布局必然引用失效
- **命令文件分步写出**: `install/commands.ts` 新增 `writeCommandFile`，按文件粒度处理 overwrite 跳过与占位符替换，替换 `runCopyJobs` 的整批拷贝
- **config get CLI**: 新增 `polaris-flow config get language [path]`，读取 `.polaris/config.yaml` 的 `language`（支持 `--json` 输出 `language_name`）
- **get-language-name.sh**: 共享脚本 `assets/shared/scripts/get-language-name.sh`，调用 `config get` 并将 `en`/`zh` 翻译为显示名称（English/中文），init 后位于 `PLUGIN_ROOT/scripts/`
- **SessionStart 路径注入**: core `runSessionStart` 返回 `paths`（repoRoot / platformId / pluginRoot）；commands 映射为 `PLUGIN_ROOT` 等，经 `additionalContext` / Cursor `env` / `CLAUDE_ENV_FILE` / `.polaris/.cache/runtime-env` 注入会话
- **宿主 hook stdout 协议**: 分发器按平台序列化 JSON（Claude/Trae `hookSpecificOutput`，Cursor `additional_context`/`env`）；过程日志改走 TTY，避免污染宿主 stdout
- **宿主 hook stdin 归一**: Claude/Cursor/Trae 字段别名与事件判别联合；`HostHookHandler` 为分发器（读 stdin / 写 stdout / 按 event 派发），事件实现为 `HostHookEventHandler`；宿主 `.sh` 统一 `polaris-flow host-hook`
- **工作流 hooks 调用说明**: 新增 `docs/workflow-hooks-call-order.md`，按 clarify→delivery 梳理 hooks 调用顺序、作用、内部依赖与命名债
- **平台安装布局**: 按平台 `skillsLayout`（nested / flat）将 polaris 资产装到正确目标目录；flat 叶技能为 `polaris-<family>-<skill>/`，nested 进 `skills/polaris/{family}/`
- **包内公共内容安装**: init/update 同步安装 adapters、policies、templates、hooks、scripts 到插件根
- **agents 安装**: 将 `assets/<lang>/agents/` 下评审 agent（含 `propose-review-agent`、`design-review-agent`、`openspec-artifact-review-agent`、`openspec-review-agent`）写入 `.<platform>/agents/`；session-start 注入 `challenger.model`
- **outside-voice 协议与模板**: `policies/outside-voice.md`、`templates/outside-voice-prompt.tmpl.md`
- **propose 主审**: 新增 `propose-review-agent`；`polaris-flow-propose` Step 4.6 派发主审 + 询问 Outside Voice
- **Dashboard 并入本仓**: `polaris-web`（Vue 3 + Vite 前端）与 `polaris-cli` 的 Dashboard API 一并并入；前端落仓库根 `dashboard/`、API 落 `src/dashboard/`，两源仓退役。迁移由 `scripts/migrate-dashboard.js` 以复制方式完成（白名单驱动、源仓只读、默认预演）
- **polaris dashboard 单进程单端口**: 同一端口同时提供 `/api/*` 与前端静态资源（`dist/web/`），就绪后自动打开浏览器；新增 `--api-only` 供前端 HMR 开发、`--no-open` 关闭自动打开。`build.js` 在 tsc 之后追加 vite 步骤，前端产物与后端编译产物同级不混层
- **Dashboard API 契约**: 新增 `docs/specs/2026-09-18-dashboard-api-contract.md` 冻结 `/api/*` 的端点、字段名、错误形状与只读性 —— 前端纯 JS、后端 TS，无共享类型，契约是唯一形式化保证
- **任务类型布局表补阶段与产物**: `src/core/config/task-kind-layout.ts` 新增 `phases` / `artifacts` 与 `getKindPhases` / `getKindGroups` / `phaseGroupOf` / `phaseIndexIn` / `isKnownPhase` / `getKindArtifacts` / `getKindLabel`。「kind → 阶段」自此有单一真相，Dashboard 不再依赖任何 YAML 流程定义
- **Dashboard 扫描层**: 新增 `src/dashboard/scan/`（游标 / 运行态 / 文件树三个扫描器）。归档扫描覆盖两个落点 —— `.polaris/archive/`（含 prototype 嵌套）与 `docs/troubleshooting/`（debug 族）
- **phase 真相归一设计**: 新增 `docs/specs/2026-09-19-phase-truth-unification-design.md`，查实「phase 权威是 workflow.yaml 游标而非 state.yaml.phase」并列出去重方案与待决项
- **M3 写操作实施计划**: 新增 `docs/plans/2026-09-19-dashboard-integration-m3.md`（8 个 task、决策台账 D4/D17–D21、逐条带行号的事实核对）
- **`task-state-entry set-checkbox` 原语**: 勾选 `tasks.md` 的一行，持 `task-state-<id>.lock`，并在**同一次锁内**同步 `state.yaml` 的 `runtime.build.{total_tasks,completed_tasks}`；只替换目标行的复选框字符，缩进/正文/CRLF 逐字节保留；幂等。序号取「第几个复选框」而非行号
- **`src/core/hooks/tasks-checkbox.ts`**: 复选框的规则与编辑收敛为一份（`CHECKBOX_LINE_RE` / `countCheckboxes` / `applySetCheckbox`），读取方（`scan/files.ts`）与写入方共用，消除两侧各自推导导致的静默错位
- **Dashboard 三个写端点**: `POST /api/tasks/:id/checkbox`、`POST /api/tasks/:id/phase`、`POST /api/tasks/:id/cleanup`（均转调 CLI 原语并持 `.locks/`，`src/dashboard/` 自身不写项目文件）
- **`GET /api/tasks/:id/plan-lint`**: 只读校验任务计划文件，转调本仓 `tasks-lint`；`pass: null` 表示「没有可校验的计划文件」而非失败
- **`planDeliveryCleanup` 预演**: 交付清理前先算出将删除的路径与将移除的游标条目
- **`ProjectView`（含 `stale` / `reason`）**: 项目注册表条目叠加运行期判定，每次读时算、不落盘
- **phase 写入校验**: 新增 `src/core/hooks/phase-validation.ts`。`workflow-entry`（`update-active --set phase=`、`append-active --phase=`）与 `task-state-entry`（`enter-phase` / `complete-phase` 的 `--phase` / `--next-phase`）写入前校验合法性，非法值以退出码 3 中止并打印合法集合；校验发生在**取锁之前**。`--force-phase` 是唯一绕过口，且**不静默** —— 记入 `.polaris/overrides.log`（时间/op/kind/task/skill/写入值/当时合法集合）
- **`skillForPhase` 与写入白名单**: `src/core/config/task-kind-layout.ts` 的阶段表新增 `skill` 字段（缺省 = 同名；显式 `null` = 无自动衔接，三处例外逐条登记），并导出 `skillForPhase` / `normalizePhase` / `isWritablePhase` / `writablePhaseList`。「阶段 → 技能」自此只有一份真相
- **`polaris update` 三层可范围更新**: 原命令只重拷 Polaris bundled 资产 —— 程序本体仅打印升级提示、OpenSpec / Superpowers / Codegraph 完全不碰。现拆为可独立选择的 `program`（npm 包）/ `assets`（skills·commands·agents·rules·hooks）/ `deps`（openspec·superpowers·codegraph）三层，CLI 新增 `--only` / `--skip`（组名 `assets` / `deps` / `all` 展开为成员）；单层失败不拖累其它层
- **程序本体自更新**: 新增 `src/core/deps/self-update.ts`，探测用户实际使用的包管理器（先读 `npm_config_user_agent`，再按本包安装路径特征回退）后执行全局安装 `@polaris/polaris-flow@latest`；`npx` / `bunx` 临时执行场景下全局本无该包，降级为只提示以免留下意外全局包；registry 不可达单独成一档状态。不做「下载 tarball 覆盖 `dist/`」式自替换 —— 重复实现包管理器已有能力，且跨平台与权限成本高
- **资产源指纹门控**: 新增 `src/core/update/fingerprint.ts`，按平台、按类别对「该类别会写出的源文件内容 + 影响落盘的布局 / config 输入（`skillsLayout`、`commandLayout`、`agentToolMap`、模型槽位、`rulesFormat`、`hookFormat`、`scope`）」求 sha256，写入 `.polaris/skills-lock.json` 的 `assets`；取代原 `manifest.version` 与 `.polaris/installed-version` 的比对 —— 版本号并不代表内容是否变化
- **托管文件清理 `--prune`**: 新增 `src/core/update/prune.ts`，删除 Polaris 独占命名空间内已不在当前资产清单的陈旧产物（nested 走整棵 `<ctx>/skills/polaris` 与 `<ctx>/commands/polaris`；flat 走 `polaris-*` 条目），并清掉因此变空的目录。agents / rules / hooks 与用户自有内容共用目录，无法在不误删的前提下判定归属，**刻意不参与清理**。安装器改为回传落盘文件清单（`CopyStats.files` 与 `PolarisInstallResult.installedFiles`），清理因此无需重新推导落盘路径
- **`skills-lock.json` 成为安装状态唯一来源**: `LockFile` 新增 `assets`（各平台各类别指纹）与 `updatedAt`；新增 `readLockFile` / `saveLockFile` / `getSkillsLockPath`，`writeLockFile` 保留供 init 使用并可携带指纹
- **install 内核支持按类别执行**: `installPolarisForPlatform` 新增 `options.only` / `options.overwriteHooks`（缺省全类别、跟随 `overwrite`，init 行为不变）
- **Codegraph CLI 可升级**: `ensureCodegraphCli` 新增 `upgrade` 参数、`installCodegraph` 新增 `upgradeCli`；`polaris update` 传 true 时已装 CLI 也重新拉 `@latest`，但已有 `.codegraph` 索引时不重建（重建代价高）
- **维护组编号统一为 M01 / M02 / M11 / M12**: `flow.md` 中 7 处旧编号 M03 / M04 残留全部更正（HARD-STOP #11、执行状态枚举、零步触发条件、测试场景映射、别名映射 M11/M12 等）；`policies/hard-stops.md` H14 规则与自检话术同步；`docs/command-usage-guide.md` 场景表与 FAQ 的 M02/M03 旧编号更正——测试缺陷修复入口现编号为 M02，代码评审为 M11、重构为 M12
- **testcase 命令定名 `create-testcase`**: `assets/zh/commands/testing/create-testcase.md` 的实际安装命令为 `/polaris:testing:create-testcase`（命令名由文件路径决定），frontmatter `name`/`trigger` 与文件名对齐为 `create-testcase`，`flow.md` T01 行、README-zh、usage-guide 与安装测试同步更正
- **flow.md 内部矛盾修复**: 快捷路径示例「编号如 P02」更正为 C02（P02 在本文件菜单中是评审原型）；retro 适用范围「P01/P02/P03」更正为 C01/C02/C03；零步范围自相矛盾消除——P01–P02（原型）从「需求内容必须非空」清单移除，与「P01–P02 不进零步」对齐；R02 前置更正为「无硬前置：原始需求即可起步」（与 prd.md 命令及 prd/discovery 技能口径一致，原「需先执行 R01」在 R01 不可用时构成永久阻断）；sdd 命令链尾口径对齐 flow.md（retro 移出阶段链，注明可选不占游标）；tweak / normal / sdd 命令描述去除 brainstorming 等遗留词并改用菜单 C 编号
- **技能侧清除菜单编号引用**: 落实「菜单编号只存在于命令层」的编号边界约定（已写入 AGENTS.md）——coding 族 4 个 SKILL.md（normal / tweak / ship / plan）、8 个 policies / templates、`skills/README.md` 共约 56 处 P01/P02/P03 全部改为模式名（tweak / normal / 完整链路）或技能名，消除技能对菜单重编号的耦合（M 组重编号曾泄漏污染 13 个技能文件）；状态值 `outside_voice: not_run:p02-compressed` 更名为 `not_run:normal-compressed`（无代码消费方）；`ship` 内部流程概念「P01 快速通道」更名为「tweak 快速通道」（与 `workflow.mode=tweak` 对齐）；豁免 `prototype/blueprint` 的 Page ID 前缀（`<前缀>-P01`，原型页面编号体系，与菜单编号无关）
- **coding 工作流技能流程图文档**: 新增 `docs/architecture/coding-workflow-flows.md` —— 以 13 张 Mermaid 分图 + 5 张对照表描述 coding 族 10 个技能的组织与流转。总览层：三条通道（tweak / normal / 完整链路）与双向升降档门、完整链路阶段-技能-产物-游标对照。技能层：`tweak`、`normal` 及完整链路 8 个技能（`specify` / `plan` / `design` / `tasks` / `build` / `verify` / `ship` / `retro`）各自的内部 Step 流，逐个标出人工确认阻塞点、决策分支与出口转交（含 `plan` 的 design / tasks 双出口、`retro` 的旁路口径）。附：`verify` 三段验证轨道与 `verify_mode` / `review_mode` / `build_mode` / `risk_level` 取值、阻塞点总览、游标写入点与恢复清单四件、通用约束（H8 / H10 / H12 / H13 与 TDD 逐任务自动标注）。以 `task-kind-layout.ts` 阶段表与各 `SKILL.md` 为权威源，刻意规避把 `state.yaml.phase` 当作进度、把 `retro` 接入游标主序列两类常见误读；全部图形经 mermaid 解析校验通过

### Tests

- **CLI 双入口**: polaris 帮助仅生命周期六命令；polaris-flow 含 runtime；resolveCliEntry 识别 bin 名
- **dashboard 路径解析**: POLARIS_WEB_PATH / 包根兄弟 / cwd 兄弟
- **git-branch**: 覆盖 hotfix 创建（干净/脏/已存在/缺参）与合并进主干（成功保留源分支、脏阻断、分支不存在、源=主干）
- **worktree-commit-remove**: 覆盖有改动提交并 remove、已干净跳过提交仍 remove、缺 message
- **Superpowers 安装**: 覆盖 `trae-cn` agent id、GitHub 镜像 URL 改写、git HTTP/1.1 默认、init 摘要「Polaris 成功 + Superpowers 失败」
- **workflow-entry 排序**: `get-active-changes` 按任务目录下一层文件 mtime 升序（最近工作的在最后一项）；覆盖产物 mtime、`--phase` 先过滤再排序、缺 `state.yaml` 回落其它文件 / 全无文件排最前、mtime 全相等回落 YAML 顺序、testcase 族读 `.polaris/testcases/`
- **原型族命令落盘**: claude nested 断言 `polaris/prototype.md`（族级命令）与 `polaris/prototype/review.md` 同级共存、技能名展开为冒号；cursor flat 断言扁平化为 `polaris-prototype.md` / `polaris-prototype-review.md`；`resolveCommandDest` 补族级命令与同族子目录命令并存的用例（全仓首例，防止前者被后者吞并）
- **需求族命令迁移**: claude nested 断言 `polaris/prd.md` 交出到 `polaris:prd:discovery` 且**旧路径 `prd/discovery.md` 不再落盘**；cursor flat 断言落盘 `polaris-prd.md` 且 `polaris-prd-discovery.md` 不存在；`resolveCommandDest` 补 `prd.md` / `prd/readiness.md` 用例
- **测试用例设计命令落盘**: claude nested 断言 `polaris/testing/create-testcase.md` 交出到 `polaris:testing:discovery`；cursor flat 断言扁平化为 `polaris-testing-create-testcase.md`；`resolveCommandDest` 补 `create-testcase.md` 用例
- **命令一致性修复同步**: 路由表编号断言改为 M01 / M02 / M11；testcase 落盘路径改为 `polaris/testing/create-testcase.md` / `polaris-testing-create-testcase.md`；H14 与 flow.md 开发类清单一致性断言改为「M01 / M02 / C01–C03」

### Changed

- **验收标准清单模板**: `testing/acceptance` 的验收标准清单从技能正文抽出为 `templates/acceptance-criteria-template.md`；Step 4 落盘前必须读取该模板，按其章节与表格写入，避免清单结构散落在技能步骤里
- **flow 路由表独立入口标注**: `flow.md` 第四步路由表为**所有存在独立命令的行**补注命令名（M01 / M04 / R02 / R03 / T01 / T03，P01 / P02 已在上一轮补），M02 明确标注「无独立入口命令」；`README-zh.md` 的「直达命令」清单同步补齐 `prd` / `prd:readiness` / `prototype` / `prototype:review` / `testcase` / `bugfix` / `testing:review-testcase`（此前只列了开发三项与 hotfix）
- **测试评审命令改名后的引用对齐**: `assets/zh/commands/testing/review.md` 改名为 `review-testcase.md`（命令名 `/polaris:testing:review-testcase`，技能名仍为 `testing:review`）后，`flow.md` 路由表 / `README-zh.md` / `docs/command-usage-guide.md` 中已失效的 `/polaris:testing:review` 引用同步更正
- **workflow 扁平**: 通道决策不再拆 `workflow.tweak` / `workflow.normal`，升档、降档和信号都写在同一份 `workflow` 上，用 `mode` 区分通道；默认不再双写字符串 `workflow` 与 `workflow_state`。读取时把旧嵌套段和写错到 `runtime.tweak` / `runtime.normal` 的决策折进扁平对象，避免进行中任务丢字段
- **Superpowers agent 映射**: `npx skills add` 使用平台 id（`trae-cn`）而非展示名（`Trae-CN`），与 skills CLI 注册键对齐
- **init 摘要**: Superpowers 失败单独标为组件失败，不再把已成功安装 Polaris 的平台只写成「失败：Trae-CN」
- **Superpowers 失败提示**: 明确 clone 与 npx 都依赖 GitHub，不再声称 npx 在国内更稳
- **Platform.supportsSubagent**: subagent 能力改由 `platforms.ts` 的 `Platform.supportsSubagent` + `resolveSubagentCapability` 表达，删除独立 `subagent-capability.ts`；`qoder` 重新登记且 `supportsSubagent=false`（inline）
- **命令注册文档**: `assets/zh/adapters/command-registration.md` 由「各宿主手动注册方式」（Trae 手动声明 / CodeBuddy `plugin.json`）重写为「宿主中立 Markdown + 落盘位置表 + 已注册平台表」，与 `init` / `update` 的实际分发行为对齐，去掉已失效的 `/pofl:*` 与旧平台描述
- **polaris-flow 维护类选项标注「暂不可用」**: M01/M02/M03 三项的入口技能均未落地（`maintance/hotfix` 与 `maintance/codereview` 无对应技能，`coding/` 族下也不存在 `refactor`），此前选中会直接撞上技能加载失败。现保留菜单，但在选项描述与路由表两处标注「⚠️ 暂不可用」，并在加载前拦截——照实告知用户缺的是哪个技能、询问是否改选其他功能；HARD-STOP 新增第 10 条，禁止对暂不可用选项直接开工或换用其他技能顶替，确保用户明确知道本次什么都没做而不是拿到一份错位产物
- **prd/discovery Step 2 重构为「需求组」统一流程**: 将原 2.3 分叉点（非拆分路径 / 拆分路径两套不对称步骤）重构为 2.3~2.6 四步串行——2.3 判断是否拆分 → 2.4 产出「需求组」（不拆分给需求内容 + 推荐名，拆分给子需求拆分建议 + 推荐名，归一为 1 或 N 个需求）→ 2.5 对每个需求建目录（`task-init`）、写需求内容初稿、登记 workflow 游标（`append-active`），形成可独立恢复的基础任务 → 2.6 扫描任务目录列出清单、让用户明确选中一个推进；命名由「独立阻塞点」降为「推荐名默认采用、用户可改名」；「都要做」「按建议来」「只确认清单」均判为未选择；未选中任务状态维持「未启动」，后续经 Step 1 的「B. 选择一个」恢复；任务多于 4 个时按业务系统分组两级串行询问；Step 1.5 补齐按 `state.yaml` 判断基础任务（直接进 Step 3）/续写/后续阶段的恢复映射
- **平台探测路径**: `detectionPaths` 改为相对用户主目录（`.claude` / `.cursor` / `.trae` / `.trae-cn`），去掉误提交的 `/Users/jason/...` 绝对路径；`detectPlatforms` 同时认项目 `contextDir` 与主目录标记
- **安装 config layout 路径物化**: `generatePolarisConfig` 写入 `layout.worktree` / `openspec` / `tasks.root` / `docs.root` 绝对路径；模板键 `platform` 改为 `platforms`
- **workflow 物化**: init 仅拷贝模板三列表，不再写入 `version` / `install-time`
- **插件根 polaris**: 落盘目录由 `skills/polaris-flow` 改为 `skills/polaris`；flat 叶技能为 `polaris-<family>-<skill>/`；`{{SKN_SPR}}` 仅为 `:`/`-` 分隔符；policies 注入叶技能；跳过 `backup/` 与 `requirements-engineering/`
- **task-init `--kind`**: 必填 `change|requirement|testcase`；change/testcase 建 `draft-*`；requirement **不建 draft**，须 `--task-id` 直接初始化 `.polaris/tasks/<task_id>/`；testcase 落 `.polaris/testcases/` + `testcase_plan.md`；`draft-create` 同步要求 `--kind`（拒绝 requirement）
- **workflow.yaml 多列表游标**: `active_changes` / `pending_triages` 替换为 `change_tasks` / `requirement_tasks` / `testcase_tasks`（字段 `task_id`）；`workflow-entry` 必填 `--kind`，身份旗标改为 `--task-id` / `--where-task-id`；删除 triage ops；无旧 schema 迁移（需重物化 / `polaris update`）
- **hooks/scripts 目录分离**: 宿主注册入口仅保留 `hooks/session-start.sh`；Skill 调用的薄包装与 `_polaris-cli.sh` 迁至 `scripts/`；Skill 路径改为 `$PLUGIN_ROOT/scripts/...`（无兼容包装，需 `polaris update`）；顺带将 `polaris-sync` 引用统一为 `harness-sync`
- **skills 安装流水线**: 源技能为 `family/skill` 两级（如 `coding/clarify`）+ `{{SKN_SPR}}`；nested 落 `skills/polaris/{family}/{skill}/`，flat 叶技能落 `polaris-<family>-<skill>/`；`{{SKN_SPR}}` 仅为 `:`/`-`；policies 注入叶技能 `policies/`；跳过 `backup/`、`requirements-engineering/`、`.workbuddy/`
- **agent 安装按平台改写**: init 安装 agents 时按 `Platform.agentToolMap` 改写 frontmatter `tools`，并用 `resolveReviewAgentModel` 写入 `model`；SessionStart 对全部已注册平台刷新 model
- **platform 解析**: 无效 `--platform` 回退 `.polaris/config.yaml`，不再把未知字符串当有效 id

- **intention-validate 分层**: 校验逻辑留在 core（返回 `missing` / `payload` / `message`，不写控制台）；`commands/hooks/intention-validate.ts` 薄包装负责 stdout JSON 与 stderr 阻断信息，与 task-init / draft-create 一致
- **SessionStart I/O 与平台边界**: stdin 解析、platform resolve、成功摘要均在 `commands/hooks`；core 只消费已归一的 `projectPath` / `sessionId` / `platformId`，经注入 `HookIo` 写过程日志
- **init 选择逻辑迁入 prompts**: `selectScope` / `selectLanguage` / `selectPlatforms` / `buildInstallPlans`（及 `PlatformPlan`）从 `init.ts` 迁入 `prompts.ts`；init 只保留安装编排与结果展示
- **hooks CLI 入口**: hooks 薄包装 `_polaris-cli.sh` 只调用 `polaris-flow`；用户侧 init/status 等仍用 `polaris`（package.json 双 bin）
- **getAssetsDir 归位**: 从 `assets/paths` 迁入 `config/polaris-paths`，安装与命令侧统一从此取包内 assets 路径
- **init 目录初始化**: 新增 `install/layout`（`initializeProjectLayout`）；按注释创建全局/项目 `.polaris` 文件、scope 区分 worktree、平台 skills/commands/agents/rules 与 polaris-flow 子目录；路径助手归并 `polaris-paths`；`installPolarisForPlatform` 第一步调用 layout；`copy-jobs` 并入 `file-system`
- **worktree 模块合并**: `worktree-create` / `worktree-merge-status` / `worktree-rebase-ff` 核心合并为 `src/core/hooks/worktree.ts`，导出 `create` / `merge` / `rebase`；CLI 与薄包装命令名不变
- **config 读写层复用**: 扩展 `polaris-config`（模板对齐 + kebab/snake 归一 + save/patch + 取值辅助）、新增 `task-state` / `polaris-paths`；hooks（session-start、task-init/finalize、constitution-validity、draft-create、workflow-cursor/lock）改为只调用 `src/core/config`，不再本地解析 RawConfig 或字符串改 state
- **workflow-state 合并**: 将 hooks `workflow-cursor`（`active_changes` / `pending_triages`）并入 `src/core/config/workflow-state.ts`；删除重复模块；`status` 改为展示 `.polaris/workflow.yaml` 游标字段
- **types 归并**: 删除 `src/core/types.ts`，`Language` / `InstallScope` 统一由 `polaris-config.ts` 导出
- **plugin 探测合并**: 将 hooks `plugin-presence`（global→project 详细探测与安装提示）并入 `integration/detect.ts`，与 `hasSkills` 共用 marker；session-start 改从 detect 导入
- **hooks 路径统一**: hooks 内 `.polaris` / `.worktrees` 路径一律经 `polaris-paths` 获取；`ship-cleanup` 清理目标为 `.polaris/tasks/<id>{,.snapshot}`
- **废除 .harness 路径**: `polaris-paths` / worktree / harness-sync / scorers 默认目录全部改为 `.polaris`（tasks、metrics、archive、overrides）
- **getPluginRoot**: 签名改为 `(projectPath, platform)`，落盘 `.<platform>/skills/polaris-flow`；新增相对路径 `getPluginRootRelPath`
- **task 模块合并**: `task-init` / `task-finalize` 核心合并为 `src/core/hooks/task.ts`，导出 `init` / `finalize`；CLI 命令名不变
- **主链路 hooks 迁 TypeScript**: 除 scorers 外，`workflow-entry`、`draft-create`、`task-init`/`task-finalize`、`tasks-lint`、`constitution-validity`、`worktree-*`、`harness-sync`、`ship-cleanup`、`intention-validate` 均迁入 `src/core/hooks/`，扁平 CLI `polaris <name>`；各 `.sh` 经 `_polaris-cli.sh` 薄包装转发；Skill 调用路径不变
- **intention-validate**: 原 `pre-design-validate` 重命名迁 TS；按 propose 必含节校验 `intention.md`（存在且非空）；`pre-design-validate.sh` 保留为别名
- **structure-create 别名化**: 废弃 `.harness/changes` 逻辑，薄包装转发 `draft-create`（`.polaris/tasks`）
- **session-start 迁 TypeScript**: 业务逻辑迁入 `src/core/hooks/`，经 `polaris session-start` 暴露；`session-start.sh` 改为薄包装（CRLF 自愈后转发 CLI）；宿主 `hooks.json` 命令不变；`plugin-check.sh` 语义移植到 `integration/detect.ts`（脚本文件保留为遗留）
- **plan 主审 agent 化**: 退役独立 `plan-review` skill；新建 `openspec-artifact-review-agent`，由 `polaris-flow-plan` 派发一次性主审并落盘 `plan-review-report.md`（主审不可跳过）
- **Outside Voice 统一**: `openspec-review-agent` 专责挑战主审结论；design/plan 主审后均按 outside-voice 协议询问用户再派发
- **plan 评审标准归位**: 将 `scope-challenge` / `four-section-review` / `engineering-mindset` / `test-review-methodology` / `main-review-summary` 恢复到 `skills/plan/`；`openspec-artifact-review-agent` 经 `StandardsRoot` 强制 `read_file` 后再评审
- **安装编排显式化**: `installPolarisForPlatform` 按 skills → commands → agents → rules → hooks 显式调用；`copyPolarisSkillsForPlatform` 不再顺带安装 commands/agents；init/update 统一走编排入口
- **core 目录重组**: 按安装域拆分 `src/core`——`install.ts` 为编排入口，`install/` 承载 skills/commands/hooks/rules/agents；`platform/`、`assets/`、`config/`、`deps/` 分域；`workflow.ts` 重命名为 `config/workflow-state.ts`
- **core 去重**: 合并 claude/gemini adapter；统一 `copyDirContents` / hooks JSON IO / `runCopyJobs`；`getNodeToolExecutable` 与 `compareVersions` 共用；删除死导出与孤儿注释
- **core 注释**: 补齐 `src/core` 模块文件头与关键导出 API 的中文说明
- **command-adapters 合并**: 将 `install/command-adapters/` 下 8 个文件（index/registry/types + 5 个 adapter）合并为单个 `adapters.ts`；提取 `rewriteColonTrigger` 与 `joinFrontmatter` 公共工具，消除 4 个 adapter 重复的 body 改写逻辑
- **hooks 合并**: 将 `install/hooks/` 下 4 个文件（index/command/json-io + formats/index）合并为单个 `install/hooks.ts`；JSON IO 工具上移到 `utils/json-io.ts` 供 hooks 与 Pi extension 共用，消除 `install/commands.ts` 跨层依赖 hooks 子目录
- **manifest-reader 合并**: 将 `install/manifest-reader.ts`（纯包装层）合并进 `assets/manifest.ts`，`Manifest` 类型与 `readManifest`/`getManifestSkills` 直接在 manifest 模块导出
- **working-dirs 合并**: 将 `install/working-dirs.ts`（3 行 ensureDir）合并进 `config/polaris-config.ts`，与 init 阶段其他项目结构准备同模块
- **死代码删除**: 删除 `4cb4d6d` 移动时遗留的 `src/core/manifest.ts` 与 `src/core/polaris-config.ts`（与 `assets/manifest.ts`、`config/polaris-config.ts` 完全重复，无人 import）
- **平台探测简化**: 删除 `getPlatformSkillsDirs`（`getPlatformSkillsDir` 的单元素数组包装），`detectPlatforms` 与 `hasSkills` 直接用单值调用
- **installSource 抽离**: 将 `installSource`（外部源 skills 拷贝执行器）从 `install/commands.ts` 抽到独立的 `install/source-installer.ts`，`deps/superpowers.ts` 改 import `../install/source-installer.js`，修复 deps 反向依赖 install/commands 的分层违反
- **Pi extension 拆分**: 将 Pi 平台 TS extension 生成（`createPiCommandExtension`/`renderPiCommandExtension`/`getTopLevelSkillNames`/`PI_COMMAND_EXTENSION_FILE`）从 `install/commands.ts` 拆到独立的 `install/pi-extension.ts`，`commands.ts` 仅保留分流调度，不再混入代码生成逻辑
- **init config 生成**: 从 `config.example.yaml` 生成带注释的 `.polaris/config.yaml`，覆盖语言/平台/作用域/路径等运行时字段；`--overwrite` 时整文件重写
- **YAML 模板分发**: `renderYamlTemplate` / `writeYamlFromTemplate` 用 `keepComments` 控制落盘是否保留注释。项目 `config.yaml`、全局 `polaris.yaml` 以及其余模板仍保留注释；`workflow.yaml`（init 物化、SessionStart、插件内 `workflow-template.yaml`）只写出数据。任务 `state.yaml` 仍不保留模板注释
- **init 覆盖策略**: `--overwrite` / `--skip-existing` 可组合——仅 overwrite 四者重装；仅 skip-existing 按组件跳过；两者都传时 OpenSpec/Superpowers/Codegraph 跳过、Polaris 重装
- **hooks 宿主配置安装**: Trae 写独立 `hooks.json`，Claude/Cursor 写 `settings*.json` 的 `hooks` 字段；已存在时按事件/matcher/command 合并，`--overwrite` 时覆盖 Polaris hooks（settings 其它键保留）
- **trae-cn hooks 落盘**: 不再把 hooks 写进项目 `.trae/settings.local.json`。Trae 中文版读的是用户目录 `~/.trae-cn/hooks.json`；已有文件只合并 hooks，保留用户自己的事件。脚本路径按项目 context `.trae/skills/polaris/hooks/`，而不是 `.trae-cn/skills/`
- **polaris-paths 职责拆分**: 平台/插件路径（`getPlugin*` / `getPlatform*` / 相关常量）迁入 `platforms.ts`；`getInstallSkillBase` / `resolveWorktreeRoot` 迁入 `install/layout`；合并重复的 `getPlatformContextDir`（调用方统一从 `platforms` 取）
- **assets/layout 相对路径**: 落盘映射改用平台 `contextDir`/`globalContextDir` 相对片段，不再依赖绝对路径的 `getPlatformContextDir`
- **发布包 assets 源路径**: `getAssetsDir` / `getShared*` / 各 template 源从 `polaris-paths` 迁入 `assets/manifest`；`polaris-paths` 只保留运行时 `.polaris` / worktree 路径；`assets/layout` 只负责落盘映射
- **Dashboard 数据源切换到现行模型**: 端点由 openspec 时代模型（扫 `openspec/changes/` + 按文件存在性反推 phase + 内置 `config/tasks.yaml` 定义 8 步）改为 `.polaris/workflow.yaml` 的 5 类游标 + 阶段表 + `openspec/changes/<id>/` 文件树。**5 类 kind（coding / requirement / testcase / prototype / debug）全部可见**，phase 与游标一致，未知阶段原样显示并标注而不报错
- **端点改名**: `/api/changes` → `/api/tasks`（带 `status` / `kind` 参数）、`/api/changes/:name` → `/api/tasks/:id`、`/api/check-openspec` → `/api/check-initialized`（判据改为 `.polaris/config.yaml` 存在）；均**不保留别名、不做兼容层**
- **`/api/check` 改接 `src/core/doctor.ts`**: 替换原先 5 条硬编码的 `existsSync`（`polaris.meta.yaml` / `polaris.record.yaml` / `openspec/polaris.yaml` 等已失实路径）
- **`/api/workflow*` 改由阶段表派生**: 移除对不存在的 `config/tasks.yaml` 的读取与缓存
- **配置面板换源**: `/api/configs` 列 `.polaris/*.yaml`；`getConfig` 补越界防护。前端一级导航「规格」→「配置」
- **`/api/stats` 重定义**: 按项目汇总（`by_kind` / `by_phase` / 复选框合计），旧的 `totalChanges` / `pendingTasks` 语义作废
- **前端适配收敛在映射层**: 新字段差异集中在 `dashboard/src/utils/changeMapper.js` 与 `utils/workflow.js`，组件渲染契约不变；删除硬编码的旧 9 步模板与「四件套」Tab 常量，改为阶段表驱动；任务卡片新增「开发模式」与「通道」标签
- **dashboard 契约定稿**: `docs/specs/2026-09-18-dashboard-api-contract.md` 状态由 M1 定形转为 M2 定稿，补字段定义、归档双来源、phase 权威字段与守卫测试清单
- **面板由只读开放为可写（M3）**: 写面收敛为三个端点，每个都落到既有原语并经 `.polaris/.locks/`。`src/dashboard/**` 里除写全局注册表 `~/.polaris/projects.json`（非任务模型）外**不出现任何写文件调用**，该不变量由契约 §5.1 登记并配机械检查命令
- **推进阶段只写游标**: 不碰 `state.yaml.phase`（那是只写不读的镜像，见 phase 真相归一设计 §1.1）。目标是旁路阶段 / 未登记 / 不严格晚于当前 / 任务已归档时一律拒绝并给出可读原因 —— 原语 `update-active` 不校验 phase 取值，这层是唯一拦网。**只做推进，不做回退**（回退需写 `regressions[]` 留痕，`--set` 无数组 append 能力）
- **`/api/reveal` 收紧为 fail-closed**: 旧实现 `if (allowedRoots.length > 0)` 才校验，传空数组即放行任意路径。改为被调用方自己守住边界（空白名单直接拒绝），并抽出纯函数 `isWithinAllowedRoots`（同时修掉用 `'/'` 拼前缀在 Windows 上把 `/a/bc` 误判为 `/a/b` 子路径的问题）；判定顺序改为**先授权后存在性**，不向探测者泄漏路径是否存在
- **项目注册表口径（D4 已决）**: 注册表语义定为「所有被加入 dashboard 做可视化、且使用 polaris-flow 的项目」。新增 `addProject` 的「已 `polaris init`」校验；`listProjects` 对失效项返回 `stale` + `reason` 且**不自动删**；**不并入** `~/.polaris/polaris.yaml`（否决设计文档原倾向）。不做数据迁移，只拦新增
- **前端适配**: 看板复选框可点（仅当文件路径 === `task.plan_file`，按路径精确比对）；步骤卡下方加「推进阶段 → <名称>」两段式内联确认；完成卡片的「Archive Plan」改为接成交付清理（预演 → 列出将删路径 → 确认删除）；项目选择器对失效项显示徽标与原因。所有写操作成功后**重取详情**而不是本地改状态
- **契约定稿 M3**: `docs/specs/2026-09-18-dashboard-api-contract.md` 新增 §五「写操作」（不变量、三个端点与原语映射、拒绝面、预演口径、与自动衔接的已知依赖）；§二 路由表补 4 条并重标只读性；§八 守卫测试清单补 6 个测试文件
- **设计文档订正**: §7 D4 由「倾向并入 `polaris.yaml`」改为「已决：继续用 `~/.polaris/projects.json`」并写明语义；§5.2 表后补 M3 落地口径（只做推进、不做通用操作通道、先修 `ship-cleanup` 缺陷）
- **phase 真相归一 A 案落地（枚举与转移各收成一处）**: `state-next` 的 `PHASE_TO_SKILL` / `DEBUG_PHASE_TO_SKILL` / `resolveNextSkillName` 删除，改调 `skillForPhase`；约定固定为「游标 = 接下来要执行的阶段 ⇒ 同名映射」，例外（入口阶段 / 旁路阶段 / 技能名与阶段码未对齐的族）登记在阶段表的 `skill` 字段上。**刻意不维护第二张转移图** —— 下一阶段由技能自己决定，集中式转移表注定与技能分支冲突
- **文档不再自持 phase 枚举**: `workflow-template.yaml` 的 5 处枚举注释（coding / requirement ×2 / prototype / debug）改指阶段表；`auto-transition.md` 订正「guard `--apply`」的不存在描述并新增「阶段名的合法值」一节。各 `*.example.yaml` 的镜像注释**保留**，但加守卫测试（不含表外值、主序列一个不漏）
- **`TaskPhase` 退化为 `string`**: 原定义尾部有 `| string` 使其形同虚设，且它是第二处枚举 —— 5 类 kind 阶段序列各不相同，一个联合表达不了。合法值的唯一真相是阶段表
- **`get-active-changes` 改为按最近工作时间排序（顺序成为契约）**: 原实现按 `workflow.yaml` 的追加序返回，而各族决策点都写作「A. 续写最新一个 = 列表最后一项」—— 追加序 ≠ 最近工作，会续到错误任务。现按 `.polaris/<segment>/<task_id>/` 下一层文件 mtime 的最大值升序（写 `state.yaml` 或产物文档都算；不扫 `docs/prd` 等共享目录），目录缺失视为最旧，时间戳全相等/全缺失时稳定回落 workflow.yaml 顺序（`git clone` 后 mtime 被统一重写的场景下仍可预期）。排序收在 `src/core/hooks/workflow-entry.ts` 的 `sortByUpdatedAt` / `taskUpdatedMs`
- **`docs/workflow-hooks-call-order.md` 第 4 节**: 补 `get-active-changes` 的顺序契约与「需要本阶段候选时同时传 `--phase`」说明；修正同段落两处过期枚举（列表数 4 → 5、`--kind` 缺 `debug`）
- **`polaris update` 的门控与覆盖语义**: 指纹未变的类别整体跳过（原实现按 `manifest.version` 判等，版本号不动就永久跳过）；命中需更新的类别以 `overwrite=true` 重写 —— 原实现非 `--force` 时传 `overwrite=false`，只会新增文件、从不改写既有文件，这是「update 更新不了技能」的直接原因之一
- **update 的 lang / scope 改为先读 `.polaris/config.yaml`**: 原实现语言默认 `en`，而 `assets/en/skills/` 为空目录（仅 `.gitkeep`），于是 `polaris update` 拷贝 0 个技能仍算成功；现按「显式选项 > config > 默认」解析，语言默认回落 `zh`
- **hooks 更新走合并而非整文件替换**: update 传 `overwriteHooks: false`，不再把 `hooks.json` 整文件替换成模板，以免丢掉用户在宿主配置里的自有条目
- **update 执行顺序为「先资产、后程序」**: 程序更新后当前进程跑的仍是旧代码，先做完资产更安全
- **update 输出改为分层**: 程序层 / 资产层（逐平台列出实际重写的类别与清理计数）/ 依赖层分别成行；`--json` 返回 `plan` / `program` / `assets` / `deps` / `lockPath`
- **init 非交互语言缺省改为 `zh`**: `selectLanguage` 新增 `fallback` 参数由 `runInit` 传入已有 config 的语言，重装不会改掉既有语言
- **命令命名空间前缀改为 `psfl`**: 命令前缀与技能插件名**解耦**——技能命名空间仍为 `polaris`，命令命名空间由 `polaris` 改为 `psfl`。Claude Code / Trae 侧命令名 `/polaris:*` → `/psfl:*`（`/polaris:flow` → `/psfl:flow`、`/polaris:coding:normal` → `/psfl:coding:normal`、`/polaris:prd:readiness` → `/psfl:prd:readiness`、`/polaris:testing:create-testcase` → `/psfl:testing:create-testcase`）；Cursor 侧扁平名 `/polaris-*` → `/psfl-*`。技能名（`polaris:coding:specify` 等）、`[polaris-flow]` 状态行、`.polaris/` 目录、`polaris-flow` CLI 一律不变。新增常量 `POLARIS_COMMAND_PREFIX`（`core/config/polaris-constants.ts`），安装/布局/清理三处改为引用它：`install/commands.ts` 的 flat 文件名前缀、`install/layout.ts` 的 nested 命名空间目录、`update/prune.ts` 的命令归属判定（技能侧仍用 `POLARIS_PLUGIN_NAME`；`isOwnedEntryName` 改为接收前缀参数）。入口命令 `flow` **保留原名**，即 `/psfl:flow`，刻意**不**升为命名空间根命令——裸 `/psfl` 无动词、语义不清，且会与 `command_prefix` 占位符约定冲突（`command_prefix` 无任何代码消费，`triggers` 与落盘路径均由安装器按 `commandLayout` 推导）
- **命令资产前缀同步**: `assets/zh/commands/**` 13 个文件的 `command_prefix` 与 `triggers`、正文命令引用改为 `psfl`；技能引用（`{{SKN_SPR}}`）保持不变。`assets/zh/skills/testing/{ship,draft}` 与 `assets/zh/policies/hard-stops.md`（H8 `所有 /psfl:* 命令`、H14 `psfl:flow` 零步）内引用命令处同步为 `psfl`
- **init 欢迎语更正为现行命令名**: `messages.yaml` 的 `getStartedPolaris` / `getStartedHotfix` / `getStartedTweak` 原为陈旧的 `/polaris`、`/polaris-hotfix`、`/polaris-tweak`（对应命令当时已不存在），更正为 `/psfl:flow`、`/psfl:maintance:hotfix`、`/psfl:coding:tweak`
- **命令名文案同步**: `README-zh.md`、`docs/command-usage-guide.md`、`assets/zh/adapters/command-registration.md` 的命令名与落盘路径示例改为 `psfl`（含 nested / flat 两套对照表与平台差异段落）

### Fixed

- **`intention-validate` 的补齐指引指向不存在的命令**: `src/core/hooks/intention-validate.ts` 的「intention.md 不完整」提示写 `/polaris-flow-specify`（上一代扁平命名，当前方案里无此命令），改为 `/polaris:coding:specify`，与同目录 `worktree.ts` / `tasks-lint.ts` 的技能指路写法对齐
- **config 文档目录键**: `layout.docs.testcases` 恢复为 `testcases`，与 `PROJECT_DOCS_SUBDIRS` 和测试用例交付目录 `docs/testcases/` 一致；此前模板写成 `testing`，生成的 config 没有 `testcases` 键
- **H14 开发类清单**: `hard-stops.md` 与 `flow.md` 对齐为 M01 / M04 / C01–C03 / M03。原型 P01–P02 不进零步，旧清单里的 P01–P03 会把非开发类也套上需求预检
- **testing 技能族落盘路径**: `SKILL_FAMILIES`（`assets/layout.ts` 与 `install/skills.ts` 各一份）原为 `['coding','prd','test']`，与资产目录 `assets/<lang>/skills/testing/` 不一致——`testing` 不在族名集合内，`parseSkillAssetPath` 会把它判为独立技能，落盘成 `polaris/testing/`（含 `case/`、`acceptance/` 子目录）而非两个叶技能，导致 `polaris-flow` 菜单的 T01/T02 两项路由不到任何技能。现统一为 `['coding','prd','testing']`；族名**不可改回 `test`**，与仓库根 `test/`（单元测试）及保留目录冲突
- **decision-point 策略引用路径**: `assets/zh/policies/decision-point.md` 原指向 `polaris-flow/policies/ask-question-react-policy.md`（文件名与路径均不存在），修正为 `./policies/ask-question-react.md`；该文件是所有阻塞点的发问路由出口，坏引用会导致发问协议断链
- **OpenSpec 按平台目录落盘**: `installOpenSpec` 接收 Platform 列表；CLI 仍用 `openspecToolId`，init 后按 `contextDir`/`skillsDir`/`commandsDir` 迁入（如 trae-cn → `.trae-cn/skills`），不再把 toolId 当作平台目录
- **Superpowers 技能嵌套路径**: `installSource` 对已含 `baseDir` 的平台目录再次 `path.join(baseDir, …)`；Node `path.join` 不丢弃绝对段，会写出 `<project>/Users/.../<project>/.trae-cn/skills`。改为直接使用 `getPlatformSkillsDir`
- **平台探测双重 join**: `detectPlatforms` 对 `getPlatformContextDir` 结果不再二次 `path.join(projectPath, …)`
- **hook 返回 PLATFORM_ID**: 通用分发器在事件处理后将解析到的平台 id 写入 `HostHookEventResult.PLATFORM_ID` 与 `env.PLATFORM_ID`（Cursor SessionStart stdout 可见）
- **hook 跨平台参数**: CLI 统一接受 `--platform`；安装时替换 `_polaris-cli.sh` 的 `@PLATFORM_ID@`；SessionStart 读宿主 stdin JSON（cwd/session_id）；宿主 hooks command 改写为 `.<platform>/skills/polaris-flow/hooks/...`，不再依赖 `CLAUDE_PLUGIN_ROOT`
- **core 循环依赖**: 消除 `polaris-paths` ↔ `polaris-project-config` ↔ `platforms` 三文件 SCC；`InstallScope` 下沉为 `polaris-paths` 叶类型，config 再导出保持调用方兼容
- **core→commands 死引用**: 删除 `install.ts` 对 `commands/init` 的未使用 `PluginInstallResult` import
- **codegraph 导入路径**: `integration/codegraph.ts` 改为引用 `../command-error` 与 `../types`，修复构建失败
- **hooks**: 从 `assets/shared/hooks` 扫描并拷贝脚本；settings 中命令指向 `skills/polaris-flow/hooks/`
- **rules**: 正确解析 `skills/hard-stops.md` 源路径
- **`polaris update` 的「假成功」**: 不带 `--lang zh` 时拷贝 0 个技能，却仍写 `.polaris/installed-version = manifest.version`，随后即使补上 `--lang zh` 也会因版本相等直接 return（除非 `--force`）—— 用户以为已更新，实际技能没动。根因是「语言默认 en」叠加「把版本号当内容指纹」，两条一并修掉
- **`polaris init --yes` 装不出技能**: `selectLanguage` 在非交互下返回 `en`，而 `assets/en/skills/` 尚无内容，`polaris init --yes` 会装出 0 个技能
- **hooks 陈旧残留**: `mergeHooksMaps` 原先只剔除 incoming 事件里的托管 command，模板中已删除的整个事件组会带着旧 command 永久留在宿主配置里；现改为合并前剔除**所有**事件中的托管 command

### Tests

- **存量失败清零**: 删掉已不存在的 `command-adapters` 测试；`openspec` 改为从 `integrations/openspec` 导入，并按 trae-cn 项目目录 `.trae` 改写迁入断言（目录不一致时的迁入仍单独覆盖）；`commands-install` 的菜单技能改为 `prd:userstory`，路由编号去掉已不存在的 P03，开发类清单改为 C01–C03
- **task-state workflow 折叠**: 覆盖默认扁平 `workflow`、旧字符串 `workflow: sdd` 展开为 `workflow.mode`，以及 `workflow.tweak` / `runtime.tweak` 折进父对象后删除嵌套段和 `workflow_state`
- **commands-install**: 覆盖 claude（nested）与 trae（flat）下命令落盘路径，以及菜单命令中 5 个技能引用 `{{SKN_SPR}}` 分别展开为 `polaris:<family>:<skill>` 与 `polaris-<family>-<skill>`；新增 testing 族叶技能落盘断言（`polaris/testing/case/SKILL.md` 且 `name: polaris:testing:case`）。此前测试断言族名为 `test`，与资产目录 `testing/` 不符，3 项全部失败（命令引用断言不匹配 + 落盘路径 ENOENT），族名统一后转为全通过
- **agents-install**: 覆盖 `mapAgentTools`（trae 恒等、claude/cursor 映射去重）、安装落盘 tools/model、overwrite 跳过
- **openspec relocate**: 覆盖 trae-cn 迁入 `.trae-cn`、trae 不迁入、trae+trae-cn 双保留
- **install/layout**: 覆盖 `resolveWorktreeRoot` / `getInstallSkillBase` / `initializePolarisCommonLayout` / `initializeProjectLayout`
- **hooks TS**: `workflow-entry`（锁/RMW/op）、`draft-create`/`task-init`/`task-finalize`、`tasks-lint`、`constitution-validity`、`harness-sync`/`ship-cleanup`、`intention-validate`（缺文件/缺节/空节/通过，断言 `message`/`payload`）；session-start / detect plugin 既有覆盖保留
- **config / task-state**: 覆盖 kebab↔snake 归一、旧 `lang` 兼容、`patchPolarisConfig` / `patchTaskState` 不丢字段、constitution 读 config.path
- **session-start / detect**: 覆盖 hook IO 通道、依赖探测（可注入 HOME/PATH）、缺 `.polaris` FAIL、gitignore/workflow/session 物化、agent model 注入、WARN/FAIL exit 语义
- **install-layout / skills-install**: 覆盖 nested/flat 落盘、hooks 命令路径、agents 与 config 字段；skills 步骤不再隐式安装 agents；断言 `openspec-artifact-review-agent` / `openspec-review-agent` 落盘
- **skills-install / agents-install 超时修复**: 给调用 `installPolarisForPlatform` 的 5 个用例加 `INSTALL_TIMEOUT=60s`——该调用拷贝 200+ 文件实测约 15s，默认 5s 必然超时，这些用例此前长期失败且与业务逻辑无关；顺带修正 `skills-install` 的遗留断言 `polaris:flow:clarify` → `polaris:coding:clarify`、`polaris-flow-clarify` → `polaris-coding-clarify`（资产从 `flow` 族重组为 `coding`/`prd` 族后未同步，此前被超时掩盖）；nested/flat 两处补上 testing 族叶技能落盘断言
- **generatePolarisConfig**: 覆盖从模板首次生成、已存在跳过、`--overwrite` 整文件重写，以及模板注释保留
- **yaml 模板分发**: `keepComments` 为真时保留注释、为假时去掉注释且字段修改仍生效；init 物化的 `workflow.yaml` 与插件内 `workflow-template.yaml` 不含注释行，`state.example.yaml` 分发仍保留注释
- **hooks-install**: Trae/Claude 六场景（不存在写入、合并保留用户配置、overwrite 替换 hooks）；trae-cn 写入用户目录 `hooks.json`，合并时保留已有事件，command 指向 `.trae/skills/polaris/hooks/`
- **hook-platform-params**: platform 解析优先级、stdin JSON、`_polaris-cli` 占位替换、hooks command 路径改写、SessionStart session_id
- **session-start.sh 集成**: 薄包装无 CLI 失败提示；stdin cwd/session_id 全链路落盘；CLI 路径优先于 stdin.cwd
- **update 范围解析**: 组名展开、成员命中并按安装顺序归位、大小写与空白归一、`--only` 与 `--skip` 互斥、未知项与空范围报错
- **资产指纹**: 同输入结果稳定、源内容变化只影响对应类别、新增叶技能改变 skills 指纹、`skillsLayout` / `commandLayout` / `agentToolMap` / 模型槽位 / `scope` 各自的影响面、声明但缺失的可选文件以存在位参与哈希、`requirements-engineering` 与 `README.md` 不参与 skills 指纹
- **托管文件清理**: nested 与 flat 两种布局下的陈旧文件与空目录删除、插件根不被自身删空、`openspec-*` / superpowers 技能 / 用户命令 / 同名目录不被误删、目标目录缺失时不抛错
- **`runUpdate` 端到端**: lang 与 scope 从 config 回读、`--only skills` 不落命令层文件、指纹未变时整体跳过（防「更新不了技能」回归）、`--force` 忽略指纹、`--prune` 前后对比、未检测到安装时置退出码 1 且不写 lock、`--only` 与 `--skip` 同用报错。指纹门控与 `--force` 用例通过**预置 lock 指纹**免掉真实安装（本机单次安装实测 28~34s）
- **两处存量测试 bug 修复（与本次改动无关）**: `file-system.test.ts` 从 `utils/file-system.js` 导入 `readJson`，而该函数实际在 `utils/json-io.js`；`agents-install.test.ts` 断言读 `.claude/agents/plan-reviewer.md`，而资产已改名 `openspec-artifact-review-agent.md`

- **`ship-cleanup` 的静默数据丢失**: `src/core/hooks/delivery-cleanup.ts` 把 `kind` 写死 `coding`，于是对 debug / requirement / testcase / prototype 任务「删游标条目」静默失败（`delete-active` 在 `coding_tasks` 里找不到 → 过滤后列表没变 → 其 `no_tid` 校验**假通过** → exit 0），而函数接着 `rm -rf` 任务档案目录 —— 结果是**退出码 0、档案已蒸发、游标条目还在**。另 testcase 的目录是 `.polaris/testcases/<id>/`，旧实现只删 `tasks` 路径（漏删）。修法三条：`kind` 由调用方给出（CLI 缺省 `coding` 仅为兼容，面板显式传）；新增 `planDeliveryCleanup` 预检（目标不在指定 kind 的列表里就报错，并指出它实际属于哪个 kind）；删条目后**全量回读** `workflow.yaml`，只要该 id 还留在任何 kind 的列表里就中止且**不删档案**（这条不依赖任何单一 kind 的校验正确，只依赖「游标还有引用 → 档案不能删」）。CLI 加 `--kind` / `--dry-run`
- **`ship-cleanup` 成功路径漏带 `plan`**: 执行后回报的 `will_delete` 为空，面板的「删了什么」成了空话
- **前端两个悬空引用（M2 遗留）**: `dashboard/src/views/TasksPage.vue` 的 `handleTaskAction` 仍调用 `executeStepOperation` / `actionToast`，而这两个函数已随 M2 的 `useTasks` 一并删除。`vite build` 不校验未定义全局名，所以逃过了构建；任一 `@action` 都会 `ReferenceError`。一并清掉随之失效的步骤操作 UI（`stage-card-actions` / `stepOperations` / `onStepAction` / `executingOperationCode` prop / `shouldShowStepOperations`）
- **`state.yaml.phase` 的权威性误判（M2 契约遗留）**: 契约原写「以 `state.yaml.phase` 为单一真相」，实际权威是 `workflow.yaml` 游标（`state.yaml.phase` 在 `src/` 内零读取方，且 coding 族从不调用 `enter/complete-phase`，其值长期停在建任务时写的 `specify`）

- **`state-next` 的 prototype / debug 两张转移表偏移一位（自动衔接跳阶段）**: 按「游标 = 待执行阶段」的约定应为同名映射，而旧表是 `blueprint→build`、`build→ship`、`review→ship` 与 `diagnose→patch`、`patch→closeout`。净效果是**逐段跳阶段且不报错**：prototype 游标为 `build` 时派发 `ship`（跳过 `prototype:build`）、debug 三段全跳（诊断→修复→关单），`closeout` 更返回 null（`NEXT: done`，跳过关单）。实测对照见 `docs/specs/2026-09-19-phase-truth-unification-design.md` §八；这四处偏移此前被 `state-next.test.ts` 当作期望断言固化，故修它同时改了断言（单独提交 `b7799f1` 便于回退）
- **`auto-transition.md` 声称的 `guard --apply` 在代码里不存在**: 该文原写「由 guard `--apply` 完成，同时更新 `workflow.yaml` 与 `.polaris/<change_id>/state.yaml` 的 phase」——全仓 grep 只命中这份文档自身，且 `<change_id>` 路径早已失实（实际是 `.polaris/tasks/<task_id>/`）。改述真实机制（技能内联 `workflow-entry update-active`），并澄清 `state.yaml.phase` 是只写不读的镜像、权威始终是 `workflow.yaml` 的游标
- **`docs/specs/2026-09-16-debug-workflow-design.md` 自称「已定稿（已实现）· 无待决」却描述六阶段**: 该文 §2 的 `triage` / `prescribe` / `prove` 在 2026-09-17 就已合并为三阶段，但文档头部没有任何作废标记，先读它的人必然被误导（M2 期间据此做过错误判断）。加显著作废标注，指向 `assets/zh/skills/debug/README.md` 与阶段表；正文保留（它是那些设计取舍的唯一记录）

- **命令前缀改名后的安装测试期望**: `commands-install.test.ts`（落盘路径、命令名断言与 `resolveCommandDest` flat 期望）、`update-prune.test.ts`（nested / flat 命令清理的植入路径与命名）、`install-project-layout.test.ts`（`.claude/commands/*` 目录）改为 `psfl`；技能名断言（`polaris:*` / `polaris-*`）保持不变

### Removed

- **polaris 命令桩**: 删除 `assets/zh/commands/polaris.md`（正文仅一行 `Use the polaris:polaris skill.`），入口职责由 `polaris-flow` 命令承接；旧命令未做功能选择，会把用户直接丢进单一技能
- **plan-review skill**: 整目录（含 policies/references/prompts/`cross-review-agent`）移除，职责下沉到 agents + 父 skill
- **平台支持收窄**: 仅保留 claude / cursor / trae 三个目标平台，删除其余平台（codex / opencode / windsurf / qwen / qoder / gemini / copilot / kiro / cline / pi / lingma 等）的元数据、命令适配器、hook installer、规则格式、Superpowers agent 映射、OpenSpec 迁移与探测逻辑；`hookFormat` 类型从 7 值收窄到 `'claude-code'`，`rulesFormat` 从 `'md' | 'mdc' | 'copilot'` 收窄到 `'md' | 'mdc'`
- **Pi extension**: 删除 `install/pi-extension.ts` 与 `installCommands` 内 Pi 分流，Pi 平台不再走 TS extension 生成
- **死代码**: 删除无外部 import 的 `hasCodexPluginSuperpowers` / `hasOpenCodePluginSuperpowers` / `hasPluginSuperpowers` 及其辅助函数（`hasSuperpowersInPluginCache` / `hasOpenCodePolarisCommands`）
- **旧 Dashboard 启动链**: 移除 `--api-port`、`POLARIS_WEB_PATH`、`resolvePolarisWebRoot`（定位同级仓库）与 `startDashboard` 的子进程 spawn 逻辑，命令描述改为「单进程工作台」
- **绕过锁的 Dashboard 写路由**: 删除 `POST /api/changes/:name/tasks/:id`（直改 `tasks.md`）、`PUT /api/configs/:path`（直写配置文件）、`POST /api/changes/:name/steps/:stepId/operations` 与 `POST /api/changes/:name/validate`（依赖外部 `openspec` CLI）、`POST /api/compose` 与 `GET /api/schemas`。面板在 M1/M2 为只读，写操作推迟到 M3 并落到 CLI 原语
- **失效测试**: 删除 `test/ts/dashboard-resolve.test.ts`（被测的 `resolvePolarisWebRoot` 已移除）
- **Dashboard 旧模型代码**: 删除 `src/dashboard/change-scanner.ts`（按文件存在性反推 phase 的整组逻辑：`getChangePhase` / `computeStepStatuses` / `isArtifactDone` 及 6 个 check 函数）、`src/dashboard/api/changes.ts`、`src/dashboard/markdown.ts`（全仓无引用）；`api/projects.ts` 的 `getAggregateStats`（建立在旧扫描器之上）
- **Dashboard 已移除端点**: `/api/changes` 与 `/api/changes/:name`、`/api/check-openspec`、`GET /api/workflow/:kind/steps/:stepId/operations`（操作白名单属 M3）
- **前端死代码**: 删除无引用组件 `MiniProgress.vue` / `PhaseBadge.vue` 与零引用导出（`workflowMeta` / `formatRelativeTime` / `statusTagClass` / `normalizeWorkflowPhases` / `normalizeStepOperations` / `normalizeArtifactPhases`）
- **`.polaris/installed-version`**: 与 `skills-lock.json` 重复的第二处安装状态，且其门控语义已被资产指纹取代；install 状态统一由 lock 承载
- **update 相关死 i18n 键**: 删除 `npmLaunchFailed` / `npmUpdateFailed` / `npmNetworkHint` / `npmPackageUpdated` / `updatingNpmPackage` / `rulesUpdated` / `rulesFailed` / `hooksUpdated` / `hooksFailed` / `summarySkills` / `summaryCodegraph` / `allSkipped` / `installingSP` / `spSkippedByUser` / `osSkippedNoCli` / `cancelled`（全仓 grep 仅命中 `messages.yaml` 自身，从未被调用）

## 0.1.0

- Initial project scaffold
- Project positioned as all-in-one platform: install, workflow schema, skills, dashboard
- CLI entry with `--version` and `--help`
- Directory structure aligned with comet (src/cli, commands, core, dashboard, assets, test)
- Build, lint, test, and CI pipeline
- **i18n**: 安装引导文案外置至 src/commands/i18n/messages.yaml，CLI 启动时加载缓存
- **CLI**: 实现 init / update / doctor / status 命令
- **Core**: 补全 file-system、manifest 加载、workflow/doctor 模块
- **Changed**: 项目配置目录统一为 `.polaris/`

### Added

- **init**: project scope 初始化时写入 `.polaris/config.yaml`，记录 lang、created_at、workflow、phase、auto_transition 及现有功能开关

### Changed

- **plugin-check**: 增加必填 `--plugin`（openspec / superpowers），每次调用只检测单个插件；`--platform` 必填，按「先全局、后项目」回落
- **init**: 对齐 easyflow 安装流程——Plan/Install 两阶段、按平台/组件冲突策略、进度符号与汇总输出，并写入 `.polaris/skills-lock.json`
- **命令适配器**: 新增 `src/core/command-adapters/` 注册表（default/claude/codex/windsurf/gemini/pi），init 经 adapter 安装 `assets/{zh,en}/commands/`
- **Superpowers**: 改为 GitHub shallow clone + `installSource` 复制（替代 `npx skills add`）
- **OpenSpec**: CLI 改为始终 `npm install -g`，不再在目标项目目录产生 `node_modules`；init 时自动清理旧版误装产物
- **检测**: `hasSkills` 在 project scope 下只检查项目目录，不再因 `~/.trae/skills` 等主目录已有 Superpowers 误报「已存在」
- **Superpowers 克隆**: 增加 git clone 进度提示与超时错误信息，避免 OpenSpec 完成后长时间无输出被误认为卡死
- **Superpowers 回退**: GitHub clone 失败时自动回退 `npx skills add obra/superpowers`（适配国内网络/git HTTP2 问题）
- **构建**: 新增 `devops/build.sh` 本地一键构建脚本；构建完成后提示 link / node 调用方式，避免 `command not found: polaris`

### Docs

- **build.sh**: 新增 [docs/build.sh.md](docs/build.sh.md) 本地构建脚本使用说明
- **i18n**: messages.yaml 改为键优先结构（en/zh 并列）；CLI 在 parse 前加载 YAML，TRANSLATION_KEYS 由加载结果动态导出，消除手写键列表
