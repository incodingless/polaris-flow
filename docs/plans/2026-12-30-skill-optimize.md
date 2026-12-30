已通读 `assets/zh/skills/coding/` 下全部 12 个技能（intake / tweak / normal / strict / specify / plan / design / tasks / build / verify / ship / retro）的 SKILL.md 及关键 policies/templates，并与 `src/core` 的脚本实现、共享 policies、安装映射做了交叉核对。整体架构（调度层/执行层分离、唯一真相在代码表、落盘产物即状态）是清晰的，但存在**多处会直接卡死流程的规则冲突**和**大量重构后未同步的过期引用**。按严重程度分类如下。

---

## 一、P0：链路断裂与规则直接冲突（会导致流程卡死或行为错误）

**1. tweak 档在 verify 入口会被卡死（链路断裂）**

- `tasks/SKILL.md:112` 明确：tweak 档**不要求四件套**（"由 ship 的 artifact-backfill 事后补齐"）；`ship/SKILL.md:46` 也确认 tweak 到 ship 前没有 proposal/design/specs。
- 但 `verify/SKILL.md:110` 的入口校验**无条件要求**"proposal/design/tasks 非空 + specs/ 至少一非空文件"，没有任何 tweak 豁免。tweak 链路 `specify→tasks→build→verify→ship` 走到 verify 必然阻断。

**2. ship 的产物补齐建立在已不存在的 `change-brief.md` 上**

- 现行 tweak 链路产出的是 `intention.md`（specify 6.1 落盘、tasks 2.0 迁入 openspec），全链路**没有任何步骤生成 `change-brief.md`**。
- 但 `ship/SKILL.md` Step 5.5 与 `ship/policies/artifact-backfill.md` 整套映射（§1 映射总表、§3 生成规则、来源标注）都以 change-brief 为源。tweak 任务到 ship 时补齐必然失败 → 归档失败。该 policy 还自述"本文件在 ship/ 与 tweak/ 各有一份、以 tweak 侧为准"，而 tweak 目录现在只有 SKILL.md，副本和 `upgrade-check.md` 都已不存在——这是旧版 tweak 单体技能的遗留。

**3. 重构准入：SKILL 与 policy 结论相反**

- `intake/SKILL.md:127`：重构 → **拒绝**，"M12 未就绪期间按 block 阻断"。
- `intake/policies/requirement-admission.md:29/131`：M12 未就绪期间"**按 technical 由 coding 流程承接**，产物与验收要求不变"。同一判定两个相反出口，执行时无法裁决。

**4. tasks 的 TDD 策略：HARD-GATE 与正文自相矛盾**

- `tasks/SKILL.md:19` 档位分叉表：strict = **用户决策点**；`:34` 禁令与 `:522` 退出条件也写"normal/strict = 用户明确选择"。
- 但 Step 3（`:175`）：strict **不发起询问**，直接取 `prefer_tdd`（档位派生）。续跑段（`:201`）又要求 strict 询问是否沿用。三处口径互相打架。

**5. design 入口检查引用了不存在的评审报告名**

- `design/SKILL.md:71` 检查 `reviews/plan-review-report.md` 是否 BLOCK；而 plan 实际落盘的是 `reviews/openspec-review-report.md`（plan 标识约定 `:33`）。该闸门**永远不会命中**，plan 主审 BLOCK 的变更可以畅通进入 design。

**6. `skip_specs` 合法路径被下游三个入口闸门锁死**

- plan 4.2 允许纯内部技术需求 `skip_specs: true`（specs 不生成，机械终检同步豁免）。
- 但 design（`:70`）、tasks（`:112`）、verify（`:110`）的入口校验都硬性要求"specs/ 至少一个非空文件"，均未对 skip_specs 豁免。合法跳过 specs 的 technical 变更在下一阶段即被阻断。

**7. ship 退出条件引用了不存在的 Step 6.5**

- `ship/SKILL.md:332`："Step 6.5 已处理（technical 时生成发布物）"；交付摘要也有"发布物"行（`:284`）。但全文**没有 Step 6.5**，changelog/版本建议/发布说明的生成步骤整体缺失。按退出条件自检将永远不满足。

**8. retro 读错配置字段**

- `retro/SKILL.md:95` 读 `.polaris/config.yaml` 的 **`mode`**（solo/team）；而 verify（`:457`）明确警告"mode 的来源是 config 的 **`kind`**，不是 mode"，配置模板 `config.example.yaml:83` 也是 `kind: "solo"`。retro 会永远读到"未配置"或错值。

**9. plan 的 tasks 模板与 tasks-lint 硬校验不匹配**

