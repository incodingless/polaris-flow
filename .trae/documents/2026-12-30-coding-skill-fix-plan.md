# Coding 工作流技能问题核对结论与修复计划

> 输入：`docs/plans/2026-12-30-skill-optimize.md`（P0×9 / P1×20 / P2×12 / 触发×3 / 小问题×5）
> 核对方式：ship/tasks/intake/verify 四个 SKILL 全文直读 + 3 个并行核查代理（plan/design、specify/入口三件套、build/retro/全局引用）+ 定点 grep/glob/源码核对。
> 核对结论：**清单条目全部属实**（个别表述需精确化），另发现 6 处清单外问题（N1–N6）。本文档所有行号均为当前工作区文件实际行号。

---

## 一、核对结果总表

### P0（9/9 成立）

| # | 清单描述 | 判定 | 核对证据 |
|---|---|---|---|
| P0-1 | tweak 档在 verify 入口被卡死 | 成立 | verify:110 四件套检查无 tweak 豁免；tasks:112 明确 tweak 不要求四件套。**补充**：修复不止入口闸门——verify Step 5 意图验收（:248-252）引用 design.md/specs/proposal，tweak 档这些文件全不存在，须一并做档位适配 |
| P0-2 | ship 补齐建立在已不存在的 change-brief.md 上 | 成立 | 全仓无任何生成 change-brief.md 的步骤/脚本（16 处出现全在 ship 域消费侧 + src 注释 1 处）；tweak 链路实际产出 intention.md（specify:321 → tasks 2.0 迁入 openspec）；artifact-backfill.md 自述的 tweak 侧副本与 upgrade-check.md 全仓不存在 |
| P0-3 | 重构准入 SKILL 与 policy 结论相反 | 成立且更严重 | intake:127 block；policy 内部 6 处分裂（§二注:29=承接、§四:51=拒绝、§六步5:79=technical、§六成分清单:92=承接、§七.3:112=承接、§八:131=承接、§九:148=承接）→ **用户裁决：统一为继续阻断** |
| P0-4 | tasks TDD strict 三处口径打架 | 成立（实为 4:1） | :19 表/:34 禁令/:201 续跑/:522 退出 = 用户决策点；仅 Step 3 :175 = 不询问派生（措辞与 tweak 行雷同）→ **用户裁决：strict 档位派生**（改 4 处，:175 保留） |
| P0-5 | design 入口检查引用不存在的评审报告名 | 成立 | design:71 查 `plan-review-report.md`；plan 实际落盘 `openspec-review-report.md`（plan:33/:459）；全仓 `plan-review-report` 仅此一处悬空 |
| P0-6 | skip_specs 合法路径被三入口锁死 | 成立 | plan:115-123 允许 skip_specs 并写 `.openspec.yaml`（机械终检 agent :45-46 已支持 grep）；design:68-72 / tasks:112 / verify:110 均硬性要求 specs 非空，无豁免。**补充**：tasks Step 2.1 必读/5.1 覆盖表/主审 materials、verify Step 5/14 也需 skip_specs 适配，否则过了闸门下一步仍断 |
| P0-7 | ship 退出条件引用不存在的 Step 6.5 | 成立 | :332 退出条件 + :284 摘要「发布物」行；全文无 Step 6.5（重构时发布物生成步骤已整体移除） |
| P0-8 | retro 读错配置字段 | 成立 | retro:95/:33 读 `mode`；config.example.yaml:83 字段为 `kind`；verify:457 已写明警告 |
| P0-9 | plan tasks 模板与 tasks-lint 不匹配 | 成立 | plan/templates:61 中文「## N. 文档同步 (REQUIRED…)」；tasks-lint.ts:31/:62 正则 `/Documentation Sync/i`，中文标题必 FAIL（且 :31 miss 时 :33 的 git commit 检查范围退化为全文）；tasks/templates:96 为英文。另两份模板契约节标题均含重复词「## 与 plan / plan / lock / build 的契约」（plan:120 / tasks:154） |

### P1（20/20 成立，含精确化备注）

