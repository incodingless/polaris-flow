# 产物补齐 — intention 与 OpenSpec 体系的双向映射

> `intention.md` 的节结构是刻意按四件套的关系设计的，因此下游只做**格式转换**，不补内容：
>
> - **§2 归档路径**：intention → 四件套，供 `polaris{{SKN_SPR}}coding{{SKN_SPR}}ship` 归档前调用（Step 5.5）
>
> **硬规则**：intention 每一节必须自洽完整。下游禁止新增 intention 里没有的需求、模块或验收标准。

---

## 1. 映射总表

| `intention.md` 节 | 四件套去向（§2 归档） |
|---|---|
| 目标 | `proposal.md` — 目标 |
| Reframe 历程 | `proposal.md` — Why / Context（改写为问题背景叙事，不复制原文） |
| 核心矛盾 | `proposal.md` — Context 补充 |
| 任务范围（Scope） | `proposal.md` — Scope / 非目标 |
| 验收场景及标准 | `specs/<capability>/spec.md` — Requirements + Scenarios |
| 结论（架构 + 技术选型） | `design.md` — Architecture / 技术选型 |
| 宪法对齐 | `design.md` — `## 3. 原则与依据` |
| 前提 | `design.md` — `## 2. 前提` |
| 前提历史 | `design.md` — 并入 `## 2. 前提`（填「未执行（tweak 轻量工作流未执行 Premise Challenge）」） |
| 备选方案 | `design.md` — `## 5. 未选方案及拒绝理由` |
| 待决问题 | `proposal.md` — Open Questions |
| 下游约束 | 不进四件套；仅用于 capability 命名（§2.2） |

---

## 2. 归档路径：intention → OpenSpec 四件套

### 2.1 触发条件

由 `polaris{{SKN_SPR}}coding{{SKN_SPR}}ship` Step 5.5 调用，须**同时满足**：

- `state.yaml` 中 `workflow.mode == "tweak"`
- `proposal.md` / `design.md` / `specs/` 任一缺失（四件套尚未就绪）

未触发时（例如本次本就是 normal / 完整链路）跳过整节。

### 2.2 生成规则

以 `intention.md`「下游约束 → 主 capability 命名」作为 specs 子目录名；缺失时回退为 `change_id`。

| 目标文件 | 内容来源 | 必须包含的节 |
|---|---|---|
| `proposal.md` | 目标、Reframe 历程、核心矛盾、任务范围、待决问题 | Why / Context、目标、Scope、非目标、Open Questions |
| `design.md` | 结论、宪法对齐、前提 / 前提历史、备选方案 | `### 4.1 技术栈` / `### 4.2 整体方案思路` / `### 4.3 架构总览`、`## 2. 前提`、`## 3. 原则与依据`、`## 5. 未选方案及拒绝理由` |
| `specs/<capability>/spec.md` | 验收场景及标准 | Requirements（ADDED）+ Scenarios（GWT 格式） |
| `tasks.md` | **保持原样，不动** | — |

**Spec 场景格式**：验收标准逐条转写为 GWT：

```markdown
## ADDED Requirements

### Requirement: <验收标准标题>
<一句话描述>

#### Scenario: <场景名>
- **WHEN** <触发条件>
- **THEN** <期望结果>
```

### 2.3 来源标注

补齐生成的 `proposal.md` / `design.md` / `specs/*.md` **首行必须**插入标注，避免被误认为人工设计产物：

```markdown
<!-- 由 tweak 快速工作流归档前自动补齐，源：openspec/changes/<change_id>/intention.md -->
```

### 2.4 校验与失败处理

补齐后按 `polaris{{SKN_SPR}}coding{{SKN_SPR}}plan` Step 5.1 的机械终检标准自检：

- 四件套存在且非空；`specs/` 为目录且含至少一个非空文件
- `proposal.md` 含问题背景、目标、范围、非目标
- `design.md` 含架构决策、方案选型，且含 `## 2. 前提` / `## 3. 原则与依据` / `## 5. 未选方案及拒绝理由`

**失败处理**：不阻断交付。按 `polaris{{SKN_SPR}}coding{{SKN_SPR}}ship` 现有规则处置——`runtime.ship.openspec_archive_result=failed` + `runtime.ship.status=failed`，写入 `openspec_archive_error`，`openspec/changes/<change_id>/` 保持原位，照常进入 Step 7.1 清游标。用户可事后手动补齐并运行 `openspec archive <change_id>`。

**禁止**：因补齐失败而回滚已完成的代码提交与 worktree 合回。

---

## 3. 硬规则

- 补齐只是**格式转换**：禁止新增 intention 中不存在的目标、模块、验收场景或设计决策
- 禁止修改 `tasks.md`（它是执行的唯一真相）
- 禁止删除 `intention.md`（它是补齐的源，随 openspec 一并归档）
- 补齐产物必须可追溯：标注来源 + 保留 intention 原文
