# OpenSpec 制品分批生成与 Mode A 批内审查

> **调用方**：plan skill Step 4.4。模式选择由 skill Step 4.3 完成并写入 `state.yaml`；本文件**不**再做模式 decision-point。

## 核心原则

- 四件套**必须按批次顺序生成**，默认顺序：`proposal` → `specs` → `design` → `tasks`（以 `openspec status --change "<change_id>"` 给出的可创建顺序为准；冲突时以 status 为准）
- **禁止**未读 `openspec instructions` 返回的 `template` / `instruction` 就硬编码文档结构
- `workflow.artifact_review_mode` 决定**本批由谁写**，也决定批内审查是否发生，但不改变批次顺序，不绕过 OpenSpec instructions
- **Mode A（`per_batch`）**：每批由**独立 subagent**（`openspec-artifact-generate-agent`）在全新上下文生成 → §4 反思循环（intention / explore 基线 + `review-log.md`）→ 冻结 → 下一批；全部批次完成后返回 skill
- **Mode B（`after_all`）**：主代理 inline 连续生成四批（§3.2）后返回 skill；**禁止**在本 policy 内跑 §4 / `Batch: all`。制品主审出口是 skill **Step 5.2**
- **`per_batch` 下禁止主代理撰写或改写四件套正文**（含 §4.4 的修复动作）：一律派发 `openspec-artifact-generate-agent`，主代理只派发、机械校验、落游标
- 批内审查派发 `openspec-artifact-review-agent`；主代理**禁止**自审冒充通过
- **机械终检**不在本 policy：由 skill **Step 5.1** 执行

---

## 1. 进入前提（模式已由 skill 选定）

进入本 policy 前，调用方必须已写入：

`.polaris/tasks/<change_id>/state.yaml` 的 `workflow:` 段：

```yaml
workflow:
  artifact_review_mode: per_batch   # 或 after_all
```

> 本字段只决定「本批由谁写 + 批内 §4 是否发生」：批次顺序与行为见上方**核心原则**（`per_batch` → §3.1 派发 + §4；`after_all` → 仅 §3.2 inline，跳过 §4）；机械终检统一在 skill Step 5.1。

若字段缺失、空或非上述枚举 → **停止**，回 skill Step 4.3 补选；**禁止** AI 代选或默认为某一模式。

---

## 2. 批次与产物约定

| 批次名 | 主要产物路径 | 说明 |
|--------|--------------|------|
| `proposal` | `openspec/changes/<change_id>/proposal.md` | Why + What |
| `specs` | `openspec/changes/<change_id>/specs/**` | 至少一处非空 `spec.md`；`skip_specs` 成立时整批不派发、目录不存在 |
| `design` | `openspec/changes/<change_id>/design.md` | 高层 How（须先读 `./templates/design-template.md`） |
| `tasks` | `openspec/changes/<change_id>/tasks.md` | 粗任务清单（须先读 `./templates/tasks-template.md`） |

完整目录期望（全部批次结束后）：

```text
openspec/changes/<change_id>/
├── .openspec.yaml
├── proposal.md
├── specs/            # 目录，至少一个非空 spec 文件（skip_specs 成立时无此目录）
├── design.md
└── tasks.md
```

---

## 3. 生成执行（按审查模式分流）

`workflow.artifact_review_mode` 决定本批产物**由谁写**：

| 模式 | 本批由谁写 | 主代理职责 |
|------|-----------|------------|
| `per_batch`（Mode A） | 派发 **独立 subagent** `openspec-artifact-generate-agent`，每批一个全新上下文（§3.1） | 派发 → 机械校验 → 落游标；**不撰写、不改写正文** |
| `after_all`（Mode B） | 主代理 inline 连续生成四批（§3.2） | 同旧行为；不跑 §4 |

> 为什么要分流：`per_batch` 会跑「生成 × 4 + 审查 × 多轮」，若产物正文与 `instructions` 载荷全留在主会话，四批叠加必然溢出。派发后每批在独立上下文里取 instructions、读依赖、写文件，主代理只拿路径与状态。

### 3.1 派发式生成循环（`per_batch`）

批次顺序以 `openspec status` 给出的可创建顺序为准（通常 `proposal` → `specs` → `design` → `tasks`）。对**当前批次**严格执行：