- `plan/templates/tasks-template.md:61` 末组标题是 `## N. 文档同步`（纯中文）；`tasks-lint.ts:31/62` 用 `/Documentation Sync/i` 判定末组。按 plan 模板生成的粗骨架若照抄中文标题，plan 5.1 机械终检直接 FAIL。tasks 侧模板（`tasks/templates/tasks-template.md:96`）用的是英文 `Documentation Sync`——两份模板已经分叉。

---

## 二、P1：过期引用与编号漂移（重构后未同步，恢复/续跑时会找不到落点）

| 位置 | 写的引用 | 实际情况 |
| --- | --- | --- |
| `plan/SKILL.md:17,58` | specify 出口 "Step 7.3 ②" 定分支/worktree | specify 无 7.3，分支/工作位置在 **Step 5** |
| `tasks/SKILL.md:128,136` | "plan 的 Step 3.5 建目录迁入 intention" | plan 无 3.5，是 **4.5**（同文件 `:137` 又写对了 4.5） |
| `verify/SKILL.md:121,516`、共享 `risk-signals.md` §2 | specify "Step 6.4.1 初判" | specify 现为 **7.1** |
| `verify/SKILL.md:667` | normal/tweak 的 `policies/exit-check.md`（C1–C6） | 两个技能都只有 SKILL.md，**exit-check.md 全仓不存在** |
| `verify/SKILL.md:42` | `templates/config.example.yaml` | verify 无 templates 目录；实际在 `$PLUGIN_ROOT/templates/`（共享模板），按 SKILL 相对路径解析是坏引用 |
| `ship/SKILL.md:43` | "tweak 快速工作流为 `tweak → ship`" | tweak 序列是 `specify→tasks→build→verify→ship` |
| `build/SKILL.md:10,70` | "normal/strict = plan 已完成"，检查项却叫 "plan 已完成" 查 `runtime.tasks.status` | normal/strict 也有 tasks 阶段；口径应统一为 tasks 完成 |
| `build/SKILL.md:19,187` | "要改 TDD 标注回 plan"、"由 plan 写在 tasks.md" | 标注是 **tasks 阶段**写的 |
| `tasks/SKILL.md:436` | "主审已在 6.1 阻断" | 是 **7.1** |
| `tasks/SKILL.md:457` | "不得标记 **plan** 完成" | 应为 tasks 阶段（复制残留） |
| `tasks/SKILL.md:345` | "Step 5 的任务定稿确认" | tweak 定稿确认在 **9.0** |
| `intake/SKILL.md:124,128` | 准入"§五 判定步骤"、"§七 拒绝" | policy 实际 **§六 判定步骤、§八 拒绝**（§五是判定信号、§七是边界规则） |
| `intake/policies/entry-tiering.md:35` | "specify Step 4.1 拆分预检" | 拆分预检是 **4.2**（4.1 是命名） |
| `ship/policies/artifact-backfill.md` | "plan Step 2.2 必含节检查 / Step 4.1 机械终检"、tweak 侧副本、upgrade-check.md | 实际是 plan **3.2 / 5.1**；后两者已不存在 |
| `specify/SKILL.md:275` | "分支已存在回 4.1 改名，此刻改名零成本——正是本步紧跟 4.1 的原因" | 5.4 之前已执行 5.1 finalize（目录已 mv、游标已注册），改名**不再是零成本**，且中间隔了 4.2–5.3 |
| `specify` Step 8 | 多处（intake、恢复表）引用 "8.1" | Step 8 下**没有 8.1 子编号** |
| `verify/SKILL.md:801` | "Step 1 已判 review_mode=off" | review_mode 由 **build** 决定，verify Step 1 不判 |
| `config.example.yaml:170` | smoke = "Step 12" | verify 中功能/冒烟是 **Step 13** |

---

## 三、P2：一致性与设计问题

