---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}verify
description: "验证 build 产出并落盘测试证据：编译检查、需求验收、合规审计、单元/集成/契约测试、覆盖率与代码评审、人工确认。由 intake 转交后执行本阶段；用户直接提出验证实现、跑测试、验收、审计实施产出、落盘测试证据的诉求时，从入口技能（tweak / normal / strict）进入。不要用于：写代码（走 build）、交付与归档（走 ship）。"
version: 0.15
---

# Polaris 工作流 - 阶段：验证（verify）

<HARD-GATE>
本 skill **仅**负责：在 **build 已完成** 的前提下，按「编译闸门 → 意图验收 → 自动检查项 → 按强度分档跑测试 → 收口清单」做实现验证与测试证据落盘，另含 Constitution 合规审计（注入点 D）、scorer 评分、对照 OpenSpec 四件套（+ `detailed-design.md` 若已深化）的实现验证，以及**按 `review_mode` 可选派发独立 subagent 的独立代码评审**（Step 15）与**人工业务语义确认**（Step 16）；通过后推进到 ship。

- **禁止**跳过 5 个 scorer 脚本（脚本缺失见 Step 6 / Step 8 降级；不得假装已跑）
- **禁止**在 team 模式下，scorer / Constitution 形成 blocking 时把 `runtime.verify.blocked=false` 或标记通过
- **禁止**未写入 `.polaris/metrics/<timestamp>-metrics.json` 且未完成出口校验就把 `workflow.phase` 推到 ship
- **禁止**未过 Step 4 编译闸门而继续（探不到构建入口时按 `No-Verification` 记，不阻断）
- **禁止**从 `state.yaml` 的 `workflow.verify_mode` 读取强度 —— 唯一来源是 `runtime.verify.verify_mode`（workflow 节点下那份是默认生成的快照，仅供存档对照）
- **禁止**下调 `requirement.risk_level` —— 两轴复核**只升不降**（判据唯一源：`./policies/complexity-review.md`）；确需下调**必须**由用户按 `./policies/decision-point.md` 显式确认后再改
- **禁止**本阶段做 `git commit` / 分支合并 / PR / worktree 合回 / `/opsx:archive`（提交在 ship，其余也是 ship）；工作区有未提交改动是常态（build 按约定不提交），**不是失败项**，不得因此回 build 或要求补提交
- **禁止**本阶段编写业务实现代码；用户确认修复后回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}build`，不得在 verify 内静默改实现
- **禁止**未按 `./policies/decision-point.md` 获得用户对「验证失败 / override / 规格漂移」的明确选择就继续或接受偏差
- **禁止**用主代理（生成方）自审替代 Step 15 的**独立**代码评审；无独立 subagent 能力时按 Step 15 的「降级决策」走，不得默认自审、不得把降级结果写成独立评审
- **禁止**在 Step 15 的「评审判据 + 派发方式 + 能力探测 + 降级决策」之外自造评审口径（该四者以 Step 15 为唯一出处）
- **禁止把本技能的显式要求「自行加码」**：执行口径以各 Step 与 `test.commands.*` 为准 —— 例：`unit` 槽只跑单测命令（`mvn -B test`），**不得**擅自升格为 `mvn verify` / `gradlew check` 等含集成的命令；`build` 槽只跑编译（`gradlew assemble`），**不得**换成会连带跑测试的 `gradlew build`。技能没显式要求的，不跑
- **禁止冒充测试证据**：未真实调用测试命令、未拿到「命令 + 退出码 + 输出摘要 + commit SHA」时，不得声称测试通过；拿不到证据一律记 `No-Verification` 并写明原因
- **禁止默认跳过 Step 16 人工业务语义确认**：跳过**必须**由用户明确选择并留下原因（`semantics_review=skipped_by_user` + 原因），不得静默略过
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]验证 - 进入阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}verify 技能。`

## 标识约定

| 项 | 路径 / 值 |
|----|-----------|
| `task_id` | 与 specify → build 同值 |
| OpenSpec 四件套 | `openspec/changes/<task_id>/`（proposal / design / specs / tasks；tweak 档无四件套，仅 `intention.md` + `tasks.md`，由 ship Step 5.5 补齐；`.openspec.yaml` 的 `skip_specs: true` 时 specs 缺省合法） |
| 深度设计（只读，`runtime.design.status=skipped` 时不存在） | `openspec/changes/<task_id>/detailed-design.md` |
| 业务档案 | `.polaris/tasks/<task_id>/state.yaml` |
| 验证报告 | `openspec/changes/<task_id>/verify-report.md` |
| 代码评审报告（Step 15，可选） | `openspec/changes/<task_id>/code-review-report.md` |
| 测试证据（Step 7 / 11–13） | `openspec/changes/<task_id>/` 下随验证报告记录：命令 + 退出码 + 输出摘要 + commit SHA |
| 基线红名单快照（Step 7.3，可选） | `openspec/changes/<task_id>/baseline-tests.*` |
| 构建 / 测试执行配置 | `.polaris/config.yaml` 的 `test:` 段（**人工在任务开始前配置**；`test.commands.*` 有值直接用；字段含义见分发包 `config.example.yaml`——init 生成 `.polaris/config.yaml` 的同一模板） |
| 命令探测脚本 | `$PLUGIN_ROOT/scripts/detect-test-command.mjs`（五槽：`build` / `unit` / `contract` / `integration` / `smoke`） |
| Metrics | `.polaris/metrics/<timestamp>-metrics.json`（顶层） |
| Constitution 规则 | `./policies/constitution-audit.md` |
| workflow 游标 | `.polaris/workflow.yaml`（写入走 `scripts/workflow-entry.mjs`） |

> **链路**：`specify → plan → (design 可选) → tasks → build → **verify** → ship`。
> Step 1–17 **按顺序执行，任一步未完成不得进入下一步**；一道硬闸门（Step 4 的编译闸门）不过即停。
> Step 15（独立代码评审）与 Step 16（人工验证）是内嵌的**子步，不是阶段** —— 不占游标、不写 `workflow.phase`。

## Metrics 存储约定

- 目录：`$WORK_DIR/.polaris/metrics/`（**工作根** = state.yaml 顶层 `work_dir`——worktree 模式即 worktree 内的 metrics，工作目录模式即主仓；ship 合回主仓）
- 文件名：`<timestamp>-metrics.json`，每次 verify 写一个新文件，**不覆盖**历史，`<timestamp>`格式：`date -u +%Y%m%d-%H%M%S`（UTC）
- JSON 顶层**必含** `task_id`
- **禁止**写到 `.polaris/metrics.json`（单文件形式）——会破坏按时间戳叠加语义
- **禁止**把顶层 metrics 当冗余清理——retro 靠全局 glob
- 单个 scorer 也通过 `ls -t .polaris/metrics/*-metrics.json | head -1` 取最近一次结果

