# coding 技能本体内容审查（瘦身后复查）

- 日期：2026-12-31
- 范围：`assets/zh/skills/coding/` 全部 12 个 SKILL.md（verify 680 / plan 516 / specify 440 / tasks 329 / build 328 / ship 318 / design 284 / intake 221 / retro 175 / strict·normal·tweak 各 ~35 行）
- 背景：上一轮瘦身（bcac2c0 / a02efde / cd46c28 / 45604fb）已把细则下沉 policies/references。本轮只看**技能本体残留内容**，按三类问题审查：① 叙述啰嗦反复；② 非执行叙述；③ 非必要留存（重点 HARD-GATE 与上下文压缩）。
- 对照物：各技能私有 policies、共享 `assets/zh/policies/`（auto-transition / decision-point / response-posture 等）、契约测试 `test/ts/coding-build-dispatch-contract.test.ts` 与 `test/ts/coding-review-output-contract.test.ts`。

## 总结论

三类问题**均存在**，集中度排序：**verify ≫ plan > intake ≈ retro ≈ ship > specify ≈ tasks ≈ design > build > 入口薄技能**。

- ① 类主要是「同一规则 3–6 副本」与「瘦身时 policy 已承载、本体又留了一份逐字摘要」；
- ② 类主要是设计论证（IEEE 排序依据、方案 D3、生成裁决分离等）、历史注记（旧阶段名、不再有某特例）与脚本行为描述；
- ③ 类集中在：恢复段复述不变量、三个整段冗余小节（verify「Constitution 注入点 D」、ship「遵守的 Hard Stops」、intake「与其他层的边界」）、design Step 4.3 与共享 policy 冲突。
- **另发现 1 处瘦身引入的语义回归（tasks Step 3 TDD 分叉写反，P0）与 2 处陈旧矛盾（design 退出条件、description）**，见 §4。

---

## 1. 叙述啰嗦、反复、不凝练

### 1.1 verify —— 同一规则多副本（最重）

| 规则 | 副本位置（行号） | 建议单源 |
|---|---|---|
| verify_mode 唯一读取来源 = `runtime.verify.verify_mode` | HARD-GATE L16、Step 9 写回注释 L324、恢复表 L670 | HARD-GATE；删后两处复述 |
| risk_level 只升不降 | HARD-GATE L17、Step 9 L309、Step 13 引注 L400、恢复表 L675 | HARD-GATE + Step 9 写盘公式（执行必需）；删 L400 与恢复复述 |
| 独立评审不得自审冒充 / 降级必须标注 | HARD-GATE L21–22、Step 15 引注 L426、15.4 L476、15.5 ★行 L481、降级决策 L507、恢复表 L678 | HARD-GATE + 15.5 ★行格式（执行必需）；其余删 |
| Step 16 不得默认跳过 | HARD-GATE L25、Step 16 L538、Step 17 硬阻断 L616、退出条件 L662 | HARD-GATE + Step 16 处置表；Step 17 与退出条件二选一（见 1.6） |
| build 不提交 / 工作区脏是常态 | HARD-GATE L18、Step 2 开头 L125 | HARD-GATE；Step 2 只留「只登记、不阻断」与 SHA 记法 |
| tweak 档四件套豁免 | 标识约定 L35、Step 1 入口校验 L103、Step 5 L179 及表内各行 | Step 1 表留一句「tweak 整行豁免（见 Step 5）」；标识约定行缩短 |
| Step 17 硬阻断清单（L609–619） vs 退出条件（L653–663） | 约 80% 重叠 | Step 17 为执行校验单源；退出条件改 tasks/build 式「按 Step 核对，不复述规则」 |
| 尾部「Constitution 注入点 D」小节（L647–651） | 内容全部已在 Step 6.1 + scoring.md §1 | 整段删除 |
| Step 14 L414「各检查项口径唯一出处是对应 Step…清单只引用不重复展开」 | 与 exit-checklist.md 头部 L5 逐字相同 | 删本体句，policy 已有 |

### 1.2 verify —— 与私有 policy 逐字重复（瘦身残留摘要）

