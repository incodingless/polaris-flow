# 自动衔接下一阶段协议

> 阶段守卫推进后的自动衔接规则。各 skill 共同遵守的全局约束。

## 适用范围

衔接（manual / auto 两套）**只属于 coding 族** —— 它是唯一有调度层 `intake` 与档位入口
（`tweak` / `normal` / `strict`）的族。prd / testing / prototype / debug 四族没有这两样，
出口**只告知下一阶段、不经调度层衔接**（见「层级 C 提示语模板」的「只告知」一套）。

## 术语区分

「阶段推进」由**各阶段技能在自己的出口完成** —— 技能内联调用
`task-state-entry enter-phase / complete-phase`（写任务自己的 `state.yaml`），持
`.polaris/.locks/task-state-<id>.lock`。这一步**始终发生**，与 `auto_transition` 无关。
本协议的「自动衔接」决定**衔接方式**：manual 停下并请用户新开会话，auto 则先压缩上下文
再执行下一个 skill（见下方两节）。

**进度判据：任务的 `state.yaml` 的 `workflow.phase` 是唯一存放处**（语义 =「接下来要执行的阶段」）。
`.polaris/workflow.yaml` 的条目**只有** `task_id` / `worktree_path` / `started_at` / `channel`
—— 它回答「有哪些在途任务」与「任务在哪」，**不记阶段**。位置由 `worktree_path` 决定：
空 = 主仓 `.polaris/tasks/<id>/state.yaml`；非空 = worktree 内同名路径。

## 执行方式

退出条件满足、阶段产物落盘且阶段推进后，运行：

```bash
polaris-flow state next <change-name>
```

它**只接收 `change-name`**（用于定位任务），三个判定值都由脚本自己读盘：

| 判定值 | 来源 |
|---|---|
| `phase` | 该任务 `state.yaml` 的 `workflow.phase` |
| `kind` | 该 `task_id` 落在哪个列表（`coding_tasks` / `requirement_tasks` / …），据此映射到族技能（coding / prd / testing / prototype / debug） |
| `auto_transition` | `.polaris/config.yaml` **与** `.polaris/tasks/<task_id>/state.yaml` 的 `workflow.auto_transition`；任一为 `off` / `false`、或都未声明 → manual |

输出确定性的下一步（`manual` / `auto` 两套的执行细则见下两节，**仅 coding 族**）：

- `NEXT: auto` → 输出「自动转交」提示；coding 族压缩后加载 `intake`，其余四族按「只告知」处理
- `NEXT: manual` → **不要**调用任何技能，输出「手动转交」提示
- `NEXT: done` → **没有可衔接的下一阶段**，不等于「流程已完成」。来源有三种：任务已不在在途列表
  （已收官或游标已清）；当前阶段是入口或旁路阶段（没有下一跳）；`state.yaml` 读不到或阶段未登记。
  前两种正常收工；出口遇到 `done` 先确认 `state.yaml` 可读，**读不到 = 故障**，回报用户，
  **不得当作完成**

约定只有一条：**`state.yaml` 的 `workflow.phase` = 接下来要执行的阶段 ⇒ 同名映射**（`workflow.phase` 是 `build` 就跑 `build` 技能）。例外（入口阶段、旁路阶段、技能名与阶段码未对齐的族）登记在阶段表的`skill` 字段上，不在本文件里另立清单。

### 拆分出口（`specify` 专属例外）

拆分父任务在 `specify` 出口**不走 `state next` 的常规衔接**：它的 `workflow.phase` 停在 `specify`
（不 complete-phase、不推进 plan），`state.yaml` 有 `task_splitting.pending_children` 且 `task_splitting.split_status=completed`。
出口动作固定为：

1. `specify` 调独立脚本建子任务 + 父任务归档后清理（清游标 + state 进 archive + 删目录）；
2. **直接加载 `intake`**（带父 task_id），由它在途列表里逐个转交子任务。