## 流程

> **回复姿态（全程生效）**：本 skill 每一次面向用户的回复都按 `./policies/response-posture.md` 执行 —— 行为对照表、Pushback Patterns 推回、回复前自检。范围包括但不限于：3 / 10 的命令确认、7.2 的红名单确认、15 的评审结论呈现、16 的人工验证说明、失败决策与 17 的出口汇报；**证据不足时点明缺什么证据，不得用「看起来没问题」放行**。

### Step 0：设置产物语言

输出：`[polaris-flow 开发]验证 - 进入 Step 0: 设置产物语言`

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

本技能所有提问与产出物均采用 `$LANG`。

**顺序全景**（前置 ×2 + Step 3–17）：

| 段 | 步骤 | 强度 |
|----|------|------|
| 前置 | Step 1 接收 `intake` 交接（取 `task_id`）+ 入口校验 · Step 2 登记工作区状态（取 commit SHA） | always |
| 模式无关基底 | Step 3 命令获取（`build` + `unit`）· Step 4 编译 / 构建闸门 · Step 5 意图验收 · Step 6 自动检查项 · Step 7 单元测试 · Step 8 覆盖率打分 + 强度补强 | always |
| 强度分流后 | Step 9 确定 `verify_mode` · Step 10 命令获取（按强度）· Step 11 契约测试 · Step 12 集成测试 · Step 13 功能测试 · Step 14 收口清单 | 按 `verify_mode` 与触发条件 |
| 收口与人 | Step 15 独立代码评审 · Step 16 人工验证 · Step 17 落盘证据 + 出口推进 | Step 15 按 `review_mode`；Step 16 必现 |

**排序依据**（冲突时方向优先）：① 方向优先——先确认「做的是要的东西」再确认「做得对」（IEEE 1012：Validation 先于 Verification）；② 事实先于策略——编译回答「能不能跑」，verify_mode 回答「验多深」，编译不过即停连分流都省；③ 先机器后人工——人工只接机器覆盖不了的判断性工作；④ 机器侧按代价与归因递增（单元→契约→集成→功能，契约是静态校验不需真实环境故排在集成前）。**边界**：「先机器后人工」不是「人工接机器剩下的全部」——机械性残留走 `No-Verification`，不占人工注意力。

### Step 1：接收 `intake` 交接

输出：`[polaris-flow 开发]验证 - 进入 Step 1: 接收 intake 交接`

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`work_dir` 一并取（**工作目录唯一值**：非空 ⇒ 后续读产物 / 跑命令一律以它为仓库根；为空回退交接 `worktree_path` 非空 → worktree 根，否则主仓根）。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

> **中断续跑**：`runtime.verify.status=in_progress` 时从中断点续跑，**不得**判成「零匹配」。

**入口校验**（失败 → 阻断；**「适用档」列必看** —— 本表按 `workflow.mode` 分档）：

| 检查 | 适用档 | 条件 |
|------|--------|------|
| build 已完成 | 全档 | `state.yaml` 中 `runtime.build.status=completed`（或用户明示接受续跑） |
| tasks 已勾完 | 全档 | `openspec/changes/<task_id>/tasks.md` 中不存在 `- [ ]` |
| 四件套 + 深度设计 | **仅 `normal` / `strict`** | `proposal.md` / `design.md` / `tasks.md` 非空，`specs/` 至少一非空文件（`.openspec.yaml` 的 `skip_specs: true` 时 specs 检查豁免）；`detailed-design.md` 存在（**或 `runtime.design.status=skipped`，此时缺失合法**）。⚠️ `tweak` 档**整行豁免** —— 四件套不在本档序列内（由 `ship` Step 5.5 事后补齐，本阶段以 `intention.md` 为验收基线，见 Step 5 档位适配） |
| 工作目录 | 全档 | `work_dir` 非空 → 后续读产物 / 跑命令 **以它为仓库根**（= state.yaml 顶层 `work_dir`）；为空 ⇒ 用主仓 |

**执行根声明**：本技能后续所有 git / 命令探测 / 测试 / metrics 命令一律以 `$WORK_DIR` 为执行根（worktree 模式 = worktree 内；固化到 config 仍写主仓，见 Step 3）。

通过后更新 `state.yaml`：`workflow.phase: verify`，`runtime.verify.status: in_progress`，`runtime.verify.blocked: false`（本轮重新判定）。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase verify
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --set runtime.verify.blocked=false
```
输出：`[polaris-flow 开发]验证: 任务ID=<task_id> ; work_dir=<工作根实值>`

**分级读入**：读 `state.yaml` `requirement` 节点的 `complexity_level` / `risk_level` / `current_tier`（`specify` Step 7.1 初判值），供 Step 9 复核与 Step 13/14 的触发判定使用。

- 字段缺失（老任务 / 非 specify 入口）→ 按 `standard` 兜底并在报告中标注「无初判，按默认档」
- 本步**只读不判**；复核统一在 Step 9

### Step 2：登记工作区状态（取 commit SHA）

输出：`[polaris-flow 开发]验证 - 进入 Step 2: 登记工作区状态`

build 按约定**不提交**（提交在 ship），所以被验证的是「`HEAD` + 工作区未提交改动」。本步**只登记、不阻断、不提交、不回 build**：

```bash
HEAD_SHA=$(git -C "$WORK_DIR" rev-parse HEAD)
DIRTY=$(git -C "$WORK_DIR" status --porcelain | wc -l | tr -d ' ')
WORKTREE_FP=$( { git -C "$WORK_DIR" diff HEAD; git -C "$WORK_DIR" -c core.quotepath=false ls-files --others --exclude-standard | sort | while IFS= read -r f; do shasum -a 256 "$WORK_DIR/$f"; done; } | shasum -a 256 | cut -c1-12)
```

| 工作区 | commit SHA 记法 |
|---|---|
| `DIRTY` = 0（干净） | `$HEAD_SHA` |
| `DIRTY` > 0 | `$HEAD_SHA+dirty:$WORKTREE_FP` |
| 仓库无提交记录（`git rev-parse HEAD` 失败） | `no-commit`；照常继续 |

后续 Step 4 / 7 / 11–13 的证据统一写上表得出的 commit SHA（字段定义见 `./policies/test-execution.md`）。

| 情况 | 动作 |
|------|------|
| 未提交改动属于本 change（实现 / 测试 / tasks / specs / design / detailed-design / 验证产物） | 正常态，登记后继续 |
| 混有与本 change 无关的改动 | 不处置；在报告「工作区状态」段注明文件数，由用户在 ship 提交前决定是否拆分 |

### Step 3：命令获取（模式无关）

输出：`[polaris-flow 开发]验证 - 进入 Step 3: 探测构建/单测命令`

**回路、退出码处置、展示样例、确认去向（固化到 config / 仅本任务）、修正分流、收敛（重探 ≤ 2 轮）、可执行确认 4 项**：`read_file "./policies/test-discovery.md"` 并按其执行（Step 10 同此回路）。探测由脚本执行（判定表唯一可执行实现，本技能不内联副本）：

```bash
for slot in build unit; do
  node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$WORK_DIR" --slot "$slot"