| 本体位置 | 重复的 policy 原文 | 处理 |
|---|---|---|
| Step 8.1 L269 覆盖率缺失处置句 | scoring.md §1 末行，逐字 | 删；把 `read_file scoring.md` 前移到 Step 8 开头即可 |
| Step 8.4 L301「本步只产出 score_level…」 | scoring.md §3 末行 | 删 |
| Step 9 L307「强度的唯一出口（输入=…）影响面：…一处定、后面全用」 | scoring.md §4 首段，逐字 | 删；L311「这一处定、后面全用」是同段内第二次重复，一并删 |
| Step 9 L309 启发式阈值摘要（>3 任务 / >1 capability / >8 文件）+ max 规则 + L328 override 引注 | scoring.md §4 表与末行 | 删摘要，留 `read_file §4` 指针 + 写盘脚本 + 输出行 |
| Step 7.2 L257「报告须写清：新增 N / 修改 M / 删除必须为 0…完全无感」 | test-judgment.md §1 L17，逐字 | 删（7.2 已指向 §1–§3） |
| Step 11 L373 / Step 12 L381 / Step 13 L389 的「性质」「触发」「环境由项目负责」「断言归属」句 | test-judgment.md §4 三轨条目，逐字或近逐字 | 每步压缩为：输出行 + 触发一行（或指 Step 10 表）+ `read_file §4` 指针 |
| 「本轨不做 a/b 段、不比对红名单，c 段仍生效」在 Step 11/12/13 各写一遍 | test-judgment.md §4 首段已对三轨统一声明 | 删三处复述 |
| Step 15「范围」段 L428 与 build 去重口径 | build Step 5 引注 L254、exit-checklist.md §1 L16 同口径 | 单源放 code-review.md §1，三处改指针（build 侧那句是对 verify 的指示，本就不该在 build，见 2.3） |

### 1.3 plan

- 「用户未回复前禁止写 `workflow.artifact_review_mode` / 禁止进 4.4」出现 **4 次**：HARD-GATE L18、4.3 L129、4.3 L131、4.4 前置 L149。保留 HARD-GATE（不变量）+ 4.4 前置（运行时守卫，执行必需）；4.3 内两句合并为一句。
- 4.3 L131 的 A/B → per_batch/after_all → policy §3.1/§3.2 映射，与 review-mode-selection.md §2 表、4.4 L160、HARD-GATE L14–15 重复 **3–4 份**。4.3 只留「回显推荐 + 按 §2 措辞暂停」，映射留 policy 与 4.4 各一份（gate 缩短为不变量「state 记的方式必须等于实际执行方式」）。
- 「类 B 锚定…根取 state.yaml work_dir（为空回退旧推导）…subagent 端不做任何拼接」长句在 5.1 L234、4.A L307、4.B L333、5.3 L389 出现 **4 次**；workDir 查表回退推导另在 5.1 L226、4.A L301、4.B L339、5.3 L388 重复。建议在「标识约定」定义一次 `$WORK_ROOT` + 锚定指针，各派发点缩为「materials（类 B 锚定，见标识约定）」。契约测试未锁定这些锚定句，可动。
- UpstreamSummary 节选授权例外声明两次：5.2 第 2 步括注 L270 与 4.B L323。留 4.B 一处，5.2 括注缩为「（UpstreamSummary 节选授权见 4.B）」。

### 1.4 tasks

- HARD-GATE 档位表自称「本表是档位差异的唯一源，正文各 Step 按此执行、不再复述」，但 Step 3 正文（L117–118，且写反，见 §4.1）、Step 7 引注 L177–178、Step 8 引注 L246、退出条件 L317–320、恢复表 L329 均复述档位差异。Step 7/8 引注可缩为一行路由「tweak → 跳 Step 9（见档位表）」，删「三道保证」「非缺失，审计勿补回」等论证（档位表已有）。
- 7.1 降级策略括注「与 design 可跳过主审不同」（L187）——跨技能比较，非执行，删。

### 1.5 specify / intake / retro / ship / design