| 位置 | 实际应改为 | 备注 |
|---|---|---|
| plan:17/:58 specify "Step 7.3 ②" | specify Step 5（5.2/5.4 定分支、5.3/5.5 定工作位置） | N1：plan:60 已自相矛盾写对「specify 5.5」 |
| tasks:128/:136 "plan Step 3.5" | plan Step 4.5（:212） | plan 无 3.5 |
| verify:121/:516 specify "6.4.1 初判" | specify 7.1（:379） | specify 全文无 6.4.1；另 `assets/zh/policies/risk-signals.md:24` 同错 |
| verify:667 exit-check.md（C1–C6） | 文件全仓不存在（C9 实证） | 改写该注而非删除（保留「本表仅 verify 使用」边界） |
| verify:42 templates/config.example.yaml | assets/zh 无 templates/ 目录（实证）；该文件是 init 生成 `.polaris/config.yaml` 的源模板（manifest.ts:38） | 删路径引用，改描述性说明 |
| ship:43 "tweak → ship" | `specify → tasks → build → verify → ship`（无 plan/design） | tasks:70 同口径已正确 |
| build:10/:70 "plan 已完成" | tasks 已完成（查 `runtime.tasks.status`，全档统一） | N7：build:64「上次中断在 plan 中」同改 |
| build:19/:187 标注归 plan | 归 tasks 阶段 | |
| tasks:436 "主审已在 6.1 阻断" | 7.1（:353 阻断点在 7.1.1） | |
| tasks:457 "不得标记 plan 完成" | tasks 完成 | |
| tasks:345 "Step 5 的任务定稿确认" | Step 9.0（:461） | |
| intake:124 §五 判定步骤 | §六（含步 7 成分扫描）；:131 成分清单同为 §六 | §五实为判定信号 |
| intake:128 §七 拒绝 | §八（拒绝的形态与路由） | §七实为边界规则 |
| entry-tiering:35 "Step 4.1 拆分预检" | Step 4.2（:143；4.1=命名） | |
| artifact-backfill:54 plan "Step 2.2" | 3.2（必含节检查，:81/:87，9 项） | 该引用随 P0-2 重写（§2 整节删除）自然消失 |
| artifact-backfill:105 plan "Step 4.1 机械终检" | 5.1（:248） | §3.4 保留并修正 |
| specify:275 "回 4.1 改名零成本" | 理由失实：5.1 已 mv 目录+注册游标，改名需同步两者 | 改写理由与动作（见方案） |
| specify Step 8 引用 "8.1"（:162/:169/:495 + intake:88） | Step 8 下无 8.1 子标题（:428-448 实证） | 补 `#### 8.1 拆分子任务` 子标题（最小修复） |
| verify:801 "Step 1 已判 review_mode=off" | review_mode 由 build Step 2 派生+确认（build:139-161），写 `runtime.build.review_mode` | |
| config.example.yaml:170 smoke "Step 12" | Step 13（verify 功能/冒烟 :595） | |

### P2（12/12 成立，含精确化）

1. 入口三件套自相矛盾：三份 SKILL :13 禁令 vs :18-20 内联序列，全部实证 → 保留快照、改措辞（见方案）。
2. 档位定位冲突：entry-tiering:30-32 实证「面/体 → critical」；normal description「多模块协作…中等需求」、strict「多模块但无需专项设计的中等需求（走 normal）」均与粗判规则冲突 → 改 description 措辞。**精确化**：design 5.2 并非「明写 strict 询问后可选」，而是全文无档位区分（仅 strict 进入 design，事实等效）。
3. tweak description「修小缺陷」vs 准入 §四:52/§六步1:75 缺陷修复一律拒绝路由 debug → 改 tweak description。
4. OV 口径 → **用户裁决：强制执行**。plan 5.3（:412、:16）保留；改 design 5.2（:203/:208/:21 HARD-GATE）与 tasks 7.2（:21/:30/:414/:417/:451/:526）。
5. 轮次上限：plan 用 `workflow.artifact_max_round`（:294/:441），design:235、tasks:363/:449 硬编码 3。**N3 扩展**：state 模板与 `task-state.ts:106` 默认 5，plan 文案与 batch-generation 回退 3——双默认并存 → 统一为 5。
6. harness_sync_result 四处三口径：:189 枚举含 none / :194 写 "" / :329 写 n/a / :198 恢复按 none → 统一为 none。
7. ship 4.2 直接切主目录无占用护栏：specify 5.2（:223-227）护栏完整实证 → ship 4.2 第一步前补同款护栏。
8. verify 无工作目录切换：:54 约定 `$WORK_DIR/.polaris/metrics/` vs :386 相对 mkdir；Step 2 git、Step 3 探测 `--repo-root "$REPO_ROOT"`、Step 4/7 测试均未声明执行根 → 统一 `$WORK_DIR` 化。
9. `$WORK_DIRS` 定义在 session-start.ts:517/:555（注入），skills 内 15 处纯消费 → tasks/plan/design/build 标识约定各补一行定义（verify:742 已有说明）。
10. build Step 2 遗留矛盾：:92 总述 vs :88/:90 不询问直接写入；strict 行漏写 `build_mode=subagent_dispatch`（:90 只点名 review_mode）；4.B「任务数 ≤ 2」括注误导（真实强制条件是 PLATFORM_DEGRADATION，:198/:207）→ 三处修。
11. plan 双重 complete-phase：:451-452 Step 6 + :504/:511-512/:526-527 6.2 复跑；源码实证缺省 `--next-phase` 由 `nextPhaseForMode/phasesForMode` 派生（task-state-entry.ts:395-405）→ 重构为单次落盘。
12. specify:78「9 个节」vs 模板实际 12 个 `##` 节（ship 版 11，无「核心矛盾」）→ 改 12。