done
```

**命令来源优先级**：`test.commands.<slot>` 有值 → 直接用（记 `runtime.verify.test_source=config`，不探测、不问）；为空 → 才进探测回路（config 执行期只读，H16）。

**落盘**：按 test-discovery §3 去向二选一；两条路都**必须**写 `runtime.verify.build_command` / `test_command`（本次实际执行的命令）。退出码 `1`：`build` 记 `No-Verification: 无构建入口`（不阻断）、`unit` 按三级分叉第 1 级；退出码 `2` 按三级分叉第 2 级（不得当作代码缺陷）。

### Step 4：编译 / 构建（硬闸门）

输出：`[polaris-flow 开发]验证 - 进入 Step 4: 运行编译/构建`

```bash
CI=true <test.commands.build>
```

- 命令来源见 Step 3（`build` 槽）；证据按 `./policies/test-execution.md` 落盘（命令 + 退出码 + 输出摘要 + commit SHA）
- **通过 → 进 Step 5**
- **不通过 → 立即进 [验证失败决策](#验证失败决策阻塞点)**，不得进入后续任何步
- **探不到构建入口**（Step 3 退出码 `1`）→ 记 `No-Verification: 无构建入口` + 报告声明，**不阻断** —— 纯脚本 / 文档项目合法

### Step 5：验证意图

输出：`[polaris-flow 开发]验证 - 进入 Step 5: 验证意图`

**无条件执行，检查清单**（按 `workflow.mode` 适配；tweak 档四件套不存在，验收基线 = `intention.md`）：

| # | 内容 |
|---|------|
| 1 | 实现符合高层 `openspec/changes/<task_id>/design.md`（`tweak` 档改验：符合 `intention.md` 的「结论（架构 + 技术选型）」节，该节存在时） |
| 2 | 实现符合 `openspec/changes/<task_id>/detailed-design.md`（**仅 `runtime.design.status=completed` 时检查**） |
| 3 | 能力规格场景可追溯通过（或明确记录未自动化项与手工结论）；`tweak` 档 → `intention.md` 的「验收场景及标准」逐条；`skip_specs: true` → `tasks.md` 各任务验证命令逐条核对 |
| 4 | `proposal.md` 目标已满足（`tweak` 档 → `intention.md` 的「目标」节） |
| 5 | specs / detailed-design（若有）无未记录矛盾（Build 中改过 spec 的，detailed-design 须有对应记录）；`tweak` / `skip_specs` 档单源（intention），跳过本项 |

**不满足 → 立即进 [验证失败决策](#验证失败决策阻塞点)**，**不得进入 Step 6**。

产出**意图基线**（供 Step 16 复用）：本次 change 声明的目标 + 验收场景 + 关键业务术语清单。

**完成时输出**（检查结论）：

- 全部满足 → `[polaris-flow 开发]验证 - Step 5 完成: 意图验收通过（<N>/5 项满足）→ 进入 Step 6`
- 存在未满足 → `[polaris-flow 开发]验证 - Step 5 完成: 意图验收未通过（未满足项 <编号列表>）→ 转 [验证失败决策](#验证失败决策阻塞点)`

### Step 6：自动检查项

输出：`**[polaris-flow 开发]验证 - 进入 Step 6: 规则审计 + 静态评分**`

#### 6.1 Constitution Compliance Audit（注入点 D）

`read_file "./policies/constitution-audit.md"` 并按其执行。

脚本定位（若缺失或不可执行 → 提示用户重启会话以触发 SessionStart 重写 `plugin_root`；仍不可用则 decision-point：A 阻断 / B 用户接受跳过并记 override）：

```bash
node "$PLUGIN_ROOT/scripts/constitution-validity.mjs"   # 0=有效 / 1=无效 / 2=不存在
```

判定：

- **有效**（脚本 0）：逐条核对 Core Principle —— `NON-NEGOTIABLE` 违规为 Critical，其余为 Major；有 Critical/Major → 停等用户三选项（自己修复 / 接受并记 overrides.log / 重做任务组）
- **无效**（脚本 1）：按配置 `constitution_required`（来自 `.polaris/config.yaml` 或项目约定）告警或阻断
- **不存在**（脚本 2）：按 `constitution_required` 告警或阻断；用户接受跳过（记 override）→ 落盘口径见下方 ⚠️

将累计的 Critical+Major 条数记为后续 metrics 的 `audit.violations`；核对项总数记为 `audit.total_checks`（无明确分母时填 1）。
写入（走脚本，**禁止**直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.constitution_valid=<true|false> \
  --set "runtime.verify.constitution_compliance=<pass|violations:<N>|skipped:<reason>>"
```

- ⚠️ `constitution_valid` 与 `constitution_compliance` **成对写入**，两字段须能互证：完成逐条审计 → `valid=true` + `compliance=pass|violations:<N>`；文件不存在且用户批准跳过 → `valid=false` + `compliance=skipped:no_constitution_user_approved`（与 build 段 `constitution_exception` 口径一致，**禁止**记 `valid=true`）。

#### 6.2 静态 scorer（4 个）

```bash
for s in audit-violation-rate constitution-violation-count complexity-scorer doc-sync-scorer; do
  node "$PLUGIN_ROOT/scorers/$s.mjs"
done
```

每个脚本 stdout 一行 JSON：`{"scorer":"<name>","score":<0-100>,"reason":"<text>"}`。

**脚本缺失**：不得伪造分数。decision-point：A 阻断并提示补齐 scorers / B 用户接受「scorer 跳过」且仅当 mode≠team blocking 策略要求时方可继续（team + 强制 scorer 时只允许 A）。

### Step 7：单元测试

输出：`**[polaris-flow 开发]验证 - 进入 Step 7: 单元测试 + 三段判读**`

#### 7.1 共用执行规则

`read_file "./policies/test-execution.md"` 并按其执行。**四轨（Step 7 / 11 / 12 / 13）共用**，本步不内联副本。

#### 7.2 单元轨执行 + 三段判读 + 基线红名单

```bash
CI=true <test.commands.unit>
```

**一次执行、三段判读**（不跑两遍）。**a/b 段（增量轨/存量轨红名单归因）只作用于单元轨**；**c 段（测试削弱检测）跨全轨生效**。三段判读规则、测试削弱检测表与判读口诀、基线红名单（来源 4 序 / 人工确认交互 / 三条防滥用 / 实现细节）：`read_file "./policies/test-judgment.md"` §1–§3 并按其执行。

报告须写清：新增 N / 修改 M / **删除必须为 0**（或逐条显式声明理由）——否则「全绿」报告对删测试/加 skip 完全无感。红名单确认按 `./policies/decision-point.md` 暂停（每 change 只问一次，落盘 `baseline-tests.*` 后复用）。

### Step 8：覆盖率打分 + 强度补强

输出：`[polaris-flow 开发]验证 - 进入 Step 8: 覆盖率打分 + 强度补强`

#### 8.1 覆盖率打分

```bash
node "$PLUGIN_ROOT/scorers/test-coverage-scorer.mjs"
```

**覆盖率产物缺失**（项目单测没开覆盖率）：记 `reason: 无覆盖率产物`，该维按缺失写入报告——不得伪造分数，也不为它改项目单测命令。

#### 8.2 聚合写入 metrics

```bash
mkdir -p "$WORK_DIR/.polaris/metrics"
TS=$(date -u +%Y%m%d-%H%M%S)
# 写入 $WORK_DIR/.polaris/metrics/${TS}-metrics.json
```

**单文件 JSON 结构、`mode` 来源（config `kind` 非 state `workflow.mode`）、scorers[] 两块拼装**：见 `./policies/scoring.md` §1。`audit.*` 来自 Step 6.1；`scorers[]` = Step 6.2 的 4 个 + 本步 test-coverage。

#### 8.3 Overall Score 加权聚合

加权公式与权重缺省/零权/负权规则见 `./policies/scoring.md` §2。写入（走脚本；`scorer_results` 用 JSON 字面量一次写入）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.overall_score=<N> \
  --set 'runtime.verify.scorer_results=[{"scorer":"<name>","score":<0-100>,"reason":"<text>"}]'
```

#### 8.4 得分等级

等级映射（solo 告警 / team 低分 blocked 需 override）见 `./policies/scoring.md` §3。写入（走脚本）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.score_level=<high|low>
```

**本步只产出 `score_level`**——「规模小但得分低 → 升格」的判定在 Step 9 消费它（不在此处改模式）。

### Step 9：确定 `verify_mode`

输出：`[polaris-flow 开发]验证 - 进入 Step 9: 确定验证模式`

**强度的唯一出口**（输入 = 规模启发式 + `score_level` + 风险轴复核）——影响面：Step 10 探哪些槽 / Step 13 是否跑功能 / `no_framework_policy` 处置 / Step 14 选哪份清单。一处定、后面全用。

**启发式基础档（>3 任务 / >1 capability / >8 文件 → full）、补强（一）消费 score_level、两轴复核（只升不降，判据 `./policies/complexity-review.md`）、补强（二）risk critical 一票 full**：`read_file "./policies/scoring.md"` §4 并按其执行。取 `risk_level' = max(Step 1 读入值, 复核值)`，只升不降（下调须用户按 decision-point 显式确认）；`requirement.complexity_level` 本步不重判。

**写回**（这一处定、后面全用）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.verify_mode=<light|full> \
  --set workflow.verify_mode=<light|full> \
  --set requirement.risk_level=<risk_level'> \
  --set requirement.current_tier=<max(complexity_level, risk_level')> \
  --set runtime.verify.risk_escalation_reason=<上调时记命中的深度档 / 风险项 / glob 片段；未上调留空> \
  --set 'workflow.signals=["<复核命中的深度档 / 风险项>",...]'
