# 计划撰写规则 — 骨架模式、覆盖、粒度与自审（tasks 私有）

> 本文随 `tasks` 安装（落在 `coding/tasks/policies/`），不注入其他技能。
> 消费方：`tasks/SKILL.md` Step 4.1（§1）、Step 5（§2–§6）、Step 6.1（§7）。
> TDD 策略选项与标注规则的唯一源在 `./tdd-policy.md`；模板节构的唯一源在 `../templates/tasks-template.md`。本文不复制两者。

## 0. 有效 vs 无效（写计划前默念）

| 有效做法 | 无效做法 | 为什么 |
|----------|----------|--------|
| 每步含可复制命令 + 期望失败/成功信号 | 「实现认证」「补边界」 | Agent 会填空猜 |
| 任务边界 = 可独立验收的交付物 | 按层拆（先全写 model 再全写 API） | 中间态不可测、难回滚 |
| 先定 TDD 策略，再按策略给每条任务标 `<!-- TDD 任务 -->` / `<!-- 非 TDD 任务 -->` | 不定策略就一律 TDD / 一律非 TDD / 到 build 再选 | 计划形态与执行节奏脱节；配置伪 TDD 或逻辑跳 RED |
| 禁止 TBD / TODO /「类似 Task N」 | 占位符计划 | 执行会话零上下文会瞎编 |
| **派 `tasks-review-agent`** 独立主审 | 主代理写完自夸「看起来完整」 | 写计划的人看不见自己的洞 |
| 脚手架/文档折进消费它的任务 | 单独「搭脚手架」无验收 | 无独立可测交付 |
| **Interfaces** 写清 Consumes/Produces | 后任务引用未定义符号 | 跨任务类型漂移 |

## 1. 骨架模式（Step 4.1：相对 Superpowers `writing-plans` 的强制改写——违反即计划不合格）

| writing-plans 原要求 | 本阶段落地 |
|----------------------|------------|
| 每步贴完整实现代码 | **禁止**大段实现代码；子步骤只写「改哪些路径 / 测什么行为 / 跑什么命令」 |
| 每任务 `git commit` | **禁止**（commit 交给 ship） |
| 存 `docs/superpowers/plans/...` | **禁止**；只覆写 `openspec/.../tasks.md` |
| 自审后直接给执行选项 | 自审后必须先经 `tasks-review-agent`（及 OV），再提示进入 build |
| 假设执行者零上下文 | **保留**：路径、命令、期望输出、Interfaces 必须自洽 |
| TDD 五步节奏 | **保留**（当 `tdd_policy` 允许该任务为 TDD 时），映射为 `<!-- TDD 任务 -->` 的 1.x.1–1.x.5；用例清单作为内容块前置，不在子步骤编号内 |
| 配置/文档类 | 映射为 `<!-- 非 TDD 任务 -->` 三步，勿伪造成 RED/GREEN |

骨架模式须服从 Step 3 的 `tdd_policy`（标注规则见 `./tdd-policy.md` §2）。

## 2. 覆盖表（Step 5.1：先覆盖，再拆步）

写 checkbox 前必须完成覆盖表（可写在对话中，不必落盘）：

| 依据条目 | 来源节/路径 | 对应将写入的顶层任务 |
|----------|-------------|----------------------|
| 每条 spec requirement / 验收场景 | `specs/`（`skip_specs: true` 时无此依据，跳过本行） | Task … |
| detailed-design 实现方案中的模块/接口 | `detailed-design.md`（仅 `runtime.design.status=completed`；`skipped` 时跳过此行） | Task … |
| 测试策略与关键边界 | `detailed-design.md`（仅 `runtime.design.status=completed`；`skipped` 时由四件套 `design.md` 推导） | 落在相关 TDD 任务的用例清单 / RED 步或独立验证步 |
| proposal 非目标 | `proposal.md` | **不得**出现对应任务 |

任一 spec 需求或 detailed-design 必做模块（若有）无对应任务 → 先补行，再写 tasks.md。
`tweak` 档：覆盖依据 = `intention.md` 的「目标 / 任务范围 / 验收场景及标准」（唯一范围真理）。

## 3. 文件结构地图与执行批次（Step 5.2）

在覆盖表之后，锁定：

- 将创建 / 修改 / 测试的**精确路径**（优先采用 detailed-design 已点名的路径；`skipped` 时以四件套 `design.md` 为准）
- 模块边界与依赖方向（与 detailed-design（若有）+ 高层 design.md 一致）
- 哪些任务 TDD、哪些非 TDD——**必须服从 Step 3 的 `tdd_policy`**（标注规则见 `./tdd-policy.md` §2）；用户声明的例外优先于默认规则
- **执行批次**：按依赖拓扑分层（Consumes 为空 → 最早批）+ 文件关联聚类，把顶层任务归入 `## N.` 批次；单批顶层任务 **≤ 8**，超限按依赖序拆成两个连续批次；TDD 任务的用例清单 + 五步**整体归本批、不跨批**
- **混合单 change 的技术项**（`intention.md` §任务范围 →「拆分决策」的 `性质成分` 有 `technical` 项，而任务级 `requirement_type=business`）：技术项必须是**独立的顶层任务、独占最早批**，且每个依赖它的业务任务在 `Consumes` 里**显式引用**该项——「技术项先做」由 Consumes 拓扑保证，不靠批次注释或口头约定

