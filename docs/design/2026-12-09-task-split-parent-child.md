# 任务拆分改造：父子任务 + 拆分接力

> 日期：2026-12-09 · 状态：设计稿（待裁定） · 范围：coding 工作流（`assets/zh/skills/coding/` + 运行时 `src/`）

## 一、背景与目标

现状 `specify` 的拆分预检（`task-split-precheck.md` §5）要求「每个拆分项走一遍 specify 创建独立 change」，但现状执行层只有 `finalize` 这一种任务身份操作、没有「新建任务」的能力（建草稿在 `intake` 的 `task-entry --create`），且 draft 态在途禁止并行新建 —— 这条「批量拆分模式」不可执行。

目标：让「一个混合需求拆成 N 个子需求」真正落盘为 N 个独立任务，各自走完整 coding 流程，父子关系可追踪、可恢复，且**不碰既有边界**：

1. **路由**（进入 / 转交任务）仍只经 `intake`；`task-entry` 路由原语仍禁执行层调用；
2. 拆分裁决仍在 `specify`（位置不变）；
3. 阶段出口仍回 `intake`（走既有 auto-transition）；
4. 单 draft 锁不破（子任务出生即正式任务，不进 draft）；
5. **建子任务 = `specify` 调独立脚本**（与 `specify-finalize.mjs` 同构：用底层原语 `init(direct)` + `append-active`，不碰 `task-entry`）。

## 二、三个默认决策（🔴 待用户最终确认）

| # | 决策 | 默认值 | 否决后果 |
|---|---|---|---|
| D1 | `depends_on` 依赖字段 | **首期不做**，只做 `parent_task_id`（树而非 DAG） | 做则多一个字段 + 依赖校验 + DAG，成本翻倍 |
| D2 | 父任务收尾 | **归档由最后一个子任务 ship 触发**（父任务在子任务全部完成前保留在途，作「整组工作追踪锚点」；最后一个子任务 ship 时归档父） | 拆完即归档则父任务在子任务未完成时就消失，丢掉整组进度锚点，且归档职责错位到 specify |
| D3 | 建子任务 | **`specify` 调独立脚本建**（与 `specify-finalize.mjs` 同构，用底层原语、不碰 `task-entry` 路由原语；`intake` 只转交，不持有拆分逻辑） | 由 `intake` 建则让调度层持有拆分逻辑、职责错位 |
| D4 | 无父的表示 | **`parent_task_id = "none"` 哨兵值**（不是缺省空值） | 空值分不清「确实无父」与「程序漏写」 |

## 三、核心机制

```
混合需求（order-export：新功能 + 抽组件 + 结构调整）
        │  specify 3.1 拆分裁决，用户选「拆 3 个」
        ▼
父任务 order-export（纯容器：state 写 pending_children 三条，不承接任何子需求）
        │  specify 4.2 不建分支 → 5.4 finalize 父任务
        ▼
specify 5.5.0 拆分出口 → split-children 建 3 个正式子任务（direct 直建，各写 parent_task_id=order-export）
        │  父任务 split_status=completed、phase 停在 specify、pending_children 保留作追踪清单
        ▼
auto-transition 回 intake → 逐个转交子任务
        │  子任务各自走完整 coding 流程
        ▼
每个子任务 ship 时调 finish-child：从父 pending_children 移除自己
        │  最后一个子任务 ship → 父 pending_children 空 → 归档父任务（intention.md 归档 + ship-cleanup）
        ▼
父任务从游标消失
```

**关键性质**：

- **子任务出生即正式任务**：名字在拆分清单里已定，不需要 draft-* 这个「名字未定」的中间态，因此**单 draft 锁完全不受影响**。
- **父任务是纯容器**：不产出代码、不建 feature 分支、不走 3.2–3.4 深度澄清，只记录并追踪子任务；`intention.md` 记录拆分决策。
- **父任务在子任务全部完成前保留在途**：`split_status=completed` + phase 停在 specify，`intake` 识别后跳过转交；归档由最后一个子任务 ship 触发（D2）。
- **目录仍平铺**：不做嵌套目录（会崩 task_id 唯一性、撞 worktree snapshot、三处结构不一致，已裁定不做）。
- **拆出 1 个不建父任务**：拆分预检结果 ≤1 个任务时，当前任务直接就是那个任务，`parent_task_id="none"`，无父子机制。

## 四、数据模型（三个可选字段，全部增量，不套骨架）

`state.yaml` 顶层新增：

```yaml
# 无父 = 'none'（独立任务）；拆分子任务 = 父任务 id（哨兵值，见 D4）
parent_task_id: "none"

# 父任务：拆分完成标记（completed = 已拆完、等待子任务完成）
split_status: "completed"

# 父任务：子任务清单（建成后**不清空**，转为「未完成追踪清单」，每个子任务 ship 时移除自己）
pending_children:
  - task_id: "order-export-api"        # 子任务正式 id（拆分项 slug）
    requirement_type: "business"        # business | technical
    mode: "normal"                      # tweak | normal | strict（建议档）
    depends_on: []                      # 预留，首期不启用（D1）
    goal: "按角色过滤可导出字段"          # 供子任务 specify 澄清用
    non_goal: ""
    acceptance: "受限角色导出时受限字段被剔除"
  - task_id: "order-export-permission"
    ...
```

字段语义：