```

- `runtime.verify.verify_mode` —— **强度的唯一读取来源**；`workflow.verify_mode` 为全局快照，两者**成对写入**（本步定档 / Step 17 落盘，均须同步）
- `requirement.risk_level` / `requirement.current_tier` —— 复核后的最终档，Step 13 / 14 直接消费
- `workflow.signals` —— 复核命中的深度档 / 风险项 / glob 片段（JSON 数组字面量；无命中写 `[]`），**覆盖** specify 7.1 的初判值

> **覆盖**：agent 或用户仍可随时按 decision-point 改为 `light|full`。

**完成时输出**（确定验证模式后）：

- `[polaris-flow 开发]验证 - 验证模式 = <light|full>（risk_level'=<trivial|standard|critical>，current_tier=<trivial|standard|critical>）`

**立即执行：** 加载 Superpowers `verification-before-completion`。禁止跳过。

### Step 10：命令获取（按强度）

输出：`[polaris-flow 开发]验证 - 进入 Step 10: 按强度探测命令`

探 `contract` / `integration` / `smoke` 三槽。**按 Step 9 的结果决定探哪些**；命令来源与去向规则**同 Step 3**（config 有值直接用记 `test_source=config`；为空才探测，确认时选「固化到 config / 仅本任务」）：

| 槽 | 探不探 | 触发条件 |
|---|---|---|
| `contract` | 探 | 项目存在接口契约源（OpenAPI / Protobuf / Pact / GraphQL schema …），或 `requirement_type=technical`（技术组件的对外 API 即契约源），或**含技术成分的混合单 change**（`requirement_type=business`，但 `intention.md` §任务范围 →「拆分决策」的 `性质成分` 记录有 `technical` 项） |
| `integration` | 探 | 改动跨模块边界 / DAO / 外部接口 |
| `smoke` | **仅 `full` 探** | `verify_mode=full` 且槽位存在 |

**回路同 Step 3**（探测 → 展示 → 人工确认 → 落盘，重探 ≤ 2 轮），只是换了槽位：

```bash
for slot in contract integration; do
  node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$WORK_DIR" --slot "$slot"
done
[ "$verify_mode" = "full" ] && node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$WORK_DIR" --slot smoke
```

**一次展示、一次确认**（不逐个问）。落盘同 Step 3：`test.commands.<slot>` + `source` + `confirmed_at`。

**本段明确排除项**（脚本输出另给 `excluded`）：