1. **刷新状态**  
   `openspec status --change "<change_id>" --json`
   若本批为 `specs` 且 skill Step 4.2 已判定 `skip_specs`（`RequirementType=technical` + 纯内部重构）→ **本批不派发**：写游标前进、摘要记 `specs: skipped(skip_specs)`，直接取下一批。续跑时按 4.2 的两节判据重判（读两节，成本可忽略）
2. **能力探针（H10）**  
   读 SessionStart 注入（`SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`）：
   - `PLATFORM_DEGRADATION=inline|unsupported`，或 probe 后 `agents` 为空 / 无 `openspec-artifact-generate-agent` → **本批改走 §3.2 inline 生成**，标注原因；agent 缺失时另提示 `polaris-flow init/update`。此时把 `runtime.plan.generate_mode` 落为 `inline`（退化必须同步 state，否则续跑读错模式）
   - 可用 → 继续（`SUPPORTS_SUBAGENT=true` 仍须 probe）
3. **派发**（调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`；`agent` 取 probe 结果中 `id=openspec-artifact-generate-agent` 的项）

   - `task_type`: `doc_writing`
   - `task_description`：填充 `./assets/generator-prompt.md`（`Change` / `Batch` / `workDir` / `Frozen` / `RequirementType` / `Language` / `SourcePrompt`；`workDir` 按 task_id 从 `$WORK_DIRS` 查表填充，查不到按交接 `work_dir` 推导）—— 撰写规则与「intention 节 → 四件套」映射单源在该文件（类 A：主仓根技能安装根下本技能 assets/，主代理自己读取填充，不作为派发入参路径传给 subagent），**主代理不复制、不预读**
   - `materials`（**只给路径**，主代理不先读；按 subagent-dispatch「路径锚定规则」构造——类 B 锚 `$WORK_ROOT`、类 A 锚主仓根技能安装根，每项为可直接读取的最终绝对路径，subagent 端不做任何拼接）：
     1. `<workDir>/openspec/changes/<change_id>/intention.md`（未迁入时用 `<workDir>/.polaris/tasks/<change_id>/intention.md`；**fallback 无 intention 时省略本项**，改由 `SourcePrompt` 承载）
     2. `Frozen` 中列出的已冻结前序产物路径（落盘时即为绝对路径；`specs` 批传 `specs/` 目录）
     3. 仅 `design` / `tasks` 批：本 skill `templates/design-template.md` / `templates/tasks-template.md` 的绝对路径（**类 A**：主仓根技能安装根下本技能 templates/，不随 worktree；nested = `$PLUGIN_ROOT/coding/plan/templates/...`，flat = `${SKILLS_ROOT}/polaris-coding-plan/templates/...`）
   - `constraints`：
     - `output_path`：以该批 `openspec instructions` 返回的 `resolvedOutputPath` 为准，主代理将其锚定为 `<workDir>/` 下的绝对路径后再传入（`specs` 为目录，至少一处非空 `spec.md`）
     - **必须**先跑 `openspec instructions <batch> --change "<change_id>" --json`，按其 `template` / `instruction` / `context` / `rules` / `dependencies` 生成；**禁止**硬编码结构
     - 只写本批产物；**禁止**修改已冻结批次、`intention.md`、`review-log.md` 或其它任何文件
   - `language`: `$LANG`
4. **机械校验**（主代理；**不回读产物全文**）：
   - `openspec status --change "<change_id>" --json` 确认本批已完成
   - §2 表对应路径存在且非空（`specs` 为目录且含至少一非空文件）
   - 不通过 → 本批无效，按 §3.3 处理
5. **落游标**：本批冻结后写下一批名（末批写 `done`），供中断续跑与压缩恢复定位：

   ```bash
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
     --repo-root "$REPO_ROOT" --task-id "$change_id" --kind coding \
     --set runtime.plan.next_batch=<specs|design|tasks|done>
   ```
6. **本批审查**：进 §4（回读校验通过后按 §4.5 冻结），再回本循环取下一批

> 可用 `/opsx:propose <change_id>` 作会话入口，但**不得**用它替代逐步 `instructions` 循环；真实落盘仍以本节为准。

### 3.2 inline 生成循环（`after_all`，或 §3.1 退化）

对**当前批次**严格执行（主代理在本会话内，建议开头调用 `/opsx:propose <change_id>` 带入上下文）：

1. **刷新状态**  
   `openspec status --change "<change_id>" --json`
2. **取指令**（按当前批次名替换）：  
   `openspec instructions <batch> --change "<change_id>" --json`  
   例：`proposal` / `specs` / `design` / `tasks`
3. **消费 JSON 载荷**（缺一不可）：
   - 读取 `dependencies` 中每个已完成依赖产物
   - 以 `template` 为结构骨架
   - 遵循 `instruction`
   - 将 `context`、`rules` 作为约束应用，**不得原文复制进制品**
   - 写入 `resolvedOutputPath`
   - 验证输出路径存在且非空（`specs` 则验证目录内至少一非空文件）
4. **再刷状态**  
   `openspec status --change "<change_id>" --json`，确认本批已完成

本模式**禁止**进入 §4；`Batch: all` 也不得在本 policy 内出现。

### 3.3 失败处理（立即阻断）

出现任一情况 → **停止**后续批次，报告原因，不得硬编码兜底结构：

- `openspec instructions` 失败或返回非 JSON
- `dependencies` 未满足
- 无可用 `resolvedOutputPath`
- 写入后文件缺失或为空（§3.1 的机械校验不通过同此）
- 派发失败 / 超时 / 回读无效（`dispatch.status` 非 `dispatched`、`artifact_path` 未指向本批产物）

> agent 未安装（老项目未跑过 `polaris update`）**不算失败**：按 §3.1 第 2 步退化 inline 生成，并在摘要提示 `polaris init/update` 补齐 —— 阻断会让存量项目完全无法走 plan。

前四项属 OpenSpec / 产物问题：回 skill 报错，不静默重试。派发类失败按 `./policies/decision-point.md` 暂停：

```text
批次 <batch> 派发失败：<原因>
请选择：
  A. 重试本批派发（沿用当前上下文与游标）
  B. 本批改由主代理 inline 生成（标注 inline；state 记 runtime.plan.generate_mode=inline）
  C. 阻断并保留现场，交人工处理