这与「阶段出口回 intake」一致（子任务仍需 intake 转交），只是父任务没有「下一阶段」，
故不套 `state next` 的 manual / auto 分支，也不输出层级 C 提示语。

### manual 模式

`auto_transition` 任一为 `off` / `false`，或都未声明（出厂默认）。

**输出提示语后停下**，不调用任何技能；提示语取下方「手动转交」模板。

### auto 模式

`auto_transition` 为 `auto`（config 或任务 state 的 `workflow.auto_transition`）。它配 `context_compression: off` 是非法组合
（不能压缩却要自动跑），`state next` 已降级为 manual，**不得**退化成「背着历史在同一会话继续跑」。

**agent 没有压缩原语**（依据见下「压缩动作表」），auto 因此是**半自动**，执行序五步：

1. 落盘本阶段全部产物；
2. 运行 `state next`，取得 `NEXT: auto` 与 `SKILL`（填提示语）；
3. 按**本平台本形态的压缩动作**输出「自动转交」提示，**停下等用户完成压缩**（动作取自注入值，
   见下「压缩动作表」，技能侧不写条件分支）；
4. 用户确认完成后，**加载 `intake`**（带上本任务的 `task_id`）—— 由它按 `phase` 定位并转交下一阶段技能；
5. 执行前重读恢复清单，校验落盘产物仍在（压缩后的防线）。

### 压缩动作表

**agent 没有压缩原语**：五个平台（Claude Code / Cursor / Trae / Trae-CN / Qoder）的压缩入口全部是
「用户输入斜杠命令 / 点击按钮」或宿主在阈值自动触发，agent 的工具映射里也没有斜杠命令工具 ——
所以 agent 只能给出提示，不能自己执行压缩。

| 平台 | IDE 形态的压缩动作 | CLI 形态的压缩动作 | 自动压缩 | 新开会话 |
|---|---|---|---|---|
| Claude Code | 输入 `/compact`（可带焦点，如 `/compact focus on X`）；`/rewind` 可分段摘要 | 同左（IDE 与 CLI 是同一套宿主） | 接近窗口上限时自动 | `/clear` 或开新会话 |
| Cursor | 输入 `/summarize` | 同左 | 达到窗口上限时自动摘要 | 新建对话 |
| Trae / Trae-CN | 手动点击 “压缩”按钮（上下文使用率面板上；仅 SOLO Agent 可用） | 输入 `/compact` | 超出窗口时自动触发 | `/new` 开新对话 |
| Qoder | 点击 Smart Context Control 的**「压缩当前会话」按钮**（用量 >40% 才可用；对话早期与生成中禁用） | 输入 `/compact` | — | 「新建会话」New Chat |

**提示语里写什么**：不查上表，直接用 SessionStart 注入的 `CONTEXT_COMPRESSION_ACTION`。
它由 `src/core/platform/platforms.ts` 的 `compressionAction` 按下面规则生成：

- 宿主形态只认 `.polaris/config.yaml` 的 `host-form`（`ide` / `cli`）；未声明 = 未知，不猜。
- 形态已知 → 取该形态的动作；未知 → 两种形态的描述用「；或 」合并（两侧相同时只留一条）；
  平台未登记 → 空串，提示语里只写「请压缩上下文」、不带动作。
- 上表是给人看的依据（2026-09-22 查证）；注入值与上表不一致时以 `platforms.ts` 为准，并回头修表。

改任一平台的动作描述，须同步上表与 `platforms.ts` 的 `compressionAction`。

**恢复信号**：Claude Code 的 SessionStart `source=compact` 表示压缩确实发生过，可用于第 4→5 步的
校验；其余平台无此信号时以用户确认为准。

## 压缩时机与恢复清单

> **本节的用词、层级 A 模板与恢复清单是唯一来源**。技能正文只填自己的「读什么 / 从哪继续」，不另立说法。

### 用词