- 三者都**可选**，存量任务无这些字段，读端兜底，行为不变（沿用「state 不套骨架、字段靠增量长出」）。
- `parent_task_id` 是子任务的**反向引用**；**`"none"` = 无父**（独立任务），不是缺省空值 —— 空值分不清「确实无父」与「程序漏写」（D4）。父任务自身也是 `"none"`。
- `pending_children` 是父任务的**子任务追踪清单**：`split-children` 建成子任务后**不清空**，每个子任务 ship 时由 `finish-child` 移除自己，最后一个移除后归档父任务。它是「未完成子任务」的单一真相。

## 五、各阶段改动清单（对应任务 2 / 4 / 5 / 6 / 7）

### 任务 2：`task-state.ts` 加字段

- `TaskState` 接口加三个可选字段：`parent_task_id?: string`、`split_status?: string`、`pending_children?: PendingChild[]`（新 `PendingChild` 类型）。
- `assets/shared/templates/state.example.yaml` 加注释示例。
- 补 `test/ts/task-state.test.ts`：字段读写、缺省值、legacy 无字段读端。

### 任务 4：`task-split-precheck.md` 重写 §5/§6/§7

- 删掉「批量拆分模式」（§5.1–5.3 的循环建 change 不可执行）。
- 新 §5「拆分接力」：
  - 5.1 承接项裁决（A1 默认第 1 项 / A2 指定 / A3 取消），按 `decision-point.md`。
  - 5.2 当前项继续澄清（Reframe/Options/Premise 只针对承接项）。
  - 5.3 其余项写进父任务 `state.yaml` 的 `pending_children` + 对话输出可执行参数。
- §6「拆分决策记录」两种结论（保持单 change / 拆 N 个 + 待建项表）。
- §7 断点恢复重写（无批量循环，读「拆分决策」节恢复）。

### 任务 5：`specify` 落盘 + 出口分流

- `specify/SKILL.md` 3.1 末尾补：拆分为 N 个时，本任务转为**纯容器父任务**，全部 N 项写 `pending_children`（走 `task-state-entry.mjs`，不直写 yaml）；跳过 3.2–3.4、4.2 不建分支。
- 5.5.0 拆分出口：检测 `pending_children` 非空 → 调 `split-children` 建子任务 → 父任务标 `split_status=completed`（不归档、不 complete-phase）→ 自动衔接回 `intake`。
- `auto-transition.md` 加「拆分出口」分支（父任务无下一阶段，不走 `state next` 常规衔接）。

### 任务 6：`split-children` 建子任务 + `intake` 转交

- 新增命令 `split-children`（core `split-children.ts` + command + `scripts/split-children.mjs`）：读父 `pending_children`，逐个 `init(direct, taskId)` 建正式子任务 + `append-active` 注册 + 写 `parent_task_id` / `workflow.mode` / `requirement_type`，完成后标父 `split_status=completed`，**不清空** `pending_children`（转作追踪清单）。
- `intake/SKILL.md` Step 1：候选呈现对子任务标注父任务、对 `split_status=completed` 的父任务标注「已拆分，等待子任务」并**不转交** specify。

### 任务 7：`finish-child` 归档父任务

- 新增命令 `finish-child`（core + command + `scripts/finish-child.mjs`）：子任务 ship 时读 `parent_task_id`，`"none"` 跳过；否则从父 `pending_children` 移除自己，父已无剩余子任务则归档父（`intention.md` 归档到 `.polaris/archive/<父id>/` + `ship-cleanup` 清父任务）。**state.yaml 不归档**（与 ship 工作目录模式同口径）。
- `ship/SKILL.md` Step 7.1：在 `ship-cleanup` 清理自己**之前**先调 `finish-child`（子任务 state 此刻仍在，读得到 `parent_task_id`）。
- 验收：父任务从 active 消失、archive 有其 `intention.md`、子任务 `parent_task_id` 指向它。

## 六、不做的（明确边界）

1. **Dashboard 前端渲染**：本轮不做，父子可视化降级为 `intake` Step 1 文字标注（已确认）。
2. **嵌套目录**：已裁定不做（崩 task_id 唯一性、撞 worktree snapshot、三处结构不一致）。
3. **`depends_on` 依赖校验**：字段预留，校验与 DAG 留二期（D1）。
4. **`specify` 调 `task-entry` 路由原语**：不开放（specify 只通过独立脚本用底层原语建子任务，不碰路由原语）。
5. **`requirement` / `prototype` / `debug` 族**：本轮只改 coding 族，不泛化。

## 七、测试计划

- 单测：`task-state` 三字段读写；`task-entry` 批量建出口（含 draft 锁不破、parent 写对、清空 pending_children）。
- 契约测试：`intake` Step 3 的批量建分支、Step 1 候选父标注。
- 端到端（任务 8）：提混合需求 → specify 拆 3 → intake 批量建 → 子任务各自推进 → 父归档 → 检查 archive 与 parent 链。
- 回归：26/26 技能测试全绿。

## 八、风险与未决

- 🔴 **任务 6 是咽喉**：动 `init` 的 direct 模式与 `task-entry` 的 create 路径，需先完整复读 `draft-create.ts` 与 `init` 的 direct 分支，确认「coding 直建正式目录」不会跳过 state 模板/补丁。
- 🟠 父任务归档后，若某子任务想「回到父上下文」看完整拆分背景，只能读 archive 的父 state（`pending_children` 已清空、但拆分决策留在 `intention.md` 归档件里）。
- 🟡 `pending_children` 消费后清空，若批量建中途失败（建了 1 个、第 2 个崩），需要恢复路径：按「已建 vs 未建」差集续建，或让 intake 幂等重跑（直建 `existing` 检测已有兜底）。
