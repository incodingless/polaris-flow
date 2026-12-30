---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}build
description: "按已评审的实施计划 tasks.md 完成编码实现。由 intake 转交后执行本阶段；用户直接提出按计划写代码、实施某个 change、开始编码的诉求时，从入口技能（tweak / normal / strict）进入。不要用于：改需求（走 specify）、改计划（走 tasks）、验收与测试（走 verify）。"
version: 0.12
---

# Polaris 工作流 - 阶段：构建（build）

<HARD-GATE>
本 skill **仅**负责：在**规划阶段已完成**的前提下（全档统一口径：**`tasks` 已完成** —— `normal` / `strict` 档同样有 tasks 阶段），按 `openspec/changes/<task_id>/tasks.md` 调用 `/opsx:apply` 完成实现，并做出口校验与阶段推进。

- **禁止**在 Step 3（能力结论 / 可选 `subagent-probe`，且仅当 `build_mode=subagent_dispatch`）完成之前调用 `/opsx:apply`
- **禁止**跳过 Constitution 注入点 C（subagent 启动 prompt 必须含 C；inline 时由主代理按 task 输出 C）
- **禁止**主代理在 `/opsx:apply` 之外直接编写业务实现代码（补丁、新模块、改 API 等）
- **禁止**调用 superpowers 的两个派发驱动器（H13，规则见 `./policies/hard-stops.md`）
- **禁止**未完成出口校验（Step 6）就写 `runtime.build.status: completed` 或把 `workflow.phase` 推到 verify
- **禁止**本阶段强制 `git commit`（提交策略交 ship；apply 过程产生的未提交改动保留在工作区 / worktree）
- **禁止**重写 `proposal.md` / 高层 `design.md` / `detailed-design.md` / 覆写整份 `tasks.md` 范围；发现计划缺陷 → pause 回 plan，不在 build 静默改 Scope
- **禁止**用全局开关覆盖 tasks.md 内已有的 `<!-- TDD 任务 -->` / `<!-- 非 TDD 任务 -->` 标注（要改标注回 tasks）
- **H8**（状态行输出）：每个 Step 入口输出`[polaris-flow 开发]构建：进入 build Step <N>: <动作>` 等可见状态行
**允许的例外**：`build_mode=inline`，或 probe 返回 `degradation=inline|unsupported` 时，主代理**可以**在本会话执行 `/opsx:apply`（仍须注入点 C，仍禁止在 apply 之外手写实现）。
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]构建 - 进入阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}build 技能。`

> **阅读模型**：本 SKILL.md 只承载入口、HARD-GATE、步骤骨架与跨阶段衔接；模式选项语义在 `./policies/build-mode.md`，prompt 组装与时间记账在 `./policies/batch-execution.md`，到对应 Step 再读。

## 标识约定

| 项 | 路径 / 值 |
|----|-----------|
| `task_id` | 与 specify / plan / design / tasks 同值 |
| 实施计划（唯一） | `openspec/changes/<task_id>/tasks.md` |
| 评审报告（`tasks-review-agent` 写入） | `openspec/changes/<task_id>/reviews/tasks-review-report.md` |
| 深度设计（只读，`runtime.design.status=skipped` 时不存在） | `openspec/changes/<task_id>/detailed-design.md` |
| 业务档案 | `.polaris/tasks/<task_id>/state.yaml` |
| workflow 游标 | `.polaris/workflow.yaml`（写入走 `scripts/workflow-entry.mjs`） |
| `$WORK_DIRS` | SessionStart 注入的 JSON map（task_id → work_dir 快照，定义见 `src/core/hooks/session-start.ts`）；查不到回退 state.yaml 顶层 `work_dir` |
| 批次游标（仅 `subagent_dispatch` 且 `batch_dispatch=true` 时） | `state.yaml` 的 `runtime.build.current_batch`（写入走 `task-state-entry.mjs`） |
| implementer prompt 模板 | `./assets/implementer-prompt.md` |

> **链路**：`specify → plan → (design 可选) → tasks → **build** → verify → ship`。本阶段不写计划、不审设计；只执行已评审的 `tasks.md`。若本阶段落盘代码评审报告，写入 `openspec/changes/<task_id>/code-review-report.md`（无流程则不强造）。

## 流程（按顺序执行；任一步未完成不得进入下一步）

> **回复姿态（全程生效）**：本 skill 每一次面向用户的回复都按 `./policies/response-posture.md` 执行 —— 行为对照表、Pushback Patterns 推回、回复前自检。范围包括但不限于：2.2 的 `review_mode` 单选、2.3 的 `batch_dispatch` 询问、Step 3 的 probe 结论说明、Step 4 的 pause / 失败报告、Step 5 的最终审查呈现、Step 6 的出口汇报；**执行受阻时报告「哪一步、什么证据、缺什么」，禁止用「基本完成」掩盖未完成项**。

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。本技能所有提问与产出物均采用 `$LANG`。

### Step 1：接收 `intake` 交接

| 情形 | 动作 |
| ---- | ---- |
| 有 `task_id`（intake Step 4 / 阶段出口自动衔接给出） | **采纳**；`work_dir` 一并取（**工作目录唯一值**：非空 ⇒ 后续读产物 / 跑命令一律以它为仓库根；为空回退交接 `worktree_path` 非空 → worktree 根，否则主仓根）。中断续跑按文末恢复表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」 |

**入口校验**（失败 → 阻断）：

| 检查 | 条件 |
|------|------|
| tasks 已完成 | `runtime.tasks.status=completed`（或用户明示接受续跑且 `tasks.md` 已是可执行细计划） |
| tasks 可执行 | `openspec/changes/<task_id>/tasks.md` 非空，且含至少一个 `- [ ]` 或（续跑时）未完成项可定位 |
| 工作目录 | `work_dir` 非空 → 后续 apply / 读 tasks 以它为仓库根；为空 ⇒ 用主仓 |

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase build
```
输出：`[polaris-flow 开发]构建: task_id=<task_id> ; work_dir=<工作根实值>`