## 4. 任务粒度（Step 5.3）

沿用 writing-plans 的 Task Right-Sizing：

- 一个顶层任务 = 带自身验证环、值得独立评审的最小交付
- 脚手架 / 配置 / 文档同步：**折进**需要它的交付任务；禁止无验收的「纯脚手架」顶层任务
- 子步骤：TDD = 用例清单 + 5 步 / 非 TDD = 3 步（见模板）；每步约 2–5 分钟量级的**一个动作**
- **不要**按 plan 粗骨架原样加细——粗骨架可拆可并，以 specs + detailed-design（若有）覆盖为准
- 单批顶层任务 **≤ 8**：超过就按依赖序拆成两个连续批次，别让一个 subagent 一次扛太多（见 §3 的「执行批次」）

## 5. 每条顶层任务必含字段与失败标志（Step 5.4）

```markdown
- [ ] N.M {{TASK_NAME}}  <!-- TDD 任务 | 非 TDD 任务 -->

  **Files:**
  - Create / Modify: `exact/path`
  - Test: `exact/test/path`   # 非 TDD 可省略 Test 行，但必须有验证命令

  **Interfaces:**
  - Consumes: [先前任务已产生的符号 / 路径 / 行为——写全签名或约定]
  - Produces: [后续任务依赖的符号 / 路径 / 行为]

  - [ ] N.M.1 ...
  - [ ] N.M.2 ...   # 含可复制命令与期望输出
```

**禁止出现的计划失败标志**（写入即不合格，自审必须清掉）：

- `TBD` / `TODO` / `implement later` / `类似 Task N` / `<placeholder>`
- 「补充适当错误处理」「写测试覆盖上述内容」（无具体路径与命令）
- 引用从未在任何任务 Produces 中出现的类型 / 函数名

## 6. 人工验证节点 HV（Step 5.5）

写任务时显式标出**人工验证节点（HV）**：哪些实物必须由人看过才能算过（机器验不了的部分）。规则：

| Feature 类型 | HV 要求 |
|---|---|
| 涉真实外部服务 或 有最终用户可见 UI | 每个用户可见的核心场景、每个关键外部调用**各 ≥ 1 个** |
| 纯内部重构（零 UI / 零真实外部服务） | 0 个（Goal 里显式写「无用户可见面，无人工验证节点」） |

每个 HV 写清：**验证动作（看什么 / 怎么触发）+ 预期结果 + 验证人**，落到 tasks.md 头部「人工验证节点」清单。**不写触发时机**——HV 在 verify Step 16 统一签收，build 不为它暂停。

**与 verify Step 16 的分工**：HV 是**规划时布点**（哪些实物必须人看），Step 16 是**验证时收口**（先机器、后人工：编译 / 测试 / 独立评审都过了，再请人逐项签收）。HV 列出的节点，verify 阶段据此逐项签收，不另起炉灶。

## 7. 自审清单（Step 6.1，writing-plans Self-Review；6 项全过才进 6.2）

1. **规划依据覆盖**：`proposal` Scope、每条 `specs` 需求/场景、`detailed-design` 实现模块与测试策略（若已深化）——能否指出对应任务？非目标是否被误写入？缺口列出并补任务。
2. **占位符扫描**：全文搜 §5 失败标志，清零。
3. **类型/接口一致**：后任务 Consumes 与前任务 Produces 同名同义。
4. **TDD 标注**：每条顶层任务有且仅有一种 HTML 注释类型；标注与 `runtime.tasks.tdd_policy` + 例外清单一致（`require_tdd` 下不得把行为变更标成非 TDD；`prefer_direct` 下不得无依据地把任务全打成 TDD）。
5. **用例清单覆盖**：每个 TDD 任务含 6 大类场景的用例清单（内容块，按 `../references/test-case-checklist.md`），枚举维度与被测对象类型匹配（纯函数至少 正常/边界/异常）；P0 覆盖全部核心路径与核心异常。
6. **批次划分自检**：`## N.` 编号连续、单批顶层任务 ≤ 8；批次按依赖拓扑分层（Consumes 为空 → 最早批）、无环；TDD 任务用例清单+五步不跨批；混合 change 技术项独占最早批且被业务任务 Consumes 显式引用（writer 侧先自查，主审按 S2.6/S2.7 复核）。