- **specify**：tweak 跳过 3.0–3.3 的路由写了 3 遍（HARD-GATE L11、Step 3 表 L75、3.0 尾注 L89）——删 L89 尾注。「判档不重定工作位置」7.2 L368 与 9.1 L407 各一份——留 7.2。承接模型解释在 4.4 L144、Step 5 前言 L157、8.1 引注 L393 反复展开（intake L88、ship L275 又各一份）：4.4 留身份转化规则（执行必需），8.1 引注的 finish-child/归档细节属 ship，删；Step 5 前言删「无『拆分父任务跳过分支』分支」。
- **intake**：尾部「与其他层的边界」（L217–221）= HARD-GATE 前两条 = description 负面清单的第三份，整段删。retro 豁免在「定位」引注 L35–37 与 Step 1 `skill=null` 分支 L92–93 各展开一次——定位处缩为一行「retro 链外只读，不转交（处置见 Step 1）」。Step 1 承接任务注 L88 的 finish-child/归档细节属 ship，删。
- **retro**：「只由用户调用 / 不经 intake / 不被自动转交」在 HARD-GATE L17、「入口口径」引注 L38–45（三条豁免逐条论证）、恢复段 L175–176 共 **3 份**；「默认不落盘」在引注 L48、Step 6、恢复段 L172–173 共 **3 份**。引注压缩为三行事实（不需 task_id / 数据源主仓全局 / 前置 metrics≥1），论证删。
- **ship**：「遵守的 Hard Stops」小节（L24–26）与 HARD-GATE 已引用的 H8/H9/H11/H12 完全重复，整段删。Step 5 引注「完结三标志的落盘分工」（L195）与恢复段 L313–316 的断点判别重叠——留恢复段，引注压缩为一句字段归属表或直接删。
- **design**：5.2 第 4 条（L229）= HARD-GATE L21 + 5.2 第 2 条的第三份，删。workDir 推导括注 5.1 L187 与 5.2 L214 两份，第二处缩为「workDir 同 5.1」。

### 1.6 跨技能共性

- **退出条件段风格不统一**：tasks/build 已用「按 Step 核对，不复述规则」的指针式；verify/ship/plan/design 仍整段复述。统一为指针式（verify 收益最大，见 1.1）。
- **「回复姿态」引注**（specify/verify/build/design/intake 各一份）：指针 + 长场景枚举。场景清单可由 policy 与各 Step 推出，建议缩为一行指针 + 该技能特有的一句红线（如 verify 的「证据不足不得放行」）。
- **入口薄技能 Step 0**：tweak/normal/strict 不产出任何产物，intake 会重跑语言设置——wrapper 的 Step 0 属冗余执行，可删（低优先级，保留亦无害）。

---

## 2. 非执行叙述（应迁移 references 或删除）

> 判定口径：不改变 agent 行为、只解释「为什么这样设计 / 历史上怎样 / 脚本内部怎么跑」的句子。按既定原则「说理迁移 references」。

### 2.1 verify

| 位置 | 内容 | 处理 |
|---|---|---|
| L82「排序依据」整段 | IEEE 1012、方向优先、事实先于策略、先机器后人工、代价递增 + 边界 | 纯设计论证，迁 `references/verification-ordering.md`（或删）；正文留「按顺序执行」即可 |
| L73–80「顺序全景」表 | 与步骤标题 + 链路行重复的导航表 | 可选：移 references 或保留（导航辅助，非规则副本，低优先级） |
| L59 Metrics 约定末条 | 「单个 scorer 也通过 ls -t … 取最近一次结果」 | 描述脚本内部行为，非对 agent 的指令，删 |
| L426 Step 15 引注 | 「评审者拿不到 build 的自述推理…以此实现『生成与裁决分离』」 | 设计 rationale，删（禁令在 HARD-GATE） |
| L430 | 「评审结论无法归因即作废，等于白审」 | 论证从句，删 |
| L516 引注 | 「人工在 verify 里共三个角色：配置确认者/验证者/裁决者」 | 分类学说明，删或迁 hv-signoff.md |
| L528 / L538 / L539 | 「改 3 行一样可能把『逾期』理解错」「否则报告会看起来全绿…」「Step 15 没有业务上下文…」 | 规则保留，论证从句删 |
| L658 退出条件括注 | 「写错会随 worktree 移除丢失」 | 论证，删 |

### 2.2 plan / tasks / build