### Step 2：选择执行方式

**先按 `workflow.mode` 分派**（本技能是**档位消费者**，只读不覆盖；本表是档位差异唯一源）：

| 档 | 本步行为 |
|---|---|
| 🔻 **`tweak`** | **不询问** ⇒ 直接取 **`build_mode=inline`** + **`review_mode=standard`**，按下方脚本写入后进 Step 3 |
| `normal` | `build_mode` **不询问**，直接取 **`subagent_dispatch`**（工作流唯一合法值，按 decision-point「说明原因后直接采用」处理）；2.2 `review_mode` 与 2.3 `batch_dispatch` 均适用且互不依赖 ⇒ 按 `./policies/decision-point.md` **合并一轮**发出：2.2 展示选项 + 分级映射 + 单选确认，2.3 单选 |
| `strict` | **不询问** ⇒ 直接取 **`build_mode=subagent_dispatch`** + **`review_mode=thorough`**，按下方脚本写入后进 Step 2.3 |

**选项语义、推荐规则、判断口径（未完成顶层任务数）、确认措辞与续跑规则**：`read_file ./policies/build-mode.md`（§0–§4）。`normal` / `strict` 档涉及询问：推荐只能说明不能代选，用户答复前不得预写对应字段（`normal` 档的 `build_mode` 为档位直接取值，不在此限）。

写入（走脚本，**禁止**直接编辑 `state.yaml`；2.1 / 2.2 / 2.3 可合并为同一条 `set`，答案到齐后再写）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.build.build_mode=<subagent_dispatch|inline> \
  --set workflow.build_mode=<同 build_mode 值> \
  --set runtime.build.review_mode=<off|standard|thorough> \
  --set runtime.build.batch_dispatch=<true|false>