```

---

## 4. OpenSpec 反思循环（仅 `per_batch`）

**仅当** `workflow.artifact_review_mode == per_batch` 时执行。Mode B **禁止**进入本节。

对本批制品跑完整反思循环。审查智能体为 `openspec-artifact-review-agent`（下文称 **批内审查者**）。

### 4.0 审查基线（每次派发必附）

| 优先级 | 材料 | 要求 |
|--------|------|------|
| 1 | `intention.md`（暂存 `.polaris/tasks/<change_id>/intention.md` 或已迁入的 openspec 路径） | **若存在必须附上**。对照其中承诺，检查本批制品是否完整转录、有无遗漏或矛盾 |
| 2 | explore 阶段关键背景（无 intention 时强制） | 须向审查者说明：讨论了哪些方案、否决了哪些、为什么 |

**禁止**无基线（intention 与 explore 背景皆无）仍声称「对照完整」；此时须在派发说明中标注基线缺失，并让审查者按 agent 规则降级处理。

### 4.1 能力 / 探针

读 SessionStart 注入（`SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`；清单见 `$SUBAGENT_PROBE_CACHE`）。

| 结果 | 动作 |
|------|------|
| `PLATFORM_DEGRADATION=inline\|unsupported` | 标注原因；decision-point：A 接受跳过本批反思循环（记入摘要，**不计**为审查轮次）/ B 阻断。**禁止**主代理 inline 假评审。**不派发 → 不涉及 probe** |
| `SUPPORTS_SUBAGENT=true` | **仍须 probe（H10）**：调用 `polaris{{SKN_SPR}}subagent-probe`（传 `platform`），随后继续 4.2 派发固定 `openspec-artifact-review-agent` |
| 缺注入 | 调用 `polaris{{SKN_SPR}}subagent-probe`（传入 `platform`；优先读 `$SUBAGENT_PROBE_CACHE`）。`inline` / `unsupported` → 同上 decision-point；可用 → 继续 4.2 |

### 4.2 派发并回读批内审查者

- Agent：`openspec-artifact-review-agent`（须已安装；缺失 → 阻断，提示 `polaris-flow init/update`）
- 派发前准备报告目录；失败则不得派发。目录与报告、日志的读写根一律 = materials / `output_path` 的锚定根（根取 state.yaml `work_dir`，即 plan Step 2 的 `$WORK_ROOT`；不得用 `$REPO_ROOT`——worktree 模式下主仓没有本任务的 openspec 目录）：

  ```bash
  mkdir -p "$WORK_ROOT/openspec/changes/$change_id/reviews" "$WORK_ROOT/openspec/changes/$change_id/logs"
  ```

- 调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch` 派发（D-0 → D-1 / D-2，见该技能 `references/dispatch-execute.md`）