1. **入口技能自相矛盾**：tweak/normal/strict 的 HARD-GATE 都写"禁止内联『档位→阶段序列』表（唯一源=代码表）"，紧接着就在"本档序列（取自代码表，本技能不复制）"标题下**内联了完整序列**。要么删序列，要么把禁令改为"以代码表为准、此处仅为快照"。
2. **档位定位与判档轴冲突**：normal 的 description 定位"多模块协作的中等需求"，但 `entry-tiering.md` 规定幅度=面（多模块）→ `critical` → strict。按粗判规则，normal 自我声明的典型场景永远会被预警升档。strict 描述里"多模块但无需专项设计走 normal"同样落空。
3. **tweak 描述与准入冲突**：tweak description 明示适用"修小缺陷"，而 intake 准入对"缺陷修复"一律拒绝（路由 debug 族）。入口在招揽会被准入拒绝的输入。
4. **strict 档 Outside Voice 口径不一**：plan 5.3 strict **强制执行、不许跳过**；tasks 7.2 与 design 5.2 strict 都是"询问后可选"。同一档位三个评审节点两种主权口径（主审降级策略也类似，但 tasks 已显式声明"与 design 不同"属刻意，OV 未见此声明）。
5. **评审轮次上限来源不一**：plan 用可配置 `workflow.artifact_max_round`（默认 3）；design 5.3、tasks 7.1 硬编码"最多 3 轮"。
6. **ship 的 `harness_sync_result` 值域漂移**：set 模板枚举含 `none`，工作目录模式注释写 `""`，退出条件写 `n/a`，恢复表按"离开缺省 none"判断——四处三种口径，恢复判定可能失真。
7. **ship 4.2 直接 `git switch` 主目录，无占用护栏**：specify 5.2 对"主目录被其它在途任务占用"有严格护栏，ship 合回时切主目录却不检查是否有并行任务正占用主目录，可能把别的任务现场切走。
8. **verify 全文没有工作目录切换指令**：Metrics 约定写 `$WORK_DIR/.polaris/metrics/`，但 8.2 是相对路径 `mkdir -p .polaris/metrics`，Step 2 的 git 命令、Step 4/7 的测试命令也都未声明 `cd` 到 work_dir。worktree 模式下若会话 cwd 在主仓，metrics 会写错仓、测试会跑错代码（plan 5.2 有显式 `cd "$WORK_ROOT"`，verify 没有）。
9. **`$WORK_DIRS` 变量仅在 verify 15.4 定义**（SessionStart 注入的 JSON map），plan/design/tasks/build 大量使用却无定义或来源说明，依赖读者恰好先读过 verify。
10. **build Step 2 遗留矛盾**：档位表下保留"推荐只能说明不能代选、用户答复前不得预写 build_mode"的总述，与 strict/tweak"不询问直接写入"冲突（tasks Step 3 有同款遗留句）；且 strict 分支只写了 `review_mode` 的落盘，**漏写 `build_mode=subagent_dispatch`**。4.B 的"（任务数 ≤ 2）"把推荐条件写成了事实约束——probe 退化转 inline 时任务数不受此限。
11. **plan 双重 complete-phase**：Step 6 已 complete-phase，6.2 又"复跑并带 `--next-phase`"。与 specify"不传 --next-phase、由 phasesForMode 派生"的单源原则相悖，等于承认了两张转移表，还会二次覆盖 finished_at。
12. **specify"9 个节"计数不实**：intention-template 实际有 **12 个 `##` 节**（6.1 表格按组合并成 9 行）。"9 个节两档都要写满"易被执行为只写 9 节。

---

## 四、description 与触发设计问题

1. **执行层 description 招揽直接调用，入口却一律阻断**：specify/plan/design/tasks/build/verify/ship 的 description 都写"当用户要求 XX 时使用"，但各自 Step 1 规定"无 intake 交接 task_id → 阻断"。用户被 description 触发进来后得到的是阻断提示，触发率优化与准入设计互相抵消。建议执行层 description 改为"由 intake 转交后执行 XX 阶段；用户直接提出 XX 诉求时经入口技能进入"。
2. **入口三件套描述"intake 可据此跳过入口判档"**与 intake Step 2"已声明仍须复核"不符（实际是复核不跳过），措辞应对齐。
3. 好的方面值得保留：各 description 的"不要用于 + 去向"边界、retro 的"旁路只读、用户直调"声明、intake 的职责排除项都写得清楚，触发消歧意识是到位的。

---

## 五、小问题（顺手可修）

- `specify/SKILL.md:56`：悬空句"**不覆盖它、不判断升降档**"缺主语（前半句被删残留）。
- 两份 tasks-template 的节标题"## 与 **plan / plan** / lock / build 的契约"——重复词，疑为 specify/plan 之误。
- `retro` H8 要求输出 `[polaris-flow 开发]复盘 - 进入Step <N>`，实际各 Step 输出的是 `[polaris-flow 复盘] 0.确定复盘范围` 等，且编号比 Step 号小 1；retro 自称"只读无副作用"但 Step 6 可落盘报告（可接受，宜改措辞）。
- `plan` 4.2 的 sed 片段使用了未赋值的 `$INTENTION` 变量（上下文可推出，但与其他代码块的严谨度不一致）。
- `verify` 8.2 示例 JSON 的 `mode: "solo"` 与 config `kind` 字段的关系没有说明来源映射。