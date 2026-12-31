# 执行方式与审查模式 — 选项语义与推荐规则（build 私有）

> 本文随 `build` 安装（落在 `coding/build/policies/`），不注入其他技能。
> 消费方：`build/SKILL.md` Step 2（2.1 / 2.2 / 2.3）。
> **档位分叉（谁询问、谁派生）与询问轮次的唯一源在 SKILL.md Step 2**；state 写入命令也在 SKILL.md。本文只承载选项语义、推荐规则与确认措辞。

## 0. 判断口径（2.1 / 2.3 的阈值通用）

`未完成顶层任务数` = tasks.md 中**实施任务组**（除最后一组 Documentation Sync 外）里尚未勾选 `[ ]` 的**顶层任务 `N.M`** 条数。不计子步骤（`N.M.k`）、不计组标题（`## N.`）、**不计 Documentation Sync 组**（收尾文档同步，不参与派发 / 分批决策）。

## 1. `build_mode` 选项（2.1）

| 选项 | 值 | 含义 |
|------|-----|------|
| **A**（推荐多数情况） | `subagent_dispatch` | 主代理只编排；按 tasks.md 批次逐批派发实现子代理中跑 `/opsx:apply`（见 Step 4） |
| **B** | `inline` | 主代理在本会话执行 `/opsx:apply`（仍须注入点 C） |

**推荐规则**（附在选项旁，只能说明不能代选）：

- 未完成顶层任务数 ≥ 3 → 推荐 **A**
- 未完成顶层任务数 ≤ 2 且无跨模块依赖 → 推荐 **B**
- hotfix / 极小改动路径 → 推荐 **B**

## 2. `batch_dispatch` 选项（2.3，仅 `build_mode=subagent_dispatch` 时询问）

| 选项 | 值 | 含义 |
|------|-----|------|
| **否**（默认推荐） | `false` | 单批派发：一个 subagent 一次跑完整份 tasks.md（任务少时更省协调开销） |
| **是** | `true` | 分批派发：按 tasks.md 的 `## N.` 批次逐批派发 subagent，每批一个（任务多、防单个 subagent 上下文溢出时） |

**推荐规则**：未完成顶层任务数 ≥ 8 → 推荐**是**；< 8 → 推荐**否**。

`build_mode=inline` 时不询问、不写此字段（inline 不涉及分批）。

## 3. `review_mode` 选项与分级映射（2.2）

先展示三个选项（含义与适用）：

| 选项 | 含义 | 适用 |
|------|------|------|
| `off` | Step 5 不自动做代码审查 | 文档、配置、文案、低风险小改 |
| `standard` | apply 全部完成后做**一次**轻量最终审查（正确性 / 安全 / 边界） | 大多数普通改动 |
| `thorough` | apply 全部完成后做**一次**完整最终审查（含与 tasks/spec 一致性关注点） | 高风险、多模块、架构或安全相关 |

再按 `requirement.current_tier`（读 `state.yaml` `requirement` 节点分级三字段）**派生**推荐值：

| `requirement.current_tier` | 派生 `review_mode` |
|---|---|
| `critical` | `thorough` |
| `standard` | `standard` |
| `trivial` | `standard` |

`requirement.current_tier` 缺失（老任务 / 非 specify 入口）→ 按 `standard` 兜底并标注。

**单选确认措辞**（按 `./ask-question-react.md` 弹单选，推荐项置首）：

- 题干：`代码审查模式（review_mode）选哪个？`
- 选项 1（推荐）：label = `<派生值>`（推荐），说明 = `current_tier=<值> → review_mode=<派生值>`
- 选项 2 / 3：其余两个值，各附一句适用场景（沿用上表）
- 固定追加「其他」出口

**刻意不做**：apply 循环内的「每任务 reviewer」——与「implementer 唯一动作是 `/opsx:apply`」冲突；需要更密审查时选 `thorough`，或事后在 verify 再审。

## 4. 续跑规则

- `runtime.build.build_mode` / `batch_dispatch` 已存在 → **`normal` / `strict` 档**展示当前值、问是否沿用（沿用则跳过写入）；**`tweak` 档直接沿用**。
- `tweak` 档缺值 → 按档位派生补写（`inline` + `standard`），不询问。
- `runtime.build.review_mode` 缺值 → `normal` 档按 §3 重新派生并弹单选确认；`strict` 档直接补 `thorough`（档位固定值，不走派生）。
- `batch_dispatch` 缺值 → 按 §2 推荐补写（仅 `subagent_dispatch` 时）。