**调用时必须告知审查者：**

```text
Change: <change_id>
workDir: <$WORK_DIRS 按 task_id 查得的实值；查不到按交接 `work_dir` 推导（= state.yaml `work_dir`；为空回退：启用 worktree → worktree 根，否则主仓根）>
Batch: <proposal|specs|design|tasks>     # 本次审查的批次（批内不得用 all）
NewlyCreated: <本批新创建/本轮待审的文件列表>
Frozen: <已冻结批次列表；无则 none>
Round: <本批当前轮次，从 1 起>
ReviewMode: per_batch
```

**task_spec 固定字段：**

- `task_type`: `doc_review`
- `constraints`:
  - `output_path: $WORK_ROOT/openspec/changes/<change_id>/reviews/openspec-<batch>-review-report.md`（由 `openspec-artifact-review-agent` 直接写入完整报告；只回报结构化结果与路径，不贴正文）
  - 只评审；除写入 `output_path` 指定的评审报告外，禁止修改制品、输入材料、`review-log.md` 或其他任何文件
- `language`: 跟随主会话语言

**materials（按序；缺失则跳过并注明；构造时锚定为绝对路径——subagent 端不做任何拼接）：**

1. 审查基线：`$WORK_ROOT/openspec/changes/<change_id>/intention.md`（若有），否则主代理注入的 explore 背景段落
2. `$WORK_ROOT/openspec/changes/<change_id>/logs/review-log.md`（若有；供对照上轮遗留）
3. 本批新制品（及审查所需的已冻结前序制品全文或路径）：
   - `$WORK_ROOT/openspec/changes/<change_id>/` 下 `proposal.md` / `specs/**` / `design.md` / `tasks.md`（按 Batch 与 Frozen 实际需要）

审查者须：对照已冻结前序制品做一致性检查；对照 intention（或注入背景）检查承诺是否完整转录。

**回读校验（进入 4.3 前）：**

1. 固定专用 agent 调用只接受 `dispatch.status=dispatched`；`result.status=FAILED`、`artifact_path` 未指向本次 `output_path`、文件缺失或为空，均为本轮产出无效。其余 `result.status` 不替代报告校验。
2. **只读报告首部的速览块**核对（**禁止** `read_file` 报告全文 —— 正文只在 findings 有歧义或 5.2 汇总需要时才按段打开）：

   ```bash
   sed -n '/<!-- review-glance:start -->/,/<!-- review-glance:end -->/p' \
     "$WORK_ROOT/openspec/changes/$change_id/reviews/openspec-$batch-review-report.md"
   ```

   核对四项：`change_id`、`reviewed` 与本批实际文件一致、`counts` 与 🔴 条目、`consistency`。批内报告只输出本批 findings，不要求总体 Verdict。
   速览块缺失或超 20 行 → 本轮无效：这是 `openspec-artifact-review-agent` 的报告格式违约，不得拿正文硬读凑合。
3. 报告只能由 `openspec-artifact-review-agent` 写入；后续轮次需要覆盖同批最新报告时也只能由该 SubAgent 执行。主代理禁止代写、补写、格式化或覆盖报告。

任一派发失败 / 超时或回读校验失败 → 本轮无效，**不得追加 `review-log.md`、不得增加 `round`、不得冻结本批次**；按 `./policies/decision-point.md` 暂停：

- A. 原样重试当前批审查，沿用当前 `Round`；不得自动连续重试
- B. 用户接受本批审查 SKIPPED，按 4.1 的跳过规则处理，不计轮次
- C. 阻断并保留现场，交人工处理