```

#### 2.1 执行方式 `build_mode`

选项 A `subagent_dispatch` / B `inline`，语义与推荐规则见 `./policies/build-mode.md` §1。`workflow.build_mode` = 全局决策记录（与 runtime 单向同步，**只写不读**）。

#### 2.2 代码审查模式 `review_mode`

三选项（off / standard / thorough）+ `requirement.current_tier` 分级映射 + 单选确认措辞见 `./policies/build-mode.md` §3。`normal` 档与 2.3 **合并一轮**发出（见档位表）；`strict` 档档位派生 `thorough` 后进 2.3。

#### 2.3 是否分批派发 `batch_dispatch`（仅 `build_mode=subagent_dispatch` 时询问）

选项与推荐规则见 `./policies/build-mode.md` §2；`inline` 时不询问、不写此字段。续跑按 §4。

> **全局 `tdd_mode` 仅作决策记录**：tasks Step 3 已把总策略写入 `workflow.tdd_mode`（单向同步，build **只写不读**）。每个 task 是否 TDD 由 `tasks.md` HTML 注释决定；`/opsx:apply` / implementer 必须遵守注释，不得用 build 级开关覆盖。
> **刻意不做**：apply 循环内的「每任务 reviewer」——与「implementer 唯一动作是 `/opsx:apply`」冲突；需要更密审查时选 `thorough`，或事后在 verify 再审。

### Step 3：Subagent Probe（仅 `build_mode=subagent_dispatch`）

若 `build_mode=inline` → 输出 `[polaris-flow 开发]构建 - 第二步: 不派发（inline，不涉及 probe）`，直接进入 Step 4.B。

若 `build_mode=subagent_dispatch`：

1. 读 SessionStart 注入：`PLATFORM_DEGRADATION=inline|unsupported` → **强制**本会话 inline；输出原因；进入 Step 4.B（**不派发 → 不涉及 probe**）
2. `SUPPORTS_SUBAGENT=true`（degradation 空）→ **仍须 probe（H10）**，记 `dispatch=default`，进入派发
3. 若要从清单选 agent：优先读 `$SUBAGENT_PROBE_CACHE`；仅当**缺缓存/缺注入**或需 `task_type`/`subagent_id` 过滤时，才调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-probe`（传入 `platform` / `PLATFORM_ID`；probe 优先读缓存）
4. 按能力结论或 `subagent-probe` 返回结构消费（`platform_degradation` + `agents`）：

| 结论来源 | 动作 |
|---------------|------|
| `platform_degradation=null` 且 `agents` 非空（缓存或 probe） | 从 `agents` 选一项：路径型 → 记 `dispatch=path` + `subagent_path`；builtin → 记 `dispatch=builtin` + `subagent_type=id`。多项时按 decision-point 让用户选，或取第一项并告知用户 |
| `platform_degradation=null` 且 `agents=[]` | 记 `dispatch=default`（宿主默认 subagent，不绑 path） |
| `platform_degradation=inline` / `unsupported` | **强制**改为本会话 inline 执行 apply；输出原因；进入 Step 4.B（不违反 HARD-GATE 例外） |

禁止在缺能力结论时假设宿主有某 agent。禁止回退到 superpowers 派发驱动器。

**退化转 inline 必须同步改写 state**（上方第 1 条与表格的 `inline` / `unsupported` 行共用）。Step 2 已写入 `subagent_dispatch`，退化后若不改写，state 记的模式与实际执行不符，Step 6 校验与续跑重载都会读错：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.build.build_mode=inline \
  --set workflow.build_mode=inline \
  --set runtime.build.batch_dispatch=false