| 槽 | 不得执行 |
|---|---|
| `contract` | 单测 / 集成 / E2E 各档命令（本槽只跑契约测试） |
| `integration` | `mvn -B test`（只跑单测）等 |
| `smoke` | 单元 / 集成档命令 |

**两轨同源检测**：若 `integration` 与 `smoke` 探到**同一条命令** → 报告标「两轨同源」，Step 13 只跑一次、判读合并（否则同一条命令会被跑两遍）。

### Step 11：契约测试

输出：`[polaris-flow 开发]验证 - 进入 Step 11: 契约测试`

**性质**：静态契约校验（源码 AST/schema 一致性），不需真实环境，排在集成前。**触发**：Step 10 探到 `contract` 槽。

**验什么、兼容性（technical/混合单 change 消费方 grep）、混合单技术成分分派口径、三分判读**：`read_file "./policies/test-judgment.md"` §4 并按其执行；共用执行规则见 `./policies/test-execution.md`。本轨不做 a/b 段、不比对红名单，**c 段测试削弱检测仍生效**（按 Step 7.2 / test-judgment §2）。不新增重型工具，只用项目自己的入口；有契约源无测试入口记 `No-Verification`，不臆造命令。

### Step 12：集成测试

输出：`[polaris-flow 开发]验证 - 进入 Step 12: 集成测试`

**性质**：验**接缝**（模块间接口/数据流/事务边界/序列化），可完全不涉业务流程。**触发**：改动跨模块边界 / DAO / 外部接口。

**执行与判读**：共用规则见 `./policies/test-execution.md`；三分判读与口径见 `./policies/test-judgment.md` §4。本轨不做 a/b 段与红名单比对，**c 段测试削弱检测仍生效**。需 DB/容器时环境由项目负责——技能只调「一条命令跑通、自带环境准备」的项目入口。

### Step 13：功能测试（主干功能 / E2E / 冒烟）

输出：`[polaris-flow 开发]验证 - 进入 Step 13: 功能测试`

**性质**：验**链路**（入口到出口整条业务链路）。与集成不同：集成验接缝（2–3 组件），功能验链路；断言「响应字段/状态码/SQL 结果」→集成，断言「业务后置状态」→功能。

**触发**（满足任一）：

- `verify_mode=full` **且** `smoke` 槽存在
- `risk_level=critical`（风险轴闸门）——即便 `verify_mode` 被人工覆盖为 `light`，高危变更仍强制探并跑功能轨

两者皆不满足 → 不探不跑。

**执行与判读**：共用规则见 `./policies/test-execution.md`；三分判读、运行态新鲜度前置、深度点击、真实服务实物（≥1 次真实调用）、两轨同源只跑一次：`read_file "./policies/test-judgment.md"` §4 并按其执行。

> 风险轴由 Step 9 复核，`risk_level=critical` 一票强制 full（scoring.md §4 补强二），本步第二触发条件再兜一层人工覆盖例外。复核判据唯一源：`./policies/complexity-review.md`。

### Step 14：收口清单

输出：`[polaris-flow 开发]验证 - 进入 Step 14: 收口清单`

按 Step 9 的结果选择清单（自上而下取首个命中）：

| 条件 | 清单 |
|------|------|
| `risk_level=critical` | `14.2` 完整清单（**7 项**）——风险轴闸门，优先于 `verify_mode`（人工覆盖为 light 时仍成立） |
| `verify_mode=light` | `14.1` 轻量清单（**6 项**） |
| `verify_mode=full` | `14.2` 完整清单（**7 项**） |

**两份清单逐项内容、与 build 去重、轻量跳过项、完整清单 openspec-verify-change 加载要求**：`read_file "./policies/exit-checklist.md"` §1–§2 并按其执行。各检查项口径唯一出处是对应 Step（编译 Step 4、测试 Step 7/11–13、意图 Step 5、评审 Step 15），清单只引用不重复展开。