### 触发设计（四）

1. 执行层 7 技能 description 均招揽直调、Step 1 一律阻断 → 统一改写（句式见方案）。
2. 入口三件套 :33「intake 可据此跳过入口判档」vs intake:108 复核不跳过 → 改写。
3. 保留项（不要用于边界、retro 旁路声明、intake 职责排除）不动。

### 小问题（五，5/5 成立）

- specify:56 悬空句（行首多一空格）→ 补主语。
- 两份 tasks-template「与 plan / plan / lock / build 的契约」→ 依据节内实际消费方（plan/tasks/review-agent/build/verify）改为「与 plan / tasks / build / verify 的契约」。
- retro H8（:18）与实际输出（:91/:101/:120，`[polaris-flow 复盘] <N>.<动作>` 0 起步）不一致 → 改 H8 声明对齐实际；「无副作用」措辞改「默认不落盘，用户明确要求时写 .polaris/retro/」。
- plan 4.2 sed 用未赋值 `$INTENTION`（:118-119，全文无赋值）→ 补赋值行。
- verify:397 JSON `mode: "solo"` → 加来源注释（= config 的 kind）。

### 新发现（N1–N6，清单外）

| # | 内容 | 处置 |
|---|---|---|
| N1 | plan:60 与 :17/:58 自相矛盾（:60 已写对 specify 5.5） | 随 P1 第 1 行一并修 |
| N2 | requirement-admission.md §四 表头错行（:16-19 重复表头） | 顺带修复 |
| N3 | artifact_max_round 双默认值：state/代码默认 5，plan 文案/batch-generation 回退 3 | 统一为 5 |
| N4 | ship/templates/intention-template.md 引用 change-brief/upgrade-check，且疑似孤儿（仅 artifact-backfill §2 引用，§2 将删除） | 执行时确认 manifest 映射与全仓引用后删除 |
| N5 | `task-state-types.ts:171`、`state.example.yaml:427` 注释「change-brief → 四件套」 | 改为 intention |
| N6 | verify Step 3 探测用 `--repo-root "$REPO_ROOT"`，worktree 模式探错仓 | 随 P2-8 一并 `$WORK_DIR` 化 |
| — | 共享 policy `./policies/` 双层回落惯例（decision-point/outside-voice/risk-signals 等在 `assets/zh/policies/`，技能本地无副本）| 实证为既定惯例，**不是坏引用，不改** |

---

## 二、用户已裁决口径（约束全部修复）

1. **重构准入 = 继续阻断**：M12 refactor 技能就绪前，重构一律拒绝不建任务。细则：纯重构（全部成分为重构态）→ 拒绝；混合成分含重构项 → 拒绝整单并提示拆开（业务部分去掉重构项后重新进入）。
2. **strict TDD = 档位派生**：strict 不询问，直接 `prefer_tdd`（记录为档位派生）；normal 保持询问。
3. **strict Outside Voice = 强制执行**：不呈现跳过选项；宿主无独立 subagent → 阻断（提示换平台或用户显式降档），与 plan 5.3 同口径。

---

## 三、修复方案（按文件，执行时逐条落实）

### 3.1 源码与共享模板（N5）