- plan 5.2 判定表括注「超阈值是工程降级，分段是唯一不崩路径」「负载最重」「负载轻」（L285–287）、L270「数行数不需要正文进上下文」、4.B L321「零记忆…而非依赖它看过上游」——保留执行部分（强制分段、不新增决策点、每段独立派发并注入 UpstreamSummary），论证删或迁 references。
- plan 4.4 L174「propose 是旧阶段名，早已改名 plan，不存在以旧名命名的命名空间」——历史注记（AGENTS.md：不保留向后兼容叙述）。缩为「字段命名空间 = `runtime.plan.*`」一句。
- build Step 2 引注 L109「刻意不做：apply 循环内的每任务 reviewer——与…冲突；需要更密审查时选 thorough」——设计决策说明，迁 build-mode.md。
- build 4.A.2 L176「方案 D3 命门，自律不可靠」——内部方案代号 + 论证，删（契约只锁「**本批出口强校验**」，未锁此短语）。
- build Step 3 L130「退化后若不改写…Step 6 校验与续跑重载都会读错」——解释性从句，可缩（改写块本身被契约锁定，保留）。

### 2.3 ship / specify / intake / retro / design

- ship Step 4 L143「先切分支再合回的理由：…switch 必败…自愈接续」——纯 rationale，迁 polaris-sync.md；正文「顺序不可调换」已是执行规则。
- ship 7.1 ① L275「（父已无剩余成员时的归档兜底仅作存量纯容器防御，承接模型下不可达）」——legacy 防御说明，删。
- specify Step 5 前言 L155「不再有 draft `--state-path` 特例」、L157「无『拆分父任务跳过分支』分支」、8.1 引注 L393「🔴 无独立『归档父』…」——历史/负空间叙述，删（正向规则已在 4.4/5.1）。
- intake L88「它不再有『不转交』的特殊情形」、L89「不得用『先做一半也行』为它开路——依赖未完成就开工，业务项会建在被推翻的接口上」、3.2 L164 git-flow 冻结语义长解释——历史注记与论证从句删；git-flow 留「照常建任务 + 告知一次 + 不阻断 + 探测命令」四件执行要素。
- retro「入口口径」三条豁免的逐条论证（L38–45）、L68「字段名历史兼容，不是阶段名」——见 1.5；历史括注可删。
- design 4.3 L162「这样压缩后可从文件恢复，不会丢失尚未写入的设计判断」——论证，删（随 4.3 整体重写，见 3.2）。

---

## 3. 非必要留存（重点：HARD-GATE 与上下文压缩）

### 3.1 HARD-GATE 评估

**总原则**：gate 只留「跨步骤不变量 + 负面边界」；步骤局部机制归步骤；同一不变量全文件只允许 gate 一份完整表述（步骤里留执行动作，不再留禁令复述）。

| 技能 | 评估 |
|---|---|
| verify（16 条） | 条目本身多数是合格不变量（禁自加码、禁冒充证据、禁 team 假通过等应留）；问题不在 gate 而在**正文/恢复段把 gate 又抄了 2–5 遍**（见 1.1）。处理方向：gate 为单源，删正文复述，而非删 gate |
| tasks | 档位表是单源化的**正面样板**；问题是正文不遵守「不再复述」（见 1.4），且 Step 3 复述时写反（§4.1） |
| plan | gate 第 3/4 条把 policy 的模式映射整段搬进 gate（per_batch→§3.1+§4 / after_all→§3.2 跳 §4 / generate_mode 映射），与 4.3/4.4 重复——gate 缩为不变量一句，映射留 4.4 与 policy |
| build / ship / design / specify | gate 基本精炼，保留；ship 的「遵守的 Hard Stops」小节是 gate 的冗余副本（删，见 1.5） |
| intake | 「❌ 用户未明确选择时不得自行推进」与 decision-point 协议重复且更模糊，可并入指针（低优先级） |
| 入口薄技能 ×3 | 4 条 gate 精炼合理，不动 |
| retro | gate 合理；冗余在正文引注与恢复段（见 1.5） |

### 3.2 上下文压缩相关（重点核实项）

**A. design Step 4.3「主动式上下文压缩」与共享 policy 冲突（应重写）**