**通过**：清单项全 OK，无 Critical/Major。**不通过** → [验证失败决策](#验证失败决策阻塞点)。报告写入 `verify-report.md`（先确保 `openspec/changes/<task_id>/` 存在）。

**规格漂移（检查项 6，判定见 Step 5）**：decision-point 单选不得自动选，A/B/C 三选项见 `./policies/exit-checklist.md` §3。

### Step 15：独立代码评审（派独立 subagent）

输出：`[polaris-flow 开发]验证 - 进入 Step 15: 独立代码评审`

**触发**：`runtime.build.review_mode` ∈ `{standard, thorough}` → 执行；`off` → 跳过并记原因。

> **本步必须跑在独立 subagent（独立上下文）里**（H10 / H13）—— 评审者拿不到 build 的自述推理，只拿 diff 与规格，以此实现「生成与裁决分离」。主代理（生成方）自审**不是**本步的等价物，只能作为「降级决策」里的显式降级项并如实标注。

**范围**：build 的审查由**生成方**执行，本步是**独立裁判** —— 聚焦「build 之后的新增改动 + 独立视角复核」，build 已审过且未再改动的 diff 不整份重审。

**入口条件**：**不存在未归因的红** —— Step 7 / 11 / 12 / 13 的判读必须已全部结清（所有红要么已回 build 修掉、要么已记入 `No-Verification`）。有未归因的红时**不得开始**独立评审：评审结论无法归因即作废，等于白审。

#### 15.1 能力探测（H10）

1. 读 SessionStart 注入：`PLATFORM_DEGRADATION=inline|unsupported` → **直接进入「降级决策」**（不派发、不探测）
2. `SUPPORTS_SUBAGENT=true`（degradation 空）→ **仍须 probe（H10）**，记 `agent=null`，进 `15.2`
3. 否则调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-probe`（传 `platform` / `PLATFORM_ID`），按返回结构取 `agents`；`agents=[]` 且平台支持默认 subagent → `agent=null`；`agents=[]` 且平台不支持 → 进入「降级决策」

**禁止**在缺能力结论时假设宿主有独立 subagent。

#### 15.2 圈定 diff 范围（最小改动原则）

```bash
git diff --stat <base-ref>...HEAD
git diff <base-ref>...HEAD
```

- `base-ref` 优先取 `detailed-design.md` / plan 头信息里的 `base-ref`；缺失用 `git merge-base` 与主干估算
- 产出**变更文件清单**（路径 + 增删行数），作为 subagent 的 `materials`
- **越界检测**：改动越出 `tasks.md` / `specs` 声明的范围（无关重构、无关文件）→ 记为一条 **Major**，带 `文件:行`
- **模块边界检查（可选）**：`openspec/changes/<task_id>/scope.yaml` 存在且非空时，按 `./policies/boundary-scope.md` 两段式执行——先跑 `scripts/boundary-scan.mjs` 粗筛（`--out-of-scope` 传 out_of_scope 目录名、`--files` 传变更文件），再 LLM 复核并对照 `known_violations`（NEW / EXPANDED 记 Major，KNOWN 不阻断）
- 变更文件数为 0 → 阻断（没有可审的 diff）

#### 15.3 可选 SonarQube 扫描（用户决策点，派发前）

subagent 非交互（H13），扫描又写目标仓构建产物，故**决策由主代理在派发前完成**，结论作为 flag 随 `constraints` 下传。**决策点两问（是否启用 / 门禁规则）、constraints 注入格式、执行口径指针、副作用留痕、三项探不到的阻塞、何时不问**：`read_file "./policies/code-review.md"` §3 并按其执行（按 `./policies/decision-point.md` 暂停，不得自动选）。门禁规则语义与默认值唯一源 = maintance codereview Step 3「决策点 2/2」。

#### 15.4 派独立 subagent

**工作区根**：记 `$WORK_ROOT` = `$WORK_DIRS` 按 task_id 查得的实值（SessionStart 注入的 JSON map，首选 state.yaml `work_dir`；查不到 → intake 交接 `work_dir`，为空回退 `worktree_path` 非空取 worktree 根，否则主仓根）。本步 materials 与 `output_path` 中的 openspec 路径一律按 subagent-dispatch「路径锚定规则」**类 B** 锚定到 `$WORK_ROOT`（每项为可直接读取的最终绝对路径，subagent 端不做任何拼接），并在 `task_description` 中带 `workDir: <$WORK_ROOT 实值>`。

调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`，传入：

| 参数 | 值 |
|------|-----|
| `platform` | 宿主平台 id |
| `agent` | `15.1` 结果（`null` = 宿主默认 subagent） |
| `task_spec.task_type` | `code_review` |
| `task_spec.task_description` | 对本次变更的 diff 做独立代码评审，找缺陷不找风格偏好；含 `workDir: <$WORK_ROOT 实值>` 行（按 task_id 从 `$WORK_DIRS` 查表填充） |
| `task_spec.materials` | diff 内容 / 变更文件清单 / `$WORK_ROOT/openspec/changes/<task_id>/tasks.md` / `$WORK_ROOT/openspec/changes/<task_id>/specs/` 验收场景 / `$WORK_ROOT/openspec/changes/<task_id>/detailed-design.md`（若存在；均类 B 锚定为最终绝对路径） |
| `task_spec.constraints.output_path` | `$WORK_ROOT/openspec/changes/<task_id>/code-review-report.md` |
| `task_spec.constraints` | 见 `./policies/code-review.md` §1「评审判据」与 §2「硬约束」 |
| `task_spec.language` | 跟随主会话 |

**评审判据 6 项（本步唯一出处）与写进 constraints 的硬约束**（严重度 Critical/Major/Minor/Nit、每条带文件:行、禁改源码、报告按 maintance codereview templates/review-report.md 唯一源、★ 两行必填）：`read_file "./policies/code-review.md"` §1–§2 并按其执行。deeper 清单与报告模板/SonarQube 实现均在 maintance codereview（类 A，恒锚主仓根技能安装根，不随 worktree），本步不复制。

派发后按 `dispatch.status` 消费（`dispatched` / `degraded_default` / `degraded_inline` / `unsupported`）。`degraded_inline` = 主代理在本会话执行 → **这是降级，必须标注**。`unsupported` → 进入「降级决策」。派发走 `subagent-probe` → `subagent-dispatch` → 主代理调用统一工具 `dispatch_subagent`（{{TOOL:dispatch_subagent}}）；**禁止**回退到 superpowers 派发驱动器（H13）。

#### 15.5 回读校验 + 落盘

1. **回读校验**（派发成功时必做）：报告文件存在 + 模板 ★ 两行已填 + 每条发现带 `文件:行`。不完整 → 允许**重派一次**并附上缺什么；仍不完整 → 记 `NEEDS_CONTEXT`，走降级决策
2. **校订 ★ 行**（内容由主代理按 `15.1` / `15.2` / `15.3` 的真实执行情况填，subagent 有误或缺失时照实改正）：`评审标识`＝`task_id`；`审查范围`＝base-ref + 变更文件数；`执行者`＝`独立 subagent（平台 / agent）` 或 `降级 · 非独立裁判`——**降级标记不得省略，也不得把降级写成独立评审**
3. 落盘路径固定 `$WORK_ROOT/openspec/changes/<task_id>/code-review-report.md`（类 B 锚定，不另起文件名、不落 `.polaris/`）
4. **SonarQube 回读**（`15.3` 选 B 时）：报告须含扫描结果与门禁判定；缺失 → 按第 1 条的不完整处理（重派一次 → 仍缺则走降级决策）

#### 15.6 判定 + 写入 state

| 报告结论 | 动作 |
|---|---|
| 存在 **Critical** | **阻断**本步 → `./policies/decision-point.md`：A 回 build 修复 / B 用户接受风险并记 override（须显式确认）/ C 放弃。**不得**自行接受 |
| `15.3` 启用且**门禁未过** | **阻断**本步 → 同上三选项；报告「合并建议」钉 `❌ 不建议合并`（不得被其他维度的高分抵消），「风险摘要」首句写出门禁未过与所用规则 |
| 仅 **Major** | 不阻断本步；交 [验证失败决策](#验证失败决策阻塞点) 逐条决策 |
| 仅 **Minor / Nit** | 记入报告，不阻断 |
| 报告未落盘 / 子代理 `FAILED` | 走降级决策 |

**`runtime.verify.codereview_status` 取值与处理**（Step 17 写入）：

| 值 | 产生条件 | 处理 |
|---|---|---|
| `done` | 独立 subagent 派发成功且报告完整 | 正常；按上表判定 |
| `degraded_inline` | 降级决策选 A（同会话自审） | **不阻断**，但 `code-review-report.md`（模板 ★ 行 `执行者` ＝ `降级 · 非独立裁判`）与 `verify-report.md` 必须标注「降级 · 非独立裁判」；team 模式下按 `./policies/decision-point.md` 让用户确认是否接受 |
| `skipped:off` | build Step 2 已派生确认 `runtime.build.review_mode=off` | 无需处理 |
| `skipped:no_independent_reviewer` | 降级决策选 B（跳过） | 记入报告，非 blocking |
| `blocked` | 存在未解决的 Critical，或启用的 SonarQube 门禁未过 | **阻断** → [验证失败决策](#验证失败决策阻塞点) |

**降级决策（无独立裁判能力时）** —— 触发：`PLATFORM_DEGRADATION=inline|unsupported`、`15.1` 后宿主无可用 subagent、或派发返回 `unsupported`。**必须**按 `./policies/decision-point.md` 暂停，不得自动选；A 降级同会话自审 / B 跳过 / C 阻断回 build 三选项的动作与记录见 `./policies/code-review.md` §4。

- **禁止**默认选 A（A 是降级不是等价物）；**禁止**把 A 的结果描述成独立评审。
- 用户选 B 时**不阻断**（本步可选）；但 `14.1` #6 / `14.2` 与 Step 17 的出口校验须能读到该跳过状态。

### Step 16：人工验证（业务语义确认）

输出：`[polaris-flow 开发]验证 - 进入 Step 16: 人工验证（业务语义确认）`

**性质**：本阶段**唯一的「人工验证者」**落点。位置在 **Step 15 之后**、[验证失败决策](#验证失败决策阻塞点)**之前**。

> 人工在 verify 里共三个角色：**配置确认者**（Step 3 / 10 的命令、`7.2` 的红名单）、**验证者**（本步）、**裁决者**（验证失败 / override / 规格漂移）。

**输入（给人看这三样，不给人看原始 diff）**：

| # | 输入 | 来源 |
|---|------|------|
| 1 | 意图基线 | Step 5 产出 |
| 2 | **术语 → 实现**映射清单（逐条列「业务术语 → 落到哪个实现」） | 从 specs + diff 提取 |
| 3 | 机器侧结论摘要 | Step 6 审计/评分 + Step 7 / 11 / 12 / 13 测试结论 + Step 15 的 Critical / Major 列表 + `No-Verification` 清单 |

**人只判一件事**：*AI 是否正确理解了业务术语，实现是否符合业务规则的真实意图*。**不做机械性检查**（不让人跑命令/对行号/查格式/核编译）。典型误读三类（作用域错/口径错/同名不同义）与 **HV 逐项签收协议**（回读 tasks.md 头部「人工验证节点」清单、AI 先拿证据截图 ≥ 2 张、一次询问签收）：`read_file "./policies/hv-signoff.md"` 并按其执行。HV 点由 tasks Step 5.5 布点，须在本步逐项闭环；任一 HV 未签收/不符 → 进 [验证失败决策](#验证失败决策阻塞点)。

**触发**：`light` / `full` **都必现** —— 业务语义误读与改动规模无关，改 3 行一样可能把「逾期」理解错。

**输出与处置**：

| 人的结论 | 落盘 | 后续 |
|----------|------|------|
| 确认无误 | `runtime.verify.semantics_review=confirmed` | 进决策点 |
| **发现偏** | 记入报告「业务语义确认」段 | 进 [验证失败决策](#验证失败决策阻塞点) |
| **明确跳过** | `semantics_review=skipped_by_user` + **原因必填** | `full` 下记 `No-Verification: 用户跳过业务语义确认`；不额外阻断 |

- **不得默认跳过**（与 Step 15 的降级三选项同构：**可降级、必须标**）；跳过必须留原因 —— 否则报告会看起来「全绿」而这层根本没做
- **与 Step 15 不可互相替代**：Step 15 是机器（独立 subagent）审「**代码写得对不对**」，本步是人审「**写的业务含义对不对**」—— Step 15 没有业务上下文，本步不做逐行代码审查
- **落盘**：
  - `verify-report.md` 的「业务语义确认」段
  - 用脚本写 state（**禁止**直接编辑 `state.yaml`）：

    ```bash
    node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
      --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
      --set runtime.verify.semantics_review=<confirmed|skipped_by_user>
    ```

    `skipped_by_user` 时**原因必填**，追加 `--set "runtime.verify.semantics_skip_reason=<原因>"`

### Step 17：落盘证据 + 出口推进

输出：`[polaris-flow 开发]验证 - 进入 Step 17: 落盘证据 + 出口推进`

验证通过后：

1. 确保 `openspec/changes/<task_id>/verify-report.md` 已写完整结论（含 **两轴分级（`complexity_level` / `risk_level`（含复核结论与升档理由）/ `current_tier`）**、Constitution 摘要、overall_score、light/full、各检查项、**Step 4 编译闸门结论**、**Step 2 工作区状态（commit SHA 记法 + 混入的无关改动文件数）**、**Step 7 / 11–13 的测试证据链（命令 + 退出码 + 输出摘要 + commit SHA + 三段判读结论 + flaky 标注 + 各项 `No-Verification`）**、**Step 15 代码评审的回报状态与 Critical/Major 计数**、**Step 16 业务语义确认结论**、**技术成分验收结论（仅混合单 change：逐项列技术项 + 其验收方式与实际结论）**）
2. 更新 `state.yaml`：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase verify --next-phase ship
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.constitution_valid=<true|false> \
  --set "runtime.verify.constitution_compliance=<pass|violations:<N>|skipped:<reason>>" \
  --set runtime.verify.overall_score=<N> \
  --set runtime.verify.score_level=<high|low> \
  --set runtime.verify.verify_mode=<light|full> \
  --set workflow.verify_mode=<light|full> \
  --set runtime.verify.blocked=false \
  --set runtime.verify.verification_report=openspec/changes/<task_id>/verify-report.md \
  --set runtime.verify.codereview_status=<done|degraded_inline|skipped:off|skipped:no_independent_reviewer> \
  --set runtime.verify.codereview_report=openspec/changes/<task_id>/code-review-report.md \
  --set runtime.verify.build_command=<本次实际执行的构建命令，如 "npm run build"> \
  --set runtime.verify.test_command=<本次实际执行的单测命令，如 "mvn -B test"> \
  --set runtime.verify.test_source=<config|confirmed|corrected> \
  --set runtime.verify.test_result=<passed|failed|no_verification> \
  --set runtime.verify.test_slots=<实际执行的槽位，逗号分隔，如 unit,contract,integration> \
  --set runtime.verify.semantics_review=<confirmed|skipped_by_user>
# scorer_results 用 JSON 字面量一次写入（见 Step 8.3）
# semantics_review=skipped_by_user 时另记 runtime.verify.semantics_skip_reason=<原因>
```

3. 输出：

```
验证阶段完成：
  task_id : <task_id>
  tier      : <current_tier>（complexity=<...> / risk=<...>；复核升档: <risk_escalation_reason|无>）
  mode      : <light|full>
  score     : <overall_score> (<score_level>)
  编译      : <passed|no_verification>（<build_command>）
  测试      : <test_result>（<test_command>；已跑槽位 <test_slots>）
  代码评审  : <done|degraded_inline|skipped:off|skipped:no_independent_reviewer>
  业务语义  : <confirmed|skipped_by_user>
  report    : openspec/changes/<task_id>/verify-report.md
```

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**（`NEXT` 为 manual / auto 取对应一套）输出阶段完成提示。
状态行与「恢复」行取下方值：

```text
[polaris-flow 开发]验证 - 阶段完成，状态已落盘。
恢复：先读 .polaris/metrics/<timestamp>-metrics.json 与 openspec/changes/<task_id>/verify-report.md，再从下一步技能的 Step 0 开始。
```

**硬阻断（不得推进 phase）**：

- `runtime.verify.blocked=true` 且用户未 override
- 存在未解决的 Critical / Major
- **存在未归因的红**（`7.2` 三段判读未结清）
- **Step 4 编译闸门未通过**，或已探到 `build` 槽但命令非零退出且未处置
- `./policies/test-execution.md` 三级分叉第 1 级命中（探测不到测试入口）且 `verify_mode=full`
- `runtime.verify.semantics_review` 未写入（Step 16 未处理，含未留原因的静默跳过）
- metrics 文件未写入
- 验证报告未落盘
- Step 15 回报 `blocked`（独立代码评审被阻断），或存在未处理的代码评审 Critical；或 `15.3` 启用的 SonarQube 门禁未过

---

## 验证失败决策（阻塞点）

验证不通过时**必须**按 `./policies/decision-point.md` 暂停。不得自动调用 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}build`，不得自动把失败标成通过。

暂停时必须列出：

- 失败项
- 严重程度：Critical / Major / Minor / Nit
- 推荐处理方式

**不确定性原则**：无法确定严重程度时，**宁可标轻**（Nit 或 Minor），**禁止**在不确定时标 Critical。仅对构建失败、测试失败、已确认安全问题使用 Critical。

用户选择后：

| 选择 | 动作 |
|------|------|
| 全部修复 | 写 `runtime.verify.status: failed`；调用 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}build` 修复（用户确认后） |
| 逐项处理 | Critical / Major 必须修；Minor / Nit 可接受偏差但须写入报告；存在任一 Critical/Major 时禁止「全部接受」 |
| 接受偏差（仅非 blocking） | 记 overrides.log + 报告；team blocking 场景除外 |

**重试上限**：连续 3 次 verify→build→verify 失败循环后，第 4 次失败时**必须** decision-point 仅两选项：「接受所有偏差并记录」或「继续修复」——代理不得自行选择继续修。

---

## Constitution 注入点 D

- 原则来源：`openspec/memory/constitution.md`（路径以仓库约定为准）
- 详细规则：`policies/constitution-audit.md`
- 输出格式见该 policy；结果进入 metrics 的 `audit.*` 嵌套段与 `runtime.verify.constitution_valid`（执行位置：Step 6.1）

## 退出条件

- 轻量或完整清单通过（无未解决 Critical / Major）
- Step 4 编译闸门已通过（或探不到构建入口并已记 `No-Verification`）
- `runtime.verify.blocked=false`（或已合法 override）
- `.polaris/metrics/<timestamp>-metrics.json`（**顶层**，勿写进 `tasks/<task_id>/`——ship 合回只扫顶层，写错会随 worktree 移除丢失）已写入且含 `task_id`
- `verify-report.md` 存在且 `runtime.verify.verification_report` 指向它
- **测试轨已结清**：所有红已归因（回 build 修掉，或记 `No-Verification`），测试证据链（命令 + 退出码 + 输出摘要 + commit SHA）已落盘
- 代码评审已按 `review_mode` 处理完毕（`runtime.verify.codereview_status` 已写）；`done` 时 `code-review-report.md` 已落盘且**结构符合** `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview` 的 `templates/review-report.md`（★ 行已填）；`15.3` 启用 SonarQube 时其扫描结论与门禁判定已记入该报告
- **Step 16 已处理**：`runtime.verify.semantics_review` ∈ `{confirmed, skipped_by_user}`（跳过时原因已记入 `semantics_skip_reason`）
- `runtime.verify.status=completed`，且 `workflow.phase=ship`

## 上下文压缩恢复

重载：`task_id`、`work_dir`、**`requirement` 节点分级三字段 `complexity_level` / `risk_level` / `current_tier`**、`verify.*`（status / verify_mode / score_level / blocked / build_command / test_command / **test_source** / test_result / test_slots / semantics_review / risk_escalation_reason）、最新 metrics 文件、本 skill 停在哪一步、失败项清单（若有）、`test.*` 配置（`.polaris/config.yaml`，执行期只读）、`policies/response-posture.md`（回复姿态随上下文丢失，必须重读）。
- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 Step 3 命令确认 → 从该回路续；`test.commands.build` / `commands.unit` **有值则直接读、勿重新探测**（否则会把用户否定的答案再探一遍）；「固化到 config / 仅本任务」的去向已选过则不重复问，未选则从去向选择续
- 停在 Step 4 编译闸门 → 重跑闸门命令；**勿从 `workflow.verify_mode` 读强度**（唯一来源是 `runtime.verify.verify_mode`）
- 停在 Step 5 / 6 → 从该步续，勿重复已写入的 metrics（可追加新 timestamp 文件）
- 停在 Step 7 → 勿重复已产生证据的轨；三级分叉的判定看**有无测试结果摘要**，不看退出码记忆
- 停在 `7.2` 红名单确认 → 从决策点续，**勿重跑全量**；`baseline-tests.*` 已在则复用
- 停在 Step 8 → 覆盖率产物已在则直接打分；`overall_score` 已写入 metrics 则勿重算
- 停在 Step 9 → `runtime.verify.verify_mode` 已写则直接用（含升格结果），勿重新启发式；`requirement.risk_level` / `requirement.current_tier` 与 `risk_escalation_reason` 已写则视为**复核已完成**（只升不降，勿重判下调）
- 停在 Step 10 命令确认 → 同 Step 3 的规则（已有 confirmed 值直接读）
- 停在 Step 11–13 → 勿重复已产生证据的轨；「两轨同源」已标记则复用
- 停在 Step 15 → 代码评审报告在则从回报消费续，不在则重派；**勿把 `degraded_inline` 当独立评审**
- 停在 Step 16 → 从人工确认续；`runtime.verify.semantics_review` 未写即视为**未处理**（不得因「上次好像确认过」而放行）
- 停在失败决策 → 从决策点续，勿重跑已通过的检查项（除非用户要求全量重跑）
- 勿重新跑 build apply；勿进入 ship 直到出口校验通过