### 4.3 追加 `review-log.md`（每轮审查后、主代理必须做）

路径：`openspec/changes/<change_id>/logs/review-log.md`（不存在则创建）。

每轮仅在 **§4.2 回读校验通过后**，主代理必须将实际报告中的发现摘要**追加**到该文件。`<batch>` 取值为 `proposal` / `specs` / `design` / `tasks` 之一。主代理只写审查日志，不得代写或改写批内审查报告。

**摘要来源 = §4.2 已读的速览块，不重读报告正文。**

**追加方式（必须按此，禁止整份重写）**：

1. 文件已存在 → 只取尾部做锚点，**不读全文**：

   ```bash
   tail -n 20 "$WORK_ROOT/openspec/changes/$change_id/logs/review-log.md"
   ```

   随后用 `Edit` 以上述尾部为 `old_string`、尾部 + 新条目为 `new_string` 追加。
2. 文件不存在 → 直接 `Write` 创建，内容只含本轮条目。

> **禁止** `read_file` 整份日志后 `Write` 覆写：该文件逐轮单调增长，重写成本随轮次线性叠加 —— 4 批 × 5 轮下等于把日志写进去 20 遍，是 §4 里第二大的上下文开销。

推荐追加结构：

```markdown
## <batch> Round <N>

- **时间**：<ISO8601>
- **NewlyCreated**：<文件列表>
- **Frozen**：<列表或 none>
- **报告路径**：openspec-<batch>-review-report.md

### 发现摘要
- 🔴 …（阻断/严重；可多条）
- 🟡 …（应修复；可多条）
- 💡 …（建议；可多条）

### 🔴 遗留
<!-- 本轮结束后仍未关闭的严重问题；若无则本整节省略或写「（空）」 -->
- …

### 已修复
- …

### 已处理
- …
```

**轮次计数**：仅当「已调用批内审查者、回读校验通过 **且** 已向 `review-log.md` 追加了本轮条目」计为 **1 轮**。纯修复、未再派发审查的操作**不计数**。

### 4.4 修复（不计轮次）

根据本轮审查反馈修复本批。**`per_batch` 下修复同样走派发** —— 主代理自己重写整份产物，会把 §3.1 省下的上下文原样加回来：

| `runtime.plan.generate_mode` | 修复方式 |
|------|----------|
| `subagent` | 派发一个 fresh `openspec-artifact-generate-agent`：`task_type=doc_writing`，`materials` = 本批产物路径 + `openspec-<batch>-review-report.md` + `Frozen` 路径；`task_description` 注明「只按报告 findings 修本批；禁止改冻结批决策性内容、禁止改报告与 `review-log.md`」；主代理只做 §3.1 第 4 步的机械校验 |
| `inline` | 主代理自己改（§3.2 退化路径），改完仍做机械校验 |

修复边界（两种方式相同）：

1. **只修改当前批次**（及按 §5 已解冻的批次）制品文件
2. **不碰**已冻结文件的决策性内容；声明性追加规则见 §5.1
3. 修复完成后 → **再次**执行 4.2–4.3（再审），审查范围仍是当前批次，并继续对照已冻结前序制品

### 4.5 通过标准与循环

对本批维护计数器 `round`（初值 0；每完成一次 4.2+4.3 后 `round += 1`）。

#### 4a. 单轮通过原则

当前轮次审查后，读取 `review-log.md` 中该批**本轮**条目：

- 若 `### 🔴 遗留` **不存在或为空** → **该批次冻结**（§5.1），进入下一批次
- **不再要求**连续两轮 clean

理由：本轮已无严重问题即视为合格；修复后以最新一轮审查结果为准，无需额外确认轮。

#### 4b. 修复循环

若本轮仍有 🔴 遗留 → 主代理按 4.4 修复 → 再派发审查（4.2–4.3）→ 回到 4a。重复直至通过或触发 4c。

#### 4c. 最大审查轮次

进入本批反思循环前（或首次触及上界判定时）：

1. `read_file` `.polaris/tasks/<change_id>/state.yaml`
2. 读取 `workflow.artifact_max_round`（正整数）作为本批 **MAX_ROUNDS**
3. 若字段缺失、非正整数或无法解析 → **回退默认 `MAX_ROUNDS = 5`**，并在摘要中标注 `(artifact_max_round defaulted)`