```

- `workflow.build_mode` 是全局决策记录，与 runtime 同值单向同步，一并改为实际执行模式
- `batch_dispatch` 置回 schema 默认 `false`：inline 不涉及分批，不保留 2.3 的选择值
- 改写后输出退化原因，进入 Step 4.B

### Step 4：执行 `/opsx:apply`

**按 `build_mode` 分派**：`inline` → 4.B；`subagent_dispatch` → 4.A（内部按 `runtime.build.batch_dispatch` 决定单批 / 逐批）。

> **时间记账**（组级批次时间行 + 任务级 execution-log.md）：口径见 `./policies/batch-execution.md` §3。implementer 按 implementer-prompt 对应节落笔，inline 由主代理同口径落笔，主代理（`subagent_dispatch` 时）不重复写；两者均不参与勾选校验、`tasks-lint` 不校验。

#### 4.A — `subagent_dispatch`（派 subagent 执行）

读 `runtime.build.batch_dispatch`（缺省 / 空 = `false`）：`false` → 4.A.1 单批；`true` → 4.A.2 逐批。派发方式统一复用 Step 3 的 `dispatch` 结论（path / builtin / default）。

两处派发均**只收最终汇报**。收不到汇报（未返回 / 超时 / 宿主报错）→ 按「apply 中途 pause / error」节的**派发层失败**规则处理，**不得静默重试**。

##### 4.A.1 单批派发（`batch_dispatch=false`）

1. **组装 implementer prompt**：按 `./policies/batch-execution.md` §1（读模板 + 单批实施范围行 + 末尾追加块）。
2. **派发一个 fresh subagent**（复用 Step 3 的 `dispatch` 结论），运行期间**不得干预**，只收最终汇报。
3. **出口强校验**（主代理；与 4.A.2 第 3 步同口径，不靠 implementer 自述）：
   - 汇报 `status=completed` 且本次实施数 = 总任务数？
   - 无越界：未改动 tasks.md 各任务 Files 之外的文件？
   - 不通过 → **阻断**：列出不通过项，纠正后再继续；不静默吞掉。
4. 收汇报后**不写** `current_batch`，进 Step 5。

##### 4.A.2 逐批循环（`batch_dispatch=true`）

**解析批次**：读 `tasks.md`，识别 `## N.` 组标题 → 批次序列 `1..K`（K = 组数；最后一组是 Documentation Sync）。批次号 N = 组标题序号，与 tasks 阶段「执行批次」一一对应。
**确定起点**：读 `runtime.build.current_batch`（不存在 / 空 = 从 1；续跑从该值继续）。

从 `current_batch` 到 K，按批号顺序，对每批 N：

1. **组装本批专属 implementer prompt**：按 `./policies/batch-execution.md` §2（批次号 / 本批编号范围 / 上游 Consumes 摘要 + 末尾追加块）。
2. **派发一个 fresh subagent**（复用 Step 3 的 `dispatch` 结论），运行期间**不得干预**，只收最终汇报。
3. **本批出口强校验**（主代理；方案 D3 命门，自律不可靠）：
   - 本批 `N.1 ~ N.M` 全部已勾选？
   - 无越界：未勾选 `> N.M` 的后续批次任务；未改动本批 Files 之外的文件？
   - 越界 → **阻断**：列出越界项，纠正（撤销越界勾选 / 回退越界改动；受影响组批次时间行的「完成」段与越界任务的 execution-log 日志行一并移除，见 batch-execution §3）后再继续；不静默吞掉。
4. 落盘批次游标（走脚本，**禁止**直接编辑 `state.yaml`）：

   ```bash
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
     --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
     --set runtime.build.current_batch=<N+1>
   ```

5. 下一批。全部批次完成（含 Documentation Sync 勾选）→ 进 Step 5。

> **人工验证不在 build**：人看实物的环节统一放在 verify Step 16（先机器、后人工）。本技能不为人工验证暂停；tasks.md 头部的「人工验证节点」清单由 verify 回读签收。

#### 4.B — inline（用户选 B，或 probe 退化）

主代理在本会话**一次**执行整份 apply（用户选 B 或平台降级强制 inline；降级强制时任务数不限，不涉及分批、不写 `current_batch`）：

1. 执行 apply **前**输出本次 build 适用的 Constitution 原则清单（一行摘要即可）
2. 调用 `/opsx:apply <task_id>`
3. 每开始一个 task 前输出：`[Constitution C] Task <N.M>: 适用原则 = ...`
4. **批次时间行**：按 `./policies/batch-execution.md` §3.1 同口径落笔（apply 流程内对 tasks.md 唯一允许的额外写入）
5. **任务时间日志**：按 `./policies/batch-execution.md` §3.2 同口径落笔
6. **禁止**在 apply 流程外另写业务实现

完成后进 Step 5。

#### apply 中途 pause / error