- `assets/zh/policies/auto-transition.md` 压缩动作表明确：**「agent 没有压缩原语」**，五个平台（Claude Code / Cursor / Trae / Trae-CN / Qoder）的压缩全部是用户斜杠命令/按钮或宿主阈值自动触发，「agent 只能给出提示，不能自己执行压缩」。
- design 4.3 第一条「上下文窗口确有压力**且存在可调用的原生压缩机制时触发一次**」在全部已登记平台上不可达，且与上述唯一源直接冲突；第二条（用户手动触发时给非阻塞建议）才是真实路径，而它已是 auto-transition「层级 A 步骤级时机」的标准行为。
- 配置键写的是 `context-compression: beta`（连字符），规范键为 `context_compression`（loader 虽归一化，技能文本应用规范键；2026-09-22 设计文档已记录过此处键名/值域 bug 的修复史）。
- **建议**：Step 4.3 编号保留（步骤编号冻结），正文压缩为 2–3 行：「本步全部产物落盘后，若 `context_compression ≠ off`，按 `./policies/auto-transition.md` 层级 A 给一次非阻塞压缩提示（用词与模板唯一源）；不得阻塞、不得伪造压缩、不得中途提压缩。」删原生机制触发句与 rationale。
- 不对称性说明：coding 族仅 design 有主动压缩 Step，其余技能靠统一的步骤级/阶段级时机覆盖——4.3 重写后该不对称自然消解为「design 在产物最重的一步显式提醒一次」，无需额外解释。

**B. 各技能「上下文压缩恢复」段**

有效内容只有三件：**重载清单 + 断点→续跑点映射 + 续跑特有幂等规则**（勿重探/勿重问/勿重跑已落盘产物）。恢复时技能经 intake 转交重新完整加载，HARD-GATE 与 Steps 会整体回到上下文，**恢复段复述不变量属于非必要留存**；auto-transition「恢复清单规则」也明文「只写这四件」。

| 技能 | 现状 | 处理 |
|---|---|---|
| verify（L665–681，17 条） | 混入不变量复述：L670 verify_mode 来源、L675 只升不降、L678 degraded_inline 不当独立评审 | 删这三处复述；其余断点映射与幂等规则（勿重探命令、勿重跑已产生证据的轨、红名单复用等）是续跑特有信息，保留 |
| retro（L167–176） | 「原子流程，中断即重跑」是唯一有效信息；后三条复述默认不落盘/不伪造/不参与衔接 | 缩为 2–3 行 |
| tasks（L329） | 「strict / tweak 沿用档位派生值，不询问」复述档位表 | 可删后半句；其余保留 |
| specify / ship | 长但基本全是续跑特有判别（finalize 幂等、git worktree list 现状判别、worktree 已不在 ⇒ sync 必已完成等） | **保留**，这是恢复段的正确形态 |
| plan / build | 已精炼 | 保留，作为样板 |
| 共性 | 「恢复依据就是落盘产物——state 只存身份与指针」每技能一份 | 与 auto-transition L176 重复；可各留一句短指针或删（低优先级） |

### 3.3 其他整段非必要留存

| 位置 | 判定 | 处理 |
|---|---|---|
| verify 尾部「Constitution 注入点 D」（L647–651） | 全部信息已在 Step 6.1 + scoring.md §1 + 标识约定 | 整段删 |
| ship「遵守的 Hard Stops」（L24–26） | HARD-GATE 已逐条引用 H8/H9/H11/H12 | 整段删 |
| intake「与其他层的边界」（L217–221） | HARD-GATE 前两条 + description 的第三份 | 整段删 |
| verify Metrics 约定 L59 | scorer 脚本内部行为 | 删 |
| plan 4.4 旧阶段名注记 L174 | 历史兼容叙述 | 缩一句 |
| 入口薄技能 Step 0 | 无产物、intake 重跑 | 可删（低优先级） |

---

## 4. 顺带发现的语义问题（超出三类，但必须修）

### 4.1 🔴 P0：tasks Step 3 TDD 分叉写反（瘦身回归）

- 现状（a02efde「精简 tasks 技能本体」引入）：Step 3 正文写「**tweak** → 按 tdd-policy §1 走 decision-point 询问；**normal / strict** → 档位派生 prefer_tdd 不询问」。
- 与之矛盾的**五处**一致口径：HARD-GATE 档位表（normal=用户决策点，strict/tweak=不询问派生）、HARD-GATE 末条禁令、`tdd-policy.md` §1「仅 normal 档询问」+ §4 续跑、退出条件 L317、恢复表 L329、9.1 输出行「strict / tweak 档=prefer_tdd，档位派生」。
- 瘦身前版本（a02efde^）正确：tweak 不询问、normal 询问、strict 不询问。**属违反「语义零变化」的回归**。
- 修复：Step 3 两条 bullet 对调——`normal` → read_file tdd-policy.md §1 走 decision-point 询问；`strict / tweak` → 档位派生 `prefer_tdd` 直接落盘进 Step 4。建议与 1.4 的「正文不复述档位表」一并处理（正文只留路由指针 + 询问动作）。