> `workflow.artifact_max_round` 同时约束 Mode A 批内 §4 与 skill Step 5.2 整体主审消化轮次（SKILL 5.2 / 5.4 同用此字段，缺省同为 5，取 state 模板默认）。

同一批次累计审查轮次达到 **MAX_ROUNDS** 仍未按 4a 通过 → **停止循环**，按 `./policies/decision-point.md` 交人工：

```text
批次 <batch> 经过 <MAX_ROUNDS> 轮审查仍未通过（上限来自 state.yaml: workflow.artifact_max_round=<值或 default:5>）。遗留严重问题：
  - <issue 1>
  - <issue 2>
请选择：
  A. 强制冻结，忽略遗留问题继续下一批次
  B. 回退设计，重新思考该批次方案
  C. 追加一轮审查（选 C 后允许再跑一轮 4.2–4.3；须在摘要标注 override；默认仍受 workflow.artifact_max_round 约束，达上限可再次触发 4c）
```

| 用户选择 | 后续 |
|----------|------|
| A | 标注强制冻结与遗留列表；进入下一批 |
| B | 解冻本批（及后序若有）；回到 §3.1 / §3.2 重做本批生成，round 清零 |
| C | 再执行一轮 4.2–4.3；若仍失败可再次触发 4c |

### 4.6 流程串（Mode A 单批）

> 单批完整流程串（§3 → 4.2 → 4.3 → 4a/4b → 4c）见 **§5.3 模式 A 批次流水线**，本节不重复绘制。

---

## 5. 冻结与解冻（仅 Mode A）

修复审查问题时修改当前批次和已解冻的文件，对已冻结的制品只允许声明性追加，绝不动手修改决策性内容。

### 5.1 冻结

某批次制品按 §4.5 **4a** 通过（或用户选 4c-A 强制冻结）→ 标记该批**冻结**。
后续制品的审查必须以冻结制品为基准做一致性检查。

| 允许 | 禁止 |
|------|------|
| 对冻结批做**声明性追加**。（缺失的映射表/关键词/完整列表、修正拼写错误、遗漏场景/示例、不改变需求语义的边界描述、不改变决策的澄清） | 改 scope / Non-goals / 选型结论 / 需求语义等**决策性**内容 |
| 在未冻结的当前批内修改 | 静默改已冻结批的决策性段落 |

### 5.2 解冻

审查认定已冻结批存在**决策性**问题（或与新批决策性矛盾）→：

1. 解冻该批，以及顺序上**其后所有批次**（例：解冻 `specs` → 同时解冻 `design`、`tasks`）
2. 修复被解冻批次（从最早解冻批开始）
3. 自该批起重跑 §4；通过后重新冻结，再继续后续批次

声明性遗漏 → **不解冻**，允许软补充后继续。

### 5.3 模式 A 批次流水线（必须）

```text
proposal: 生成 → §4 反思循环（4a）→ 冻结
   ↓
specs:    生成（对照已冻结 proposal）→ §4 → 冻结
   ↓
design:   生成（对照已冻结 proposal + specs）→ §4 → 冻结
   ↓
tasks:    生成（对照全部已冻结前序）→ §4 → 通过/冻结
   ↓
返回 skill → Step 5.1 机械终检 → …
```

每轮只推进一批；未冻结不得开下一批。

---

## 6. 完成条件（返回 skill 前）

- 四件套路径已按 §2 / §3.1（或 §3.2）落盘（存在性的机械终检由 skill Step 5.1 负责，本 policy 不重复）
- **Mode A**：各批 §4 已按 4a 完成（或 4c 人工决策已落地），或经 decision-point 明确接受「本批审查 SKIPPED」；无「应冻结未冻结」的中间批；`review-log.md` 已记录各批有效审查轮次（若未整段跳过审查）；`runtime.plan.generate_mode` 与实际执行一致（`subagent` 或退化后的 `inline`），`runtime.plan.next_batch=done`
- **Mode B**：不要求 `review-log.md`；**不得**在本 policy 内声称已完成制品主审或机械终检
- 满足上述后，方可返回 skill（intention 迁入 → Step 5.1 机械终检 → Step 5.2 整体主审）