- **paused**：按 apply 给出的原因与选项，用 decision-point 问用户，并用脚本把**原因与可选项**写入 `runtime.build.pause_reason`（恢复清单据此重载；恢复后置空）；用户选继续 → 同模式再次 `/opsx:apply`（不要重跑 Step 2，除非用户要求改模式）

  ```bash
  node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
    --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
    --set "runtime.build.pause_reason=<原因与可选项摘要>"
  ```

  恢复后置空：`--set "runtime.build.pause_reason="`
- **errored**：阻断，报告错误；不写 `runtime.build.status=completed`

> 状态词表：implementer 的 `completed` / `paused` / `errored` 对应 `subagent-dispatch` 回报的 `DONE` / `BLOCKED` / `FAILED`。build 内一律沿用前者，两套词不混写。

#### 派发层失败（仅 `subagent_dispatch`）

implementer **没有**返回最终汇报（未返回 / 超时 / 宿主报错）即属此类 —— 它不是 `paused` / `errored`，上一节规则不适用。

1. **不得静默重试，不得当作完成**。先核对磁盘实况：`tasks.md` 勾选状态 + `git -c core.quotepath=false status --porcelain`，列出已勾选编号、未勾选编号与已改动文件 —— 失联前 subagent 可能已实施了一部分
2. 把原因写进 `runtime.build.pause_reason`（与 paused 同一字段，恢复清单据此重载）：

   ```bash
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
     --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
     --set "runtime.build.pause_reason=派发失败:<原因>"
   ```

3. 按 `./policies/decision-point.md` 暂停，展示第 1 步的磁盘实况，等用户选：
   - **A. 同模式重派续跑**（推荐）：复用同一份 implementer prompt 再派发一次；apply 按勾选状态跳过已完成任务。**不得自动连续重派**
   - **B. 阻断交人工**：不写 `runtime.build.status=completed`，保留现场；之后可新开会话按批次游标续跑
4. 续跑成功后置空：`--set "runtime.build.pause_reason="`，与 paused 恢复同路径
5. **不改派发模式**：`build_mode` / `batch_dispatch` 在 Step 2 一次确定，本节不提供中途切换；需要改模式时走用户主动要求这条既有通道（同 paused：不要重跑 Step 2，除非用户要求改模式）

续跑后的完成数口径见 Step 6 校验 2。

### Step 5：最终代码审查（按 `review_mode`）

仅当 Step 4 全部批次完成（`subagent_dispatch`）或 apply 正常结束（`inline`）后执行：

| `review_mode` | 动作 |
|---------------|------|
| `off` | 跳过；由 Step 6 的脚本写 `runtime.build.final_review=skipped:off` |
| `standard` | 加载 Superpowers `requesting-code-review`，范围：本次 diff + `tasks.md` + 必要测试结果；只查正确性 / 安全 / 边界 |
| `thorough` | 同上，并额外要求对照 `tasks.md` 与相关 specs 做覆盖与一致性关注（仍是一次最终审查，不是每任务审查） |

- 审查发现 **Critical / Major** → **阻断**完成；decision-point：A 回 Step 4 修复 / B 用户接受风险并记录 override（须显式确认） / C 放弃
  - B 选项落盘（走脚本）：`--set runtime.build.override=<被跳过项>_user_approved`（如 `skip_runtime_verification_user_approved`）
- `requesting-code-review` 不可用 → 标注跳过原因，decision-point：A 接受跳过 / B 阻断

> 与 verify 去重：本步已审过且未再改动的 diff，verify 侧应聚焦「是否符合 spec/tasks」与「build 之后新增改动」，避免整份重审。

### Step 6：出口校验 + 推进阶段

校验（全部通过才能完成）：

1. `tasks.md` 中**不存在** `- [ ]`（任意未勾选 → 未完成）；`subagent_dispatch` 时在**全部批次结束**后统一校验，不是每批后
2. apply 完成：`subagent_dispatch` 时**每个批次**的 subagent 均汇报 `status=completed`、各批完成数合计 = 总任务数、且**无越界**（未勾选本批编号之外的任务）；`inline` 时 apply 输出含 `Implementation Complete` 类摘要；经续跑（paused 恢复 / 派发失败重派）时完成数**以 `tasks.md` 勾选状态为准**，不按各次汇报相加（续跑的汇报只含剩余任务数）
3. 未违反 HARD-GATE（未在 apply 外手写实现；`subagent_dispatch` 时已做过 probe —— 退化转 inline 的已在 Step 3 改写 state，不会以 `subagent_dispatch` 的身份到达本步）
4. Step 5 已处理（执行完毕 / 合法跳过 / 用户已确认接受风险）