- **压缩上下文** = 让宿主对会话历史做摘要（compact），**会话不重置**。这是唯一说法。
- **新开会话** = 用户关闭当前窗口并新开一个（历史归零、SessionStart 重跑）。「清空」不是另一种动作，就指它。
- **恢复清单** = 新会话（或压缩后）继续工作所需的**最小读取集**。

### 三个时机

| 层级 | 时机 | 前提 | 输出 |
|---|---|---|---|
| **A 步骤级** | 单个 Step 收尾 | 本步操作**已完成** **且** 产出**已落盘** | 可选的不阻塞提示（下模板） |
| **B 委派级** | 需要大段读取 / 调研 / 派发时 | 见 `subagent-dispatch/references/dispatch-execute.md` 的 D-0.1 / D-0.2 | `materials` 只给路径；回报只给状态 + 产物路径 + 短列表 |
| **C 阶段级** | `enter-phase` / `complete-phase` 成功后 | 退出条件已满足 | **必发**的不阻塞提示（下模板） |

### 层级 A 提示语模板

```text
本步已完成，产出已落盘：<路径>。
如当前会话上下文紧张，可压缩上下文；压缩后从 <文件> 的 <章节/字段> 恢复。
```

**禁止**：在步骤中途提压缩；用 shell 命令或摘要**伪造**压缩。

### 层级 C 提示语模板

**本模板是三种衔接方式的唯一来源**，分三套（差异在「下一步」与「操作」两行）。
`<SKILL>` 填 `state next` 输出的**技能全名**，`<mode>` 填 `workflow.mode`（`tweak` / `normal` / `strict`），
均**不得写死**。

#### 手动转交（`NEXT: manual`）

```markdown
**[<族> <技能>] <阶段名>完成，状态已落盘。**

- **衔接模式**：手动转交。
- **下一步**：<SKILL> 阶段。
- **操作**：手动新开会话，从入口技能 <mode> 进入 或者输入命令 /psfl{{CMD_SPR}}coding{{CMD_SPR}}resume，intake 会转交到 <SKILL> 阶段。
```

#### 自动转交（`NEXT: auto`）

```markdown
**[<族> <技能>] <阶段名>完成，状态已落盘。**

- **衔接模式**：自动转交。
- **下一步**：<SKILL> 阶段。
- **操作**：压缩上下文（<CONTEXT_COMPRESSION_ACTION>）完成后回复「继续」，随即自动转交 <SKILL> 阶段。
```

#### 只告知（prd / testing / prototype / debug 四族）

这四族没有 `intake`，衔接不经调度层：`manual` 由用户新开会话后自己加载 `<SKILL>`；
`auto` 由本技能在用户确认压缩后**直接加载 `<SKILL>`**（全协议唯一允许直接加载下一技能的地方）。

```markdown
**[<族> <技能>] <阶段名>完成，状态已落盘。**

- **下一步**：<SKILL> 阶段。
- **操作**：（`NEXT: manual`）请新开会话后加载 <SKILL>；/（`NEXT: auto`）请压缩上下文（<CONTEXT_COMPRESSION_ACTION>），完成后回复「继续」。
```

- **跨技能**（`<SKILL>` ≠ 本技能）→ 按上方三套之一输出；
- **同技能内跨步骤** → 不必新开会话，按层级 A 处理；
- **存在未过的人工门禁** → **不得**提压缩，先等确认。

### 恢复清单规则

任何写「恢复清单」的地方**只写这四件**：

1. **任务身份**：`task_id` 与产出目录
2. **进度依据**：读哪个落盘产物判断做到哪 —— `state.yaml` 的 `workflow.phase` 只回答「下一个阶段是谁」，
   不回答「本技能做到第几步」，后者一律看产物
3. **上一段产出**：本技能最近一次落盘的文件与字段
4. **起始步骤**：从本技能的哪个 Step 继续

> `state.yaml` 只记身份与指针、**不记步骤进度** —— 做到哪一步一律以落盘产物为准（产物即状态）。