- [src/core/runtime/tasks/task-state-types.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/runtime/tasks/task-state-types.ts#L171)：注释「P01 快速通道：change-brief → 四件套」→「P01 快速通道：intention → 四件套」。
- [assets/shared/templates/state.example.yaml](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/assets/shared/templates/state.example.yaml#L427)：同义注释同改。

### 3.2 intake/policies/requirement-admission.md（P0-3，统一阻断）

1. :16-19 §四 表头重复行修复。
2. :27-29 §二注：「未就绪期间按 technical…由 coding 流程承接，产物与验收要求不变」→「未就绪期间按 §四 拒绝（不建任务），提示走 M12 refactor；技能就绪后由 refactor 通道承接。性质上它仍是 technical——变的是通道，不是性质」。
3. §六步 5（:79）：命中重构态 →「拒绝（M12 未就绪，见 §四）；`requirement_type` 不落盘（不建任务）」。
4. §六步 7 成分清单模板（:92）：「含重构项时：M12 未就绪 → 按 coding 承接」→「含重构项时：M12 未就绪 → 拒绝整单，提示拆开（重构部分待 refactor 通道；业务部分去掉重构项后重新进入）」。
5. §四落盘规则（:61）：「全部为 technical 项（含重构态）→ technical」→「全部为 technical 项 → technical（重构态不落盘——按 §四 拒绝，不建任务）」。
6. §七.3 表（:112）：重构行通道「M12 重构（未就绪 → coding 承接）」→「M12 重构（未就绪 → 拒绝阻断）」。
7. §八（:131）：「未就绪期间按 coding 流程承接」→「未就绪期间拒绝，不建任务」。
8. §九（:148）：重构行「未就绪时同技术需求」→「未就绪时拒绝（不进入 coding 澄清/验收）」。

### 3.3 intake/SKILL.md（P1 + 8.1 保留）

- :124：「按其 §五 判定步骤 + 成分扫描」→「按其 §六 判定步骤（含步 7 成分扫描）」。
- :128：「按 policy §七 拒绝」→「按 policy §八 拒绝」。
- :131：「§五 成分清单」→「§六 步 7 成分清单」。
- :127 重构阻断保留不动。
- :88「8.1 对已建子任务幂等跳过」保留（specify 侧将补 8.1 子标题，引用转为有效）。

### 3.4 tasks/SKILL.md（P0-4 / P2-4 / P0-6 / P1×5 / P2-9）

1. :19 档位表 TDD 行 strict：「用户决策点」→「🔻 **不询问**，档位派生 `prefer_tdd`」。
2. :21 档位表 OV 行 strict：「询问后可选」→「🔻 **强制执行**（不呈现跳过选项）」。
3. :30 HARD-GATE OV 禁令：「跳过 Step 7.2 Outside Voice **询问**（…用户可选跳过…）」→「跳过 Step 7.2 Outside Voice（**强制执行**，不呈现跳过选项；宿主无独立 subagent → 阻断，提示换平台或用户显式降档）」。
4. :34 HARD-GATE TDD 禁令：「仅 `normal` / `strict` 档」→「仅 `normal` 档（`strict` / `tweak` 档由档位派生 `prefer_tdd`，不询问）」。
5. :72 链路注：「`strict` 档可选 Outside Voice」→「`strict` 档强制 Outside Voice」。
6. :112 入口校验四件套行：追加「`.openspec.yaml` 的 `skip_specs: true` 时 specs 检查豁免」。
7. :128/:136：「plan 的 Step 3.5」→「plan 的 Step 4.5」。
8. :152（2.1 必读）specs 行：追加「`skip_specs: true` 时 specs 不存在，跳过该依据」。
9. :178 遗留总述：「推荐只能说明，不能代选。选定前禁止进入 Step 4」→「`normal` 档：推荐只能说明，不能代选，选定前禁止进入 Step 4；`strict` / `tweak` 档位派生，不询问」。
10. :180「向用户说明…」段限定为 normal 档执行。
11. :244（5.1 覆盖表）spec 行：追加 skip_specs 跳过说明。
12. :363（7.1 轮次）：「重派「最多 3 轮」的唯一计数」→「重派轮次上限 = `workflow.artifact_max_round`（state 模板缺省 5）的唯一计数」。
13. :392 主审 materials specs 行：追加「（`skip_specs: true` 时省略）」。
14. :414（7.2 表）strict 行：「询问后可选 | 按下述 1–2 按复杂度建议 → decision-point」→「强制执行 | 不呈现跳过选项，直接执行 1–3 派发；宿主无独立 subagent → 阻断」。
15. :417-418：删除 decision-point 询问步骤，改为直接派发（保留模板填充与派发流程）。
16. :436：「主审已在 6.1 阻断」→「主审已在 7.1 阻断」。
17. :449：「已达 3 仍 BLOCKED」→「已达 `workflow.artifact_max_round`（缺省 5）仍 BLOCKED」。
18. :451 修订轮 OV 口径：「仅当上一轮 OV 已运行…才再询/重派」→「首轮已强制运行，主审重跑后直接重派 OV（增量核验）」。
19. :457：「不得标记 plan 完成」→「不得标记 tasks 完成」。
20. :345：「Step 5 的任务定稿确认」→「Step 9.0 的任务定稿确认」。
21. :522 退出条件：「`normal` / `strict` 档 = 用户明确选择」→「`normal` 档 = 用户明确选择；`strict` / `tweak` 档 = 档位派生（prefer_tdd）」。
22. :526 退出条件 OV：「已询问并完成（ran / 用户跳过…）」→「已强制执行（ran；宿主无能力时阻断或用户显式降档并留痕）」。
23. 标识约定加一行：`$WORK_DIRS` = SessionStart 注入 JSON map（task_id → work_dir 快照，定义见 `src/core/hooks/session-start.ts`）；查不到回退 state `work_dir`。

### 3.5 verify/SKILL.md（P0-1 / P0-6 / P1×5 / P2-8 / N6 / 五-5）

1. :35 标识约定四件套行：追加「tweak 档无四件套（仅 intention.md + tasks.md，由 ship 5.5 补齐）；`skip_specs: true` 时 specs 缺省合法」。
2. :42：「模板见 `templates/config.example.yaml`」→「字段含义见分发包 `config.example.yaml`（init 生成 `.polaris/config.yaml` 的同一模板）」。
3. :104-111 入口校验表加「适用档」列：build 已完成（全档）/ tasks 已勾完（全档）/ 四件套+深度设计（**仅 normal/strict**；tweak 整行豁免——四件套由 ship 补齐；skip_specs 时 specs 检查豁免；深度设计子条件仅 strict）/ 工作目录（全档）。
4. Step 1 末尾强化执行根声明：「本技能后续所有 git / 命令探测 / 测试 / metrics 命令一律以 `$WORK_DIR` 为执行根（worktree 模式 = worktree 内；固化 config 仍写主仓，见 Step 3）」。
5. :121/:516：「specify 6.4.1 初判」→「specify 7.1 初判」。
6. Step 5 检查清单（:246-252）档位/豁免适配：
   - 项 1：normal/strict 检 design.md；tweak 检 intention.md「结论（架构 + 技术选型）」（存在时）。
   - 项 2：仅 strict（维持现状）。
   - 项 3：有 specs 时照旧；tweak → intention.md「验收场景及标准」逐条；skip_specs → tasks.md 验证命令逐条核对。
   - 项 4：normal/strict 检 proposal 目标；tweak → intention.md「目标」。
   - 项 5：有 specs/detailed-design 时执行；tweak/skip_specs 单源（intention）时跳过。
7. Step 2（:133-135）：git 命令统一 `git -C "$WORK_DIR" …`。
8. Step 3（:167）：探测 `--repo-root "$REPO_ROOT"` → `--repo-root "$WORK_DIR"`（Step 10 同步）。
9. 8.2（:386）：`mkdir -p .polaris/metrics` → `mkdir -p "$WORK_DIR/.polaris/metrics"`。
10. :397 JSON `"mode": "solo"` 行加注释：`// = .polaris/config.yaml 的 kind（solo|team），非 state 的 workflow.mode`。
11. :667：「normal 与 tweak 的 policies/exit-check.md 各自维护…」→「normal / tweak 档无独立 exit-check 文件，其出口校验以各自 SKILL.md 退出条件为准；本表仅 verify 使用，改本表项数不牵动它们」。
12. :801：`skipped:off` 产生条件「Step 1 已判 review_mode=off」→「build Step 2 已派生确认（`runtime.build.review_mode=off`）」。

### 3.6 ship/SKILL.md（P0-2 / P0-7 / P1×2 / P2-6 / P2-7 / 四-1）

1. :33 标识约定 openspec 变更目录行：清理尾部空 ``，注记 tweak 档含 intention.md。
2. :43：「tweak 快速工作流为 `tweak → **ship**`」→「tweak：`specify → tasks → build → verify → **ship**`（无 plan / design）」。
3. :46：「tweak 只产出 `change-brief.md` + `tasks.md`」→「tweak 只产出 `intention.md` + `tasks.md`…归档前必须由本阶段按 `./policies/artifact-backfill.md` **以 intention.md 为源**补齐四件套（Step 5.5）」。
4. :109：提交信息来源「取自 `proposal.md` / `change-brief.md`」→「取自 `proposal.md`（tweak 取 `intention.md` 目标节）」。
5. Step 5.5（:200-225）：
   - 触发条件改为「`workflow.mode == "tweak"` 且 `proposal.md` / `design.md` / `specs/` 任一缺失」（删除 change-brief 存在分支）。
   - 执行：按 artifact-backfill §3 把 **intention.md** 转换为四件套。
   - 约束：「禁止删除 `change-brief.md`」→「禁止删除 `intention.md`（补齐的源，随 openspec 一并归档）」。
   - 输出：「（源：change-brief.md）」→「（源：intention.md）」。
6. Step 5（:194）：「`harness_sync_result = ""`：工作目录模式」→「`= none`：工作目录模式，本次没有 worktree，无需合回」（:189 枚举与 :198 恢复口径不动）。
7. :282 摘要产物补齐行：源改 intention.md。
8. :284 摘要「发布物」行：删除（P0-7）。
9. :329 退出条件②：「工作目录模式 `n/a`」→「工作目录模式写 `none`」。
10. :332 退出条件「Step 6.5 已处理…」行：删除。
11. Step 4.2 第一步（`cd "$ORIGIN_REPO"; git switch`）前插入主目录占用护栏（对齐 specify 5.2 :223-227 判定）：主仓当前分支为其它在途任务的 `branch` 字段且该任务未用 worktree ⇒ 阻断，告知占用任务，请用户处理（自行让出/等收尾），**不代切、不 stash**。
12. description（四-1 句式改写）。

### 3.7 ship/policies/artifact-backfill.md（P0-2，整文重写）

- 删除：§2 升档路径、同名副本说明（含 tweak 侧 upgrade-check 引用）、§2.2（plan Step 2.2 引用随之消失）。
- §1 映射总表：改为 **intention.md 节 → 四件套去向**（specify/templates 12 节）：Reframe 历程→proposal Why/Context；宪法对齐→design「## 3. 原则与依据」；前提/前提历史→design「## 2. 前提」（前提历史填「未执行 Premise Challenge」）；目标→proposal 目标；核心矛盾→proposal Context 补充；结论（架构+技术选型）→design Architecture/选型；备选方案→design「## 5. 未选方案及拒绝理由」；任务范围（Scope）→proposal Scope/非目标；验收场景及标准→`specs/<capability>/spec.md` Requirements+GWT Scenarios；待决问题→proposal Open Questions；下游约束→仅用于 capability 命名。
- §3.1 触发：`workflow.mode == "tweak"` 且四件套任一缺失；源 = `openspec/changes/<task_id>/intention.md`（tasks 2.0 已迁入）。
- §3.2 生成规则/§3.3 来源标注/§4 硬规则：源标注全部改 intention.md；「禁止删除 change-brief.md」→「禁止删除 intention.md」。
- §3.4 校验：plan「Step 4.1 机械终检」→「Step 5.1 机械终检」。

### 3.8 ship/templates/intention-template.md（N4）

- 执行时先 grep 全仓引用 + 查 manifest 安装映射；确认仅为 artifact-backfill §2.1 引用（该节已删）→ **删除该文件**并同步 manifest 映射（若有）；若发现其它引用则保留并改其内 change-brief 措辞（:3/:56）。

### 3.9 plan/SKILL.md（P1×2 / N1 / P2-5 / P2-11 / 五-4 / 四-1 / P2-9）

1. :17/:58：「`specify` 出口（Step 7.3 ②）」→「`specify` Step 5（5.2/5.4 定分支、5.3/5.5 定工作位置并落盘 `work_dir`）」。
2. :117-120 4.2 代码块首行补：`INTENTION="$WORK_ROOT/.polaris/tasks/$task_id/intention.md"`（4.2 先于 4.5 迁移，源在 .polaris 侧）。
3. :294：「默认为3轮」→「缺省取 state 模板 `workflow.artifact_max_round`（默认 5）」。
4. plan/policies/artifact-batch-generation.md:323-337：回退默认 `MAX_ROUNDS = 3` → 5。
5. P2-11 双重 complete-phase 重构：**Step 6 的 complete-phase 保留但不带 `--next-phase`**（缺省由 phasesForMode 派生）；6.2 的无条件复跑删除——仅当「strict 选 B 跳过 design」时单次补跑 `--next-phase tasks`（派生值与用户决策分歧时的唯一覆盖点）；执行时核对 6.2 的档位适用范围后落实（normal 无 6.2 fork 则派生即 tasks，无需任何复跑）。
6. :485「risk-signals.md §5」：执行时核对该 § 是否存在，错则顺带修正。
7. 标识约定加 `$WORK_DIRS` 定义行（同 3.4-23）。
8. description（四-1）。

### 3.10 两份 tasks-template（P0-9 / 五-2）

- [plan/templates/tasks-template.md](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/assets/zh/skills/coding/plan/templates/tasks-template.md#L61)：`## N. 文档同步 (REQUIRED — 必须为最后一组)` → `## N. Documentation Sync (REQUIRED — 必须为最后一组)`（与 tasks-lint 正则、tasks 侧模板对齐；src/lint 不改）。
- plan:120 与 tasks:154：「## 与 plan / plan / lock / build 的契约」→「## 与 plan / tasks / build / verify 的契约」（依据节内实际消费方行）。

### 3.11 design/SKILL.md（P0-5 / P0-6 / P2-4 / P2-5 / 四-1 / P2-9）

1. :21 HARD-GATE OV 禁令：改「强制执行，不呈现跳过选项；宿主无独立 subagent → 阻断，提示换平台或用户显式降档」。
2. :68-72 入口表：specs 硬性要求追加「`.openspec.yaml` 的 `skip_specs: true` 时豁免」；:71 报告名 `plan-review-report.md` → `openspec-review-report.md`。
3. 5.2（:203-209）：整段改强制执行——删除 decision-point A/B 询问，直接填充模板派发 `openspec-ov-review-agent`；无 subagent → 阻断。
4. :235：「重跑 5.1（最多 3 轮）」→「重跑 5.1（上限 `workflow.artifact_max_round`，缺省 5）」；「上一轮 OV 未运行（用户首轮跳过）→ 修订轮不补问」→「首轮已强制运行，修订轮直接重派 OV（增量核验）」。
5. 标识约定加 `$WORK_DIRS` 定义行。
6. description（四-1）。

### 3.12 specify/SKILL.md（P1×3 / P2-12 / 五×2 / 四-1）

1. :78：「**9 个节**两档都要写满」→「模板全部 **12 个 `##` 节**（以 `specify/templates/intention-template.md` 为准）两档都要写满」。
2. :275-276：「此刻改名零成本——正是本步紧跟 4.1 的原因」→「此时目录已改名、游标已注册（5.1），改任务名需同步重跑目录改名与游标更新，成本可控但非零；若同名分支是本任务上次重跑的残留，可直接复用或删除重建，无需改任务名」。
3. Step 8（:428-448）内补子标题 `#### 8.1 拆分子任务`（落点按正文 split-children 动作行；使 :162/:169/:495 与 intake:88 的引用生效）。
4. :53-58 悬空句：补主语——「`workflow.mode` 沿用 `intake` 交接值：本技能全程以它决定工序强度，**不覆盖它、不判断升降档**——升 / 降档只在本技能**出口**发生（见 Step 7.2）」；并修行首多余空格。
5. description（四-1）。

### 3.13 build/SKILL.md（P1×2 / N7 / P2-10 / 四-1 / P2-9）

1. :10：「`normal` / `strict` 档 = `plan` 已完成」→ 全档统一「tasks 已完成」。
2. :64：「上次中断在 plan 中」→「上次中断在 tasks 中」。
3. :70：检查项名「plan 已完成」→「tasks 已完成」（查 `runtime.tasks.status` 不变）。
4. :19：「要改标注回 plan」→「要改标注回 tasks」。
5. :92 总述：「推荐只能说明，不能代选。用户答复前不得预写 `build_mode`」→ 限定 normal 档：「`normal` 档：推荐只能说明，不能代选，用户答复前不得预写 `build_mode`；`tweak` / `strict` 档不询问、直接写入派生值」。
6. :90 strict 行：写入字段补全为「`runtime.build.build_mode=subagent_dispatch` + `runtime.build.review_mode=thorough`」。
7. :187：「由 plan 写在 tasks.md」→「由 tasks 写在 tasks.md」。
8. :317（4.B）：「（任务数 ≤ 2，不涉及分批…）」→「（用户选 B 或平台降级强制 inline；推荐场景任务数 ≤ 2，降级强制时任务数不限）」。
9. 标识约定加 `$WORK_DIRS` 定义行。
10. description（四-1）。

### 3.14 retro/SKILL.md（P0-8 / 五-3）

1. :95：读「`mode`（solo / team）」→「`kind`（solo / team）」。
2. :33 标识约定：「（`mode` 等）」→「（`kind` 等）」。
3. :18 H8：「`[polaris-flow 开发]复盘 - 进入Step <N>: <动作>`」→「`[polaris-flow 复盘] <N>.<动作>`（N 从 0 起步）」。
4. :48/:170：「只读聚合、无副作用」→「只读聚合、默认不落盘；仅在用户明确要求时写 `.polaris/retro/<UTC>-report.md`」。

### 3.15 共享资产与 policy

- [assets/zh/policies/risk-signals.md](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/assets/zh/policies/risk-signals.md#L24)：§2 消费切片「Step 6.4.1 / 7.2」→「Step 7.1 / 7.2」（「6.4.1 分级初判」→「7.1 分级初判」）。
- [assets/shared/templates/config.example.yaml](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/assets/shared/templates/config.example.yaml#L170)：smoke 注释「Step 12」→「Step 13」。
- [intake/policies/entry-tiering.md](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/assets/zh/skills/coding/intake/policies/entry-tiering.md#L35)：「specify Step 4.1 拆分预检」→「specify Step 4.2 拆分预检」。

### 3.16 入口三件套 tweak / normal / strict（P2-1 / P2-2 / P2-3 / 四-2）

1. 三份 :13 HARD-GATE 禁令改措辞：「禁止内联…（唯一源 = 代码表）」→「禁止把下方快照用于任何路由判定（唯一源 = 代码表 `phasesForMode`；快照仅作展示，可能与代码表不同步）」；:18-20 标题改「## 本档序列（快照展示；判定一律以代码表为准）」。
2. tweak description：删「修小缺陷」→「改文案、调参数、小步功能 / 技术微调」；「不要用于」追加「缺陷修复（由 debug 族承接）」。
3. normal description：「适用于多模块协作 / 需规格契约的中等需求」→「适用于需规格契约的常规需求（多模块 / 面级幅度会被入口判档预警升档到 strict）」。
4. strict description：「不要用于：…多模块但无需专项设计的中等需求（走 normal）」→「…无风险信号、无需专项设计的中等需求（走 normal）」。
5. 三份 :33：「`intake` 可据此跳过入口判档，或按信号表复核后向用户提议升级」→「`intake` 将按信号表**复核**（不跳过入口判档）：粗判更高时输出非阻塞预警，权威判档在 `specify` 出口」。

### 3.17 执行层 description 统一改写（四-1）

specify / plan / design / tasks / build / verify / ship 七份 frontmatter description：「当用户要求 XX 时使用」→「由 `intake` 转交后执行 XX；用户直接提出 XX 诉求时，从入口技能（`tweak` / `normal` / `strict`）进入」。「不要用于」边界保留不动。

### 3.18 CHANGELOG.md

- 新增本轮修复条目（P0×9 + P1×20 + P2×12 + 触发 2 项 + 小问题 5 项 + 新发现 N1–N6，按现有条目粒度归并）；「最后更新时间」用 `date "+%Y-%m-%d %H:%M"` 本机现取（禁凭记忆填写）。版本号按 CHANGELOG 现有惯例归入下一 patch 条目。

---

## 四、明确不改的项

- `src/core/runtime/tasks/tasks-lint.ts` 正则（唯一源=代码，修模板侧即可）。
- 共享 policy 的 `./policies/` 双层回落引用惯例（decision-point / outside-voice / risk-signals 等，实证有效）。
- retro 的 0 基序号状态行（改 H8 声明对齐实际输出）。
- plan 5.3 OV 强制口径与 :16 HARD-GATE（裁决 3 的存留侧）。
- intake Step 2 复核逻辑、tasks:112 tweak 豁免注记、specify/plan 现有正确引用（plan:60、tasks:137）。

## 五、执行顺序

1. src 注释 + state.example.yaml（3.1）
2. requirement-admission.md + intake/SKILL.md（3.2 / 3.3）
3. tasks/SKILL.md（3.4）
4. verify/SKILL.md（3.5）
5. ship/SKILL.md + artifact-backfill.md 重写 + intention-template 孤儿处置（3.6–3.8）
6. plan/SKILL.md + artifact-batch-generation.md + plan 模板（3.9 / 3.10）
7. design/SKILL.md（3.11）
8. specify/SKILL.md（3.12）
9. build/SKILL.md（3.13）
10. retro + risk-signals + config.example.yaml + entry-tiering（3.14 / 3.15）
11. 入口三件套 + 执行层 description（3.16 / 3.17）
12. 全局验证（见六）
13. CHANGELOG（3.18）

## 六、验证

1. **归零 grep**：`change-brief`（assets/zh + src，归档历史产物除外）、`plan-review-report`、`exit-check`、`upgrade-check`；specify 侧 `6.4.1`、plan/tasks 侧 `Step 7.3`/`Step 3.5`、tasks/build 侧「回 plan」口径。
2. **lint 回归**：`npx vitest run test/ts/tasks-lint.test.ts`（确认 src 未动后测试仍绿）；用 plan 模板生成骨架跑 `tasks-lint.mjs` 应 exit 0。
3. **构建与全量测试**：`pnpm build && pnpm test`（src 注释改动）。
4. **链路抽检**（人工核对 5 条）：tweak 链 verify 入口豁免 → ship 5.5 以 intention 补齐；skip_specs 三闸门豁免贯通；strict OV 强制（plan/design/tasks 三处同口径）；plan complete-phase 单次落盘；ship 4.2 占用护栏。
5. **CHANGELOG 时间戳**与 `date` 输出一致性核对。

## 七、假设与决策记录

- P0-2 以 intention.md 为补齐源（现行 tweak 产物，节结构覆盖四件套所需信息；change-brief 无生成方，判为旧版遗留）。
- P0-3 细则（纯重构拒绝 / 混合拆开）为「继续阻断」裁决的自然推论，policy 六处统一到该口径。
- P2-5 默认值统一到 5（state 模板与代码是唯一真相，plan 文案的 3 为过期值）。
- P2-11 以「派生为准、分歧点单次覆盖」落地，保留 strict 跳过 design 时 `--next-phase tasks` 的单次显式覆盖。
- verify:42 的模板引用删除而非改路径（assets/zh 无 templates/ 目录，`$PLUGIN_ROOT/templates/` 在运行时不存在）。
- ship/templates/intention-template.md 默认删除，以执行时的全仓引用与 manifest 核查为准。