**硬阻断**：

- 校验 1 失败 → `[polaris-flow 开发]构建 - 阻断：tasks.md 存在未完成任务，禁止标记 build 完成。` + 列出未完成编号；等待用户（继续实施 / 手动勾选并说明理由 / 放弃）
- 校验 2 失败（paused/errored）→ 呈现原因与可选项，等待用户
- 校验 3 失败 → 流程失败，不推进 phase
- 校验 4 失败 → 不推进 phase

**全部通过**（走脚本落盘；**禁止**直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase build --next-phase verify

node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.build.build_mode=<subagent_dispatch|inline> \
  --set runtime.build.batch_dispatch=<true|false> \
  --set runtime.build.review_mode=<off|standard|thorough> \
  --set "runtime.build.final_review=<done|skipped:off|skipped:<reason>|accepted_risk>" \
  --set runtime.build.completed_tasks=<N> \
  --set runtime.build.total_tasks=<N> \
  --set "runtime.build.pause_reason=" \
  --set "runtime.build.current_batch="
```

- `complete-phase` 写 `runtime.build.status=completed` / `finished_at` 并推 `workflow.phase=verify`；`batch_dispatch` 保留选择值；`current_batch` 清空（inline 或单批派发无此字段）。
- ⚠️ `final_review` **只能**取四值之一：`done` / `skipped:off` / `skipped:<reason>` / `accepted_risk`；**禁止自由文本**（修复轮次、F× 明细等过程信息写 verify 报告或输出话术，不进 state）。

输出：

```
构建阶段完成：
  task_id : <task_id>
  tasks.md  : openspec/changes/<task_id>/tasks.md（全部 [x]）
  review    : <final_review 值>
```

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。状态行与「恢复」行取下方值：

```text
[polaris-flow 开发]构建 - 阶段完成，状态已落盘。
恢复：先读 openspec/changes/<task_id>/tasks.md 的勾选进度与 .polaris/tasks/<task_id>/state.yaml 的 runtime.build，再从下一步技能的 Step 0 开始。
```

## Constitution 注入点 C

- **subagent（4.A）**：约束已在启动 prompt 中；implementer 在**每个** task 实施前必须输出 `[Constitution C] Task <N.M>: 适用原则 = ...`
- **inline（4.B）**：主代理在 apply 前输出原则清单，并在每个 task 前补输同上格式
- 原则来源：`openspec/memory/constitution.md`（若项目约定路径不同，以仓库内 constitution 为准）
- **文件缺失/无效且用户批准继续** → 走脚本记 `--set runtime.build.constitution_exception=<原因>_user_approved_skip`（如 `constitution_md_missing_user_approved_skip`），注入点 C 降级为「按通用工程原则输出」

## 退出条件（按 Step 核对，不复述规则）

- Step 4：`tasks.md` 全部 checkbox 为 `- [x]`，apply 已 completed（非 pause/error 未解决）
- Step 5：审查已按 `review_mode` 处理完毕
- Step 6：`runtime.build.status=completed` 且 `workflow.phase=verify`

## 上下文压缩恢复

重载：`task_id`、`work_dir`、`runtime.build.build_mode` / `batch_dispatch` / `review_mode`、`runtime.build.current_batch`（分批游标，空=从头或已全批结束）、当前 `tasks.md` 勾选进度、apply 上次 pause 原因（若有）、`policies/response-posture.md`（回复姿态随上下文中断丢失，必须重读）、本 skill 停在哪一步。

- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 apply pause → 从 Step 4 续，勿重选模式（除非用户要求）
- 停在 Step 5 审查未完成 → 从 Step 5 续
- 勿重新跑 plan / 勿调用 `writing-plans`