### 4.2 design 退出条件与强制 OV 矛盾（陈旧残留）

- 退出条件 L270：「Outside Voice 已**询问**并完成（ran / **用户跳过** / 宿主无法运行已标注）」。
- HARD-GATE L21 与 5.2 均为「**强制执行**，不呈现跳过选项；宿主无独立 subagent → 阻断或用户显式降档」。退出条件是旧版（可跳过时代）残留。
- 修复：改为「OV = ran（强制；宿主无能力时已阻断或用户显式降档留痕）」。

### 4.3 design description 句子残缺

- 现文结尾：「用户直接提出深化设计、细化技术方案、产出详细设计文档的诉求**时。**」——缺主句，且未像其他技能那样给出「从入口技能进入」的路由指引；design 是 strict 档可选衔接阶段，description 未体现，影响触发与误触发（normal/tweak 用户直提「详细设计」会被错误吸入）。
- 修复：补全为「…的诉求时，从入口技能（strict）进入；本阶段仅 strict 档经 plan 出口决策后衔接」口径。

### 4.4 小问题（随手修）

- plan 3.1 标题层级 `#####` 与 3.2 `####` 不一致。
- exit-checklist.md 头部声明「规格漂移决策点在 SKILL.md」，实际 §3 就在 policy 内——分工声明陈旧（policy 侧）。
- design 4.3 配置键连字符（已并入 3.2-A）。

---

## 5. 修改约束与建议顺序

### 5.1 契约锁定（逐字保留，不得顺手改写）

- `coding-build-dispatch-contract.test.ts` 锁 build：version 0.12、Step 2 档位表关键句（「档位差异唯一源」「合并一轮」「答案到齐后再写」等）、4.A 派发层失败全节关键句、状态词表映射、4.A.1/4.A.2 出口强校验句、Step 6 完成数口径、Step 3 退化改写块。
- `coding-review-output-contract.test.ts` 锁 plan/design/tasks：versions 0.13/0.7/0.13、三处主审与 OV 的派发/回读关键句（「由 `<agent>` 直接写入完整报告」「禁止代写、补写、格式化或覆盖」等）、plan 4.2 输入组装、5.1 速览块、分段汇总例外、批内审查 policy 句。
- **verify / specify / ship / intake / retro 本体无契约句锁定**（skills-install / manifest / install-layout 只管安装结构）→ 瘦身自由度最大。
- 版本号 bump 须同步两个测试的 expectedVersions；步骤编号冻结；除 §4 语义修复外保持语义零变化。

### 5.2 建议执行顺序（按收益/风险比）

1. **P0 语义修复**：tasks Step 3 对调（§4.1）+ design 退出条件（§4.2）+ description（§4.3）——小改动、独立 commit。
2. **verify 去重**（1.1 + 1.2 + 2.1 + 3.3）：删 policy 逐字摘要、删三处整段冗余、退出条件改指针式、恢复段删不变量复述、排序依据迁 references。预计 680 → ~560 行，无契约风险。
3. **design 4.3 重写**（3.2-A）：与共享 policy 对齐，键名规范化。
4. **intake / retro / ship 整段冗余删除**（1.5 + 3.3）：三个小节 + 引注压缩。
5. **plan / specify / tasks 正文去重**（1.3–1.5）：注意契约锁定句，锚定句与映射句单源化。
6. **build 小幅清理**（2.2）：只动未锁定短语（「方案 D3」「刻意不做」引注迁移）。
7. 每步跑 `npx vitest run test/ts/coding-build-dispatch-contract.test.ts test/ts/coding-review-output-contract.test.ts` + 安装类测试；版本 bump 同步测试 pin。

### 5.3 预估收益

全量执行后 coding 族本体约 3395 → ~3050 行（−10%），其中 verify −17%、retro −15%、intake −12%；更重要的是**每条规则回到单一出处**，后续维护不再需要多副本同步（本轮发现的 tasks 回归正是多副本同步失败的实例）。