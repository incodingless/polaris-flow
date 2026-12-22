---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}verify
description: "验证 build 产出并落盘测试证据：编译检查、需求验收、合规审计、单元/集成/契约测试、覆盖率与代码评审、人工确认。当用户要求验证实现、跑测试、验收、审计实施产出、落盘测试证据时使用。不要用于：写代码（走 build）、交付与归档（走 ship）。"
version: 0.17
---

# Polaris 工作流 - 阶段：验证（verify）

<HARD-GATE>
本 skill **仅**负责：在 **build 已完成** 的前提下，按「编译闸门 → 意图验收 → 自动检查项 → 按强度分档跑测试 → 收口清单」做实现验证与测试证据落盘，另含 Constitution 合规审计（注入点 D）、scorer 评分、对照 OpenSpec 四件套（+ `detailed-design.md` 若已深化）的实现验证，以及**按 `review_mode` 可选派发独立 subagent 的独立代码评审**（Step 15）与**人工业务语义确认**（Step 16）；通过后推进到 ship。

- **禁止**跳过 5 个 scorer 脚本（脚本缺失见 Step 6 / Step 8 降级；不得假装已跑）
- **禁止**在 team 模式下，scorer / Constitution 形成 blocking 时把 `runtime.verify.blocked=false` 或标记通过
- **禁止**未写入 `.polaris/metrics/<timestamp>-metrics.json` 且未完成出口校验就把 `phase` 推到 ship
- **禁止**未过 Step 4 编译闸门而继续（探不到构建入口时按 `No-Verification` 记，不阻断）
- **禁止**从 `state.yaml` 顶层的 `verify_mode` 读取强度 —— 唯一来源是 `runtime.verify.verify_mode`（顶层那份是默认生成的历史遗留死值）
- **禁止**下调 `risk_level` —— 两轴复核**只升不降**（判据唯一源：`./policies/complexity-review.md`）；确需下调**必须**由用户按 `./policies/decision-point.md` 显式确认后再改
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
| OpenSpec 四件套 | `openspec/changes/<task_id>/`（proposal / design / specs / tasks） |
| 深度设计（只读，`runtime.design.status=skipped` 时不存在） | `openspec/changes/<task_id>/detailed-design.md` |
| 业务档案 | `.polaris/tasks/<task_id>/state.yaml` |
| 验证报告 | `openspec/changes/<task_id>/verify-report.md` |
| 代码评审报告（Step 15，可选） | `openspec/changes/<task_id>/code-review-report.md` |
| 测试证据（Step 7 / 11–13） | `openspec/changes/<task_id>/` 下随验证报告记录：命令 + 退出码 + 输出摘要 + commit SHA |
| 基线红名单快照（Step 7.3，可选） | `openspec/changes/<task_id>/baseline-tests.*` |
| 构建 / 测试执行配置 | `.polaris/config.yaml` 的 `test:` 段（**人工在任务开始前配置**；`test.commands.*` 有值直接用，模板见 `templates/config.example.yaml`） |
| 命令探测脚本 | `$PLUGIN_ROOT/scripts/detect-test-command.mjs`（五槽：`build` / `unit` / `contract` / `integration` / `smoke`） |
| Metrics | `.polaris/metrics/<timestamp>-metrics.json`（顶层） |
| Constitution 规则 | `./policies/constitution-audit.md` |
| workflow 游标 | `.polaris/workflow.yaml`（写入走 `scripts/workflow-entry.mjs`） |

> **链路**：`specify → plan → (design 可选) → tasks → build → **verify** → ship`。
> Step 1–17 **按顺序执行，任一步未完成不得进入下一步**；一道硬闸门（Step 4 的编译闸门）不过即停。
> Step 15（独立代码评审）与 Step 16（人工验证）是内嵌的**子步，不是阶段** —— 不占游标、不写 `phase`。

## Metrics 存储约定

- 目录：`.polaris/metrics/`（**当前工作目录**的 `.polaris/`——若在 worktree 内即 worktree 的 metrics；ship 合回主仓）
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

**排序依据**（冲突时方向优先）：

1. **方向优先** —— 先确认「做的是要的东西」，再确认「做得对」（IEEE 1012：Validation 先于 Verification）。
2. **事实先于策略** —— 编译回答「这个仓库现在能不能跑」，`verify_mode` 回答「这次要验多深」。编译不过即停，**连分流都省掉**。
3. **先机器后人工** —— 代价低、可自动化的先跑完；人工只接机器覆盖不了的**判断性**工作（人工审查超 400 行有效性骤降，研究报告 §2.2 / §5.2）。
4. **机器侧内部按代价与归因递增** —— 零依赖的先跑、需要外部环境的靠后（单元 → 契约 → 集成 → 功能）。**契约测试是静态校验（基于源码 AST / schema），不需要真实环境，故排在需要 DB / 容器的集成之前**。

**边界**：「先机器后人工」**不是**「人工接机器剩下的全部」。机械性残留（环境没起、需手工跑一条命令）走 `No-Verification`，**不占人工注意力**。

### Step 1：接收 `intake` 交接

输出：`[polaris-flow 开发]验证 - 进入 Step 1: 接收 intake 交接`

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`worktree_path` 一并取（空 = 主仓；非空 ⇒ 后续读产物 / 跑命令一律以该 worktree 为仓库根）。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

> **中断续跑**：`runtime.verify.status=in_progress` 时从中断点续跑，**不得**判成「零匹配」。

**入口校验**：**判定规则确定的项由脚本判定**（唯一出处，禁止在提示词里对照表格手核）：

```bash
ENTRY=$(node "$PLUGIN_ROOT/scripts/phase-entry-check.mjs" "$REPO_ROOT" --task-id "$task_id" --phase verify ${worktree_path:+--worktree-path "$worktree_path"})
ENTRY_EXIT=$?
```

stdout 一行 JSON：`repo_root`（**后续读产物 / 跑命令一律以它为仓库根**）/ `state_path` / `mode` / `prev_phase` / `checks[]`（每项 `name` + `ok` + `skipped` 或 `message`）/ `needs_review[]`。

| `ENTRY_EXIT` | 动作 |
|---|---|
| `0` | 脚本项全部通过 |
| `1` | **阻断**：按 `checks[]` 里 `ok=false` 项的 `message` 告知用户并停下。**唯一例外**：`prev_phase_completed` 未通过（`runtime.build.status` 未完成）而用户明示接受续跑时，可继续 |
| `2` | 参数 / state / `workflow.mode` 异常：按 H12 阻断，回报 stderr |

脚本已按**本档序列**判定：

| 检查 | 适用档 | 规则 |
|------|--------|------|
| build 已完成 | 任意档 | `runtime.build.status=completed`（续跑例外见上表） |
| tasks 已勾完 | 任意档 | `openspec/changes/<task_id>/tasks.md` 全部复选框已勾选（含 N.M.k 子步骤）；未勾项的编号在 `message` 里 |
| 四件套 + 深度设计 | **`normal` / `strict`** | `proposal.md` / `design.md` / `tasks.md` 非空，`specs/` 至少一非空文件；`strict` 档另要 `detailed-design.md` 合规（**或 `runtime.design.status=skipped`，此时缺失合法**）。⚠️ `tweak` 档不要求（`skipped`）—— 四件套不在本档序列内 |

> verify 的「四件套 + 深度设计」原文没带档位条件，但 tweak 档同样经过本阶段且没有四件套 —— 按原文 tweak 任务进 verify 必被阻断。脚本按档位判定修正了这一点。

通过后更新 `state.yaml`：`phase: verify`，`runtime.verify.status: in_progress`，`runtime.verify.blocked: false`（本轮重新判定）。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --phase verify
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --set runtime.verify.blocked=false
```
输出：`[polaris-flow 开发]验证: 任务ID=<task_id> ; worktree=<path|main>`

**分级读入**：读 `state.yaml` 顶层的 `complexity_level` / `risk_level` / `current_tier`（`specify` Step 5.4.1 初判值），供 Step 9 复核与 Step 13/14 的触发判定使用。

- 字段缺失（老任务 / 非 specify 入口）→ 按 `standard` 兜底并在报告中标注「无初判，按默认档」
- 本步**只读不判**；复核统一在 Step 9

### Step 2：登记工作区状态（取 commit SHA）

输出：`[polaris-flow 开发]验证 - 进入 Step 2: 登记工作区状态`

build 按约定**不提交**（提交在 ship），所以被验证的是「`HEAD` + 工作区未提交改动」。本步**只登记、不阻断、不提交、不回 build**。**登记由脚本执行**（指纹算法的唯一出处，禁止在提示词里内联副本或手拼 shell）：

```bash
FP_JSON=$(node "$PLUGIN_ROOT/scripts/workspace-fingerprint.mjs" "$REPO_ROOT")
FP_EXIT=$?
```

stdout 为一行 JSON：`repo_root` / `head_sha` / `dirty_count`（已排除 `.polaris/`）/ `worktree_fingerprint`（12 位十六进制；干净或无提交为 null）/ `evidence_sha`。

| 工作区 | `evidence_sha` 记法（脚本已算好，直接采用） |
|---|---|
| `dirty_count` = 0（干净） | `head_sha` |
| `dirty_count` > 0 | `head_sha` + `+dirty:<worktree_fingerprint>` |
| 仓库无提交记录 | `no-commit`；照常继续 |

| `FP_EXIT` | 动作 |
|---|---|
| `0` | 从 `FP_JSON` 取 `evidence_sha` 作为后续证据的 commit SHA |
| `1`（非 git 仓库）/ `2`（路径不存在） | 按 H12 阻断，交用户处理 |

后续 Step 4 / 7 / 11–13 的证据统一写 `evidence_sha`（字段定义见 `./policies/test-execution.md`）。

| 情况 | 动作 |
|------|------|
| 未提交改动属于本 change（实现 / 测试 / tasks / specs / design / detailed-design / 验证产物） | 正常态，登记后继续 |
| 混有与本 change 无关的改动 | 不处置；在报告「工作区状态」段注明文件数，由用户在 ship 提交前决定是否拆分 |

### Step 3：命令获取（模式无关）

输出：`[polaris-flow 开发]验证 - 进入 Step 3: 探测构建/单测命令`

**回路**（探测 → 展示 → 人工确认 → 落盘）：

```
读 config → [有 confirmed 值? 直接用，不再问]
         → 无 → 调用 detect-test-command.mjs 探测 → 展示（含判定依据）→ 人工确认点
              → [确认 | 修正 → 按反馈类型分流] → 落盘 config → 可执行确认
```

**探测由脚本执行**（判定表的唯一可执行实现；本技能不内联副本）：

```bash
for slot in build unit; do
  node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$REPO_ROOT" --slot "$slot"
done
```

stdout 为 `key: value` 行：`framework` / `command` / `evidence`（含 `文件:行`）/ `confidence` / `excluded`（失败时另有 `reason`）。

| 退出码 | 含义 | 本步动作 |
|--------|------|----------|
| `0` | 探测到可用命令 | 展示给用户确认 |
| `1` | 项目无此层验证 | `build` → 记 `No-Verification: 无构建入口`（不阻断）；`unit` → 按 `./policies/test-execution.md` 三级分叉第 1 级处置 |
| `2` | 探测到但不可执行 | 按 `./policies/test-execution.md` 三级分叉第 2 级处置（**不得当作代码缺陷**） |

**单测边界（写死）**：`unit` 槽只执行**单测命令**（`mvn -B test` / `./gradlew test` …）；**不执行**需外部环境的集成测试（`mvn verify` / `*IT.java`）。脚本输出的 `excluded` 即该槽明确排除项。
**构建边界（写死）**：`build` 槽只执行**编译 / 打包**命令（`mvn -B package -DskipTests` / `./gradlew assemble` / `npm run build`）；**不执行**会连带跑测试的 `gradlew build` / `npm test` —— 否则编译闸门就不再是闸门。

**展示**：

```
槽位   : build
框架   : Node (npm)
命令   : npm run build
依据   : package.json:31 命中 scripts.build
置信度 : 高
排除   : test 脚本（编译闸门不跑测试）

槽位   : unit
框架   : Vitest
命令   : npx vitest run
依据   : AGENTS.md:69 命中 Testing 章节（权威来源）
置信度 : 高
排除   : e2e / integration 套件
```

**命令来源优先级（先读后探）**：`test.commands.<slot>` **有值 → 直接用**（记 `runtime.verify.test_source=config`，不探测、不问）；**为空 → 才进探测回路**。config 是任务开始前人工维护的项目配置（H16：执行期只读）。

**人工确认点**：按 `./policies/decision-point.md` 暂停询问：两槽**一次展示、一次确认**，不逐个问。确认时同时让用户选去向（H16 唯一例外口）：

| 去向 | 动作 | 语义 |
|------|------|------|
| **固化到 config** | 写 `.polaris/config.yaml` 的 `test:` 段：`test.commands.<slot>` + `test.source=confirmed\|corrected` + `test.confirmed_at`；**worktree 模式写主仓**的 config.yaml（路径取 state `worktree.origin_repo`），本 worktree 不落副本——coding 链路唯一的跨仓写 | 用户批准把本次命令固化为项目配置，后续任务直接复用 |
| **仅本任务生效** | 只写 state：`runtime.verify.build_command` / `test_command` + `runtime.verify.test_source=confirmed\|corrected`，config 保持不变 | 本次验证用完即弃，项目配置不动 |

**修正按反馈类型分流**（不得一律重探）：

| 人工反馈 | 例 | 处置 |
|----------|-----|------|
| **明确命令** | 「就跑 `npm run test:unit`」 | **不再探测** → 校验后采用。再探测会让系统猜测**覆盖**人的明确指令 |
| **线索 / 纠错** | 「这是 monorepo」「包管理器用 pnpm」 | **必须重探**（人给的是不完整信息，系统负责落实到命令） |

**收敛条件**：重探 ≤ **2 轮**；超限则请人工直接给命令，或记 `No-Verification`。不得伪造选项。

**落盘**：按上方确认点的去向二选一——「固化到 config」写 `.polaris/config.yaml` 的 `test:` 段（`test.commands.<slot>` + `test.source: probed|confirmed|corrected` + `test.confirmed_at`；worktree 模式写主仓）；「仅本任务生效」只写 state（`runtime.verify.build_command` / `test_command` / `test_source`）。两条路都**必须**写 `runtime.verify.build_command` / `test_command`（本次实际执行的命令）。

**可执行确认 4 项**：

1. 命令在 PATH —— 脚本已判（不通过即退出码 `2`）
2. 脚本 / target 存在 —— `npm pkg get scripts.test` 非 null；`make -n test` 不报错
3. **不是 watch 模式** —— 执行时**统一加 `CI=true` 前缀**（见 `./policies/test-execution.md`）
4. 环境依赖 —— **探测不出来**，只能首跑暴露 → 按三级分叉第 2 级处置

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

**无条件执行，检查清单**：

| # | 内容 |
|---|------|
| 1 | 实现符合高层 `openspec/changes/<task_id>/design.md` |
| 2 | 实现符合 `openspec/changes/<task_id>/detailed-design.md`（**仅 `runtime.design.status=completed` 时检查**） |
| 3 | 能力规格场景可追溯通过（或明确记录未自动化项与手工结论） |
| 4 | `proposal.md` 目标已满足 |
| 5 | specs / detailed-design（若有）无未记录矛盾（Build 中改过 spec 的，detailed-design 须有对应记录） |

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

**一次执行、三段判读**（不跑两遍）。**a / b 段（增量轨 / 存量轨红名单归因）只作用于单元轨**：红名单是单元级概念，挂到功能测试上无意义。**c 段（测试削弱检测）跨全轨生效**——改松判卷标准骗绿灯不只发生在单元测试，契约 / 集成 / 功能轨的测试文件改动同样受 c 段约束。

| 判读段 | 规则 |
|--------|------|
| a **增量轨** | 本次新写的测试有红 → **回 build**（**本次新增的测试必须绿**，属 build 的欠账）。**不比对红名单** |
| b **存量轨** | 红且**不在**红名单 → 回 build（**回归**）；红且**在**红名单 → 记 `No-Verification: 历史欠债` 放行 |
| c **测试削弱检测** | 测试文件的**删 / 禁 / 注释断言** 与 **改断言 / 改测试数据** 两类削弱性改动，判据见下方「测试削弱检测」 |

报告须写清：新增 N / 修改 M / **删除必须为 0**（或逐条显式声明理由）—— 否则「全绿」报告对删测试 / 加 skip 完全无感。

**测试削弱检测（c 段，跨全轨）**——防「改松判卷标准骗绿灯」：看本次 diff 中**测试文件**的改动，按方向性判读。

| 削弱模式 | 检测信号 | 判定 |
|----------|----------|------|
| 删测试 | 测试文件 / 用例被删 | 默认 **Critical**，除非能证明「覆盖代码本次也一起删了」（对照实现 diff） |
| 禁用测试 | 加 `@skip` / `xfail` / `.only` / `disabled` | 默认 **Critical** |
| 注释断言 | `assert*` 行被注释 | 默认 **Critical** |
| 改断言变宽松 | `assertEqual(a,b)` → `assertNotNull(a)` 等「精确值 / 相等」变「非空 / 存在 / 类型」 | 列清单交人工确认 |
| 改期望值匹配 bug | 期望值改成错误实现的输出，且实现 diff 无对应语义变更 | 列清单交人工确认 |
| 改测试数据 | fixture / 输入被改，使原覆盖的分支不再触发 | 列清单交人工确认 |

判读口诀：判据是**「更容易过」**，不是「改了测试」。断言**变严**（补边界 / 精确化）= 补强放行；**变松** = 可疑。删 / 禁用 / 注释默认 Critical；改断言 / 改数据默认**列清单交人工确认**（Step 16 或验证失败决策），不直接拍 Critical——防误杀 spec 变更导致的合理改断言。

**基线红名单**＝本次改动开始之前（base commit）本来就失败的测试清单，唯一作用是**归因** —— **默认走 A（全绿才放行）**，红名单为可选逃生门：

| 序 | 来源 | 成本 | 前提 |
|----|------|------|------|
| 1 | 项目提供的命令 / CI artifact（`test.baseline.command` / `test.baseline.file`） | 零 | 需项目提供 |
| 2 | **人工确认一次** → 落盘快照，绑定本 change | 低（一次性） | 无 |
| 3 | 跑 base commit（临时 worktree + 可能重装依赖） | **分钟级重操作** | base SHA 可得 |
| 4 | 降级 **A（全绿）** + 报告显式标注 | 零 | 兜底 |

**人工确认的交互形态**（复用「探测 → 展示 → 确认 → 落盘」回路）：

1. 单元轨跑完 → 有红 → 无基线可用
2. **先按影响面启发式预填**：失败的测试所覆盖的代码**是否落在本次 diff 内**？命中 → 倾向「本次回归」；未命中 → 倾向「历史欠债」。**预填而非空白**
3. 展示「红列表 + 预判」+ 三选项（[A] 预判正确 · [B] 修正 · [C] 全部按严格处理）→ 人工勾选
4. 落盘 `openspec/changes/<task_id>/baseline-tests.*`（**绑定本 change 的一次性快照**）

**三条防滥用**：

- **「不确定」默认按严格处理**（当作回归）—— 防随手全选放行真回归
- **每个 change 只问一次**，落盘后复用，不再重复问
- **新增测试红了不问** —— 新测试本来就该绿，直接回 build

**实现细节**：

- 粒度取**用例级**，不取文件级
- 采集时机：**verify 首次执行时采集一次、落盘缓存**，后续复用，不每次重跑 base
- ⚠️ **polaris 未记录 base commit**（`state.yaml` 的 `worktree` 段无 `base_commit`）→ 第 3 序需用 git 推导（`merge-base(<worktree.branch>, 主仓库当前分支)` 或 `@{upstream}`），**推导可行但脆弱** —— 这正是把人工确认（第 2 序）排在它前面的理由

### Step 8：覆盖率打分 + 强度补强

输出：`[polaris-flow 开发]验证 - 进入 Step 8: 覆盖率打分 + 强度补强`

#### 8.1 覆盖率打分

```bash
node "$PLUGIN_ROOT/scorers/test-coverage-scorer.mjs"
```

**覆盖率产物缺失**（项目的单测命令没开覆盖率）：记 `reason: 无覆盖率产物`，该维按缺失写入报告 —— **不得伪造分数**，也**不为它改项目的单测命令**（开不开覆盖率是项目侧决定）。

#### 8.2 聚合写入 metrics（脚本执行，禁止手拼 JSON / 手算加权）

**聚合与落盘由一个脚本一次完成**（唯一出处，本技能不内联副本）：脚本自行依次运行 5 个 scorer（Step 6.2 的 4 个 + 本步 8.1 的 `test-coverage`，cwd = 仓库根）、按 `scorer.weights` 加权、写 `.polaris/metrics/<UTC 时间戳>-metrics.json`（每次新文件，不覆盖历史）：

```bash
AGG=$(node "$PLUGIN_ROOT/scripts/metrics-aggregate.mjs" "$REPO_ROOT" \
  --task-id "$task_id" \
  --audit-violations <Step 6.1 的 violations> \
  --audit-total <Step 6.1 的 total_checks，无明确分母填 1>)
AGG_EXIT=$?
```

- stdout 一行 JSON：`metrics_path` / `timestamp` / `task_id` / `mode`（`solo|team`，取 config `kind`）/ `overall_score` / `score_level`（`high|low`）/ `blocked`（team 且 low 时 true）/ `scorers[]`（规范名：`audit-violation-rate` / `constitution-violation-count` / `test-coverage` / `complexity` / `doc-sync`，各含 `score` / `reason`）/ `missing_scorers` / `warnings`
- `audit.violations` / `audit.total_checks` 来自 **Step 6.1** Constitution 审计，由本技能经参数传入

| `AGG_EXIT` | 动作 |
|---|---|
| `0` | 从 `AGG` 取 `overall_score` / `score_level` / `scorers[]`，进 8.3 写 state |
| `1`（scorer 缺失或执行失败） | **不得伪造分数**。decision-point：A 阻断并提示补齐 scorers / B 用户接受「scorer 跳过」且仅当 mode≠team blocking 策略要求时方可继续（team + 强制 scorer 时只允许 A）；选 B → 加 `--allow-missing` 重跑（缺失项不参与 overall，`missing_scorers` 留痕） |

#### 8.3 写入 state（值一律取自脚本输出，不得自算）

加权公式与权重规则（缺失 1.0 / 负权重按 1.0 并告警 / 0 不参与 / Σw=0 → 0）已由脚本实现，本技能不再复述与手算。写入（走脚本；`scorer_results` 用脚本输出的 `scorers[]` JSON 字面量一次写入）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.overall_score=<AGG 的 overall_score> \
  --set 'runtime.verify.scorer_results=<AGG 的 scorers[] JSON 字面量>'
```

#### 8.4 得分等级（脚本已判定，本步只消费与落盘）

`score_level` 已在 8.2 由脚本算出（solo 阈值 `thresholds.solo.warn_below` 缺省 60；team 阈值 `thresholds.team.block_below` 缺省 70），本步**不得重判**：

- **solo**：低分仅告警，可继续验证（完整验证倾向）
- **team**：低分（`blocked=true`）→ `runtime.verify.blocked: true`，需用户 override（记 overrides.log）后才可继续；未 override 禁止出口通过

写入（走脚本）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.score_level=<AGG 的 score_level>
```

**本步只产出 `score_level`** —— 「规模小但得分低 → 升格」的判定在 Step 9 消费它（不在此处改模式）。

> ⚠️ **`mode` 的来源是 `.polaris/config.yaml` 的 `kind`**（取值 `solo | team`），**不是** `state.yaml` 的 `mode`（取值 `sdd|tweak|normal|bugfix|strict`，**永不等于 `solo`**）—— 按它读会永远走 team 分支。

### Step 9：确定 `verify_mode`

输出：`[polaris-flow 开发]验证 - 进入 Step 9: 确定验证模式`

**强度的唯一出口**（输入 = 规模启发式 + `score_level` + 风险轴复核，见下）—— 影响面：Step 10 探哪些槽位 / Step 13 是否跑功能测试 / `no_framework_policy` 的处置 / Step 14 选哪份收口清单。一处定、后面全用。

**启发式基础档**（满足任一 → `full`，否则 `light`）。**三项信号由脚本计数，禁止手工数**：

```bash
# $REPO_ROOT = worktree 模式即 worktree 根；base-ref 取 detailed-design.md / plan 头信息（若有）
SIG=$(node "$PLUGIN_ROOT/scripts/verify-signals.mjs" "$REPO_ROOT" \
  --tasks "$REPO_ROOT/openspec/changes/$task_id/tasks.md" \
  --specs-dir "$REPO_ROOT/openspec/changes/$task_id/specs" \
  --base <base-ref，可省>)
SIG_EXIT=$?
```

stdout 一行 JSON：`tasks_count`（顶层任务合计，含 Documentation Sync）/ `tasks_unchecked` / `spec_capabilities`（specs/ 下含非空文件的 capability 目录数，目录缺失 = 0）/ `changed_files` / `changed_files_source`（`working_tree`=工作区口径 | `base_range`=提交区间口径）/ `base_ref`。

| 信号 | 阈值 | 取值 |
|------|------|------|
| `tasks.md` 任务条数 | > 3 | `SIG.tasks_count` |
| delta / specs 下 capability 目录数 | > 1 | `SIG.spec_capabilities` |
| 相对 base 的变更文件数 | > 8 | `SIG.changed_files` |

- `SIG_EXIT=0` → 按上表判定；`SIG_EXIT=1`（tasks.md 不可读）→ 阻断，按 H12 处理
- **变更文件数口径**：任务均已提交导致工作区 diff 低估时，传 `--base <ref>` 走提交区间口径（`<base>...HEAD` ∪ 工作区改动）；base-ref 未知则按缺省工作区口径（build 按约定不提交，未提交改动即全量 delta）。脚本输出 `changed_files_source` 标明实际口径，报告里注明

**强度补强（一）—— 消费 Step 8 的 `score_level`**：

| 基础档（规模启发式） | `score_level` | 最终 `verify_mode` |
|---|---|---|
| 未命中（小改动 → `light`） | `low` | **`full`**（升格） |
| 未命中（小改动 → `light`） | `high` | `light` |
| 命中 → `full` | 任意 | `full` |

**两轴复核（两段式的第二段）—— 只升不降**

用 build 以来的 diff 复核**深度轴 + 风险**：按 `./policies/complexity-review.md` §二~§四执行（深度轴用 diff 判、风险一票语义判断、glob 兜底沿用 `risk-signals.md` §3）。
取 `risk_level' = max(Step 1 读入的 risk_level, 本次复核值)` —— **只升不降**（下调须用户按 `./policies/decision-point.md` 显式确认）。`complexity_level` 本步**不重判**（实现侧不改需求幅度）。

**强度补强（二）—— 消费复核后的 `risk_level'`**：

| `risk_level'` | 最终 `verify_mode` |
|---|---|
| `critical` | **`full`**（一票覆盖基础档） |
| `standard` / `trivial` | 沿用「补强（一）」的结果 |

> 必须在此处定格：Step 10 要按**最终**模式决定探不探 `smoke` 槽。

**写回**（这一处定、后面全用）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.verify.verify_mode=<light|full> \
  --set verify_mode=<light|full> \
  --set risk_level=<risk_level'> \
  --set current_tier=<max(complexity_level, risk_level')> \
  --set runtime.verify.risk_escalation_reason=<上调时记命中的深度档 / 风险项 / glob 片段；未上调留空> \
  --set 'workflow.signals=["<复核命中的深度档 / 风险项>",...]'
```

- `runtime.verify.verify_mode` —— **强度的唯一读取来源**；顶层 `verify_mode` 为全局快照，两者**成对写入**（本步定档 / Step 17 落盘，均须同步）
- `risk_level` / `current_tier` —— 复核后的最终档，Step 13 / 14 直接消费
- `workflow.signals` —— 复核命中的深度档 / 风险项 / glob 片段（JSON 数组字面量；无命中写 `[]`），**覆盖** specify 5.4.1 的初判值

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
  node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$REPO_ROOT" --slot "$slot"
done
[ "$verify_mode" = "full" ] && node "$PLUGIN_ROOT/scripts/detect-test-command.mjs" --repo-root "$REPO_ROOT" --slot smoke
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

**性质**：**静态契约校验**（基于源码 AST / schema 的一致性验证），不是运行时断言 —— 故**不需要真实环境**，排在需要 DB / 容器的集成之前。

**验什么**：接口契约 —— 函数签名 / 请求响应结构 与 OpenAPI Schema / Protobuf / Pact 契约文件是否一致；字段增删、类型变更、必填性变化。`requirement_type=technical` 时，契约 = 对外公开 API 的签名 / 返回 / 错误语义 / 不变量（不必是 OpenAPI / Pact 文件，库 / 组件的 public API 即契约源），验的是「实现与 plan 锁定的契约 spec 是否一致」。

**兼容性（`requirement_type=technical` 或含技术成分的混合单 change）**：改对外 API 签名 / 破坏性变更时，验证下游消费方（现有调用点）替换后无回归——`grep` 全部消费方引用点，逐一确认调用与新契约一致；消费方在同一仓则跑其测试，跨仓则记 `No-Verification: 消费方跨仓` 并在报告标明需消费方侧回归。

> **混合单 change（`requirement_type=business` + 技术成分）的分派口径**：技术成分的清单与验收方式，**唯一来源 = `intention.md` §任务范围 →「拆分决策」节**（`性质成分` 行列出技术项，`技术项验收方式` 行给出指标 / 结构等价 / 实体+消费方）。按该节逐项验收，**不得**因为任务级 `requirement_type=business` 就整段跳过 —— 那正是 S6 拆分预检与 §6 记录要防的「技术项被业务场景当作验收证据」。

**触发**：Step 10 探到 `contract` 槽。

**执行与判读**：共用规则见 `./policies/test-execution.md`；本轨**不做三段判读的 a / b 段、不比对红名单**（红名单归因是单元轨专属），只做三分；**c 段测试削弱检测仍生效**——本轨测试文件的删 / 禁 / 改松断言同样按 Step 7.2 判读：

| 结果 | 处置 |
|------|------|
| 通过（有结果摘要） | 记证据，进 Step 12 |
| **未通过**（有结果摘要） | 回 build（契约不一致是代码缺陷） |
| 探不到槽位 / 无结果摘要 | 记 `No-Verification: 有契约源无测试入口`，**不阻断** |

**不新增重型工具**：技能不引入契约测试框架，只用项目自己的入口（探测脚本「注 3」：只认显式声明，不做工具依赖推断）。**有契约源但无测试入口**时记 `No-Verification` 并写明，不替项目臆造命令。

### Step 12：集成测试

输出：`[polaris-flow 开发]验证 - 进入 Step 12: 集成测试`

**性质**：验**接缝** —— 模块之间的接口、数据流、事务边界、序列化。可以完全不涉及业务流程。

**触发**：改动**跨模块边界 / DAO / 外部接口** 。

**执行与判读**：共用规则见 `./policies/test-execution.md`；判读同 Step 11 的三分（通过 / 未通过回 build / 无摘要记 `No-Verification`）。本轨**不做**三段判读的 a / b 段与红名单比对；**c 段测试削弱检测仍生效**（同 Step 11）。

**需 DB / 容器**：环境由项目负责 —— 技能只调用「一条命令跑通、自带环境准备」的项目入口。

### Step 13：功能测试（主干功能 / E2E / 冒烟）

输出：`[polaris-flow 开发]验证 - 进入 Step 13: 功能测试`

**性质**：验**链路** —— 从入口到出口的整条业务链路跑通（库存扣了没、消息发了没、落库对不对）。

> **与集成测试不是同一件事**：集成验**接缝**（2–3 个组件之间），功能验**链路**（入口到出口）；集成可以完全不涉及业务流程。
> **判定归属的简易规则**：断言「响应字段 / 状态码 / SQL 结果」→ 集成；断言「业务后置状态」→ 功能。

**触发**（满足任一）：

- `verify_mode=full` **且** `smoke` 槽存在
- `risk_level=critical`（风险轴闸门）—— 即便 `verify_mode` 被人工覆盖为 `light`，高危变更仍强制探并跑功能轨

两者皆不满足 → 不探不跑。

**执行与判读**：共用规则见 `./policies/test-execution.md`；判读同 Step 11 的三分。

**运行态新鲜度（前置，防「测了旧服务」）**：本步命令若连接一个**已在运行**的服务（而非自己起服务），先校对运行实例与最新代码是否一致——有项目脚本则调脚本，无则至少对比「运行实例启动时间」与「最近构建产物 / 代码变更时间」。STALE → 提示重启后再跑，不得拿旧服务结果当新代码已生效；命令自己起服务 → 本前置自动 PASS。

**深度点击（防「只 goto 顶层路由」）**：E2E 用例不只 `goto` 末端 URL——对每条被测链路，按 spec 用户故事**真实点击**走完入口页 → 子页 → 子交互；每到一个子页验证：主体内容渲染（非空白壳）+ 该页触发的**所有**接口非 4xx/5xx + 至少点一个交互元素。子页空白或任一子接口 4xx/5xx → 功能轨未通过，不允许「看起来还在」就放过。

**真实服务实物（涉真实外部服务时）**：feature 涉真实外部服务时，功能测试不能只跑 mock/fixture——必须至少跑 **1 次真实调用**拿可审查证据（runId / traceId / response 片段）。本地凭证可加载却只跑 mock 直接收官 → 记 `No-Verification: 真实服务未验证`（`full` 下阻断）；凭证确实不存在才可豁免（显式验证 + 记原因）。真实走查后 `grep` 本 feature 的 mock 标识应 0 命中，命中即代表仍走了 mock。

**两轨同源时只跑一次**：若 Step 10 探测到 `integration` 与 `smoke` 是**同一条命令** → 本步不重复执行，复用集成轨的结果并在报告标「两轨同源」。

> **缺口已闭合**（原「小改动碰高危路径两头落空」）：风险轴由 Step 9 复核，`risk_level=critical` 时一票强制 `full`（见 Step 9「补强（二）」），本步的第二个触发条件再兜一层人工覆盖的例外。复核判据唯一源：`./policies/complexity-review.md`。

### Step 14：收口清单

输出：`[polaris-flow 开发]验证 - 进入 Step 14: 收口清单`

按 Step 9 的结果选择清单（自上而下取首个命中）：

| 条件 | 清单 |
|------|------|
| `risk_level=critical` | `14.2` 完整清单（**7 项**）—— 风险轴闸门，优先于 `verify_mode`（人工覆盖为 `light` 时仍成立） |
| `verify_mode=light` | `14.1` 轻量清单（**6 项**） |
| `verify_mode=full` | `14.2` 完整清单（**7 项**） |

#### 14.1 轻量验证（6 项）

1. `tasks.md` 全部 `[x]`
2. 改动文件与 tasks 描述一致（`git diff --stat` / cached / `<base-ref>...HEAD` 对照）
3. 编译 / 构建通过 —— **结论见 Step 4**，此处不重复展开
4. 测试执行与判读 —— **结论见 Step 7 / 11 / 12 / 13**，此处不重复展开命令获取与判读规则（口径唯一出处是那几步）
5. 无明显安全问题（无硬编码密钥、无新增 unsafe）
6. 代码审查 —— **结论见 Step 15**。本项 = 「Step 15 已按 `review_mode` 处理完毕」，**不在此重复展开范围与降级**（口径唯一出处是 Step 15）

**与 build 去重**：build Step 4 已审过且未再改动的 diff，本步聚焦「是否符合 spec/tasks」与「build 之后新增改动」，不整份重审。

**跳过项**（轻量不做）：spec scenario 全覆盖、detailed-design 深度比对、纯 style 一致性、delta 与设计漂移检测。

**通过**：6 项全 OK，无 Critical / Major。
**不通过** → [验证失败决策](#验证失败决策阻塞点)。

报告：简表 6 项 + PASS/FAIL，写入 `verify-report.md`（先确保 `openspec/changes/<task_id>/` 存在）。

#### 14.2 完整验证（7 项）

若宿主提供 `openspec-verify-change`（或等价 OpenSpec 验证 skill）→ **必须**加载并按其指引执行；不可用则按下列清单内联验证（不得假装已加载）。

检查项：

1. `tasks.md` 全部 `[x]`
2. 实现符合高层 `openspec/changes/<task_id>/design.md` —— **结论见 Step 5**，此处不重复展开
3. 实现符合 `openspec/changes/<task_id>/detailed-design.md`（**仅 `runtime.design.status=completed` 时检查；`skipped` 时跳过本项**）—— **结论见 Step 5**，此处不重复展开
4. 能力规格场景可追溯通过（或明确记录未自动化项与手工结论）—— **结论见 Step 5**，此处不重复展开
5. `proposal.md` 目标已满足 —— **结论见 Step 5**，此处不重复展开
6. specs / detailed-design（若有）无未记录矛盾（Build 中改过 spec 的，detailed-design 须有对应记录）—— **结论见 Step 5**，此处不重复展开
7. `detailed-design.md` 可定位且与当前 change 相关（**仅 `runtime.design.status=completed` 时检查**）

> **本 7 项是 verify 自身的检查表**：`polaris{{SKN_SPR}}coding{{SKN_SPR}}normal` 与 `polaris{{SKN_SPR}}coding{{SKN_SPR}}tweak` 的 `policies/exit-check.md` 各自维护**自己的六项检查表（C1–C6）**，与本表相互独立 —— 改本表项数**不会**牵动它们。#2–#6 的结论见 Step 5。
> **本 7 项之外**：编译见 Step 4（模式无关）、安全见 `14.1` #5、测试见 Step 11–13、代码评审见 Step 15。

**不通过** → [验证失败决策](#验证失败决策阻塞点)。

**规格漂移（检查项 6；判定见 Step 5）** — decision-point 单选，不得自动选：

| 选项 | 动作 |
|------|------|
| A | 在 `detailed-design.md` 追加 `## Implementation Divergence` 记录原因（本阶段允许产物；Step 2 只登记工作区状态，追加文件不构成失败）；**`runtime.design.status=skipped` 时无此文件，改为在 `verify-report.md` 记录偏差** |
| B | 用户确认后回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}build`（或回 design/tasks，由用户选），更新设计与 specs |
| C | 确认偏差可接受，继续；报告中记录接受原因与影响 |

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

**为什么在这里问**：subagent 是**非交互**的（H13），问不出用户；扫描又会写目标仓构建产物（`mvn sonar:sonar` 写 `target/`、`sonar-scanner` 写 `.scannerwork/`），不该让「只读评审者」自行决定跑不跑。因此**决策由主代理在派发前完成**，结论作为 flag 随 `constraints` 下传，由执行者在报告内一并给出扫描结果与门禁判定。

**决策点**（按 `./policies/decision-point.md` 暂停，不得自动选）：

| 序 | 问题 | 选项 |
|---|---|---|
| 1 | 本次代码评审是否追加 SonarQube 扫描？ | A **不启用**（默认）→ 跳过，报告记「SonarQube 未执行（用户跳过）」/ B 启用 |
| 2 | （仅选 B 追问）门禁规则 | A 质量门禁 FAILED（**默认**）/ B 存在 Blocker/Critical 问题 / C 仅新增问题 / D 仅记录，不改结论 |

> 门禁规则的**语义与默认值以 `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview` 的 Step 3「决策点 2/2」为唯一出处**——本步只传名、不复制定义；该处默认值变更时此处随之生效。

**选 B 时**在下游注入 `constraints`：

```yaml
sonarqube: { enabled: true, gate_rule: "<quality_gate | blocker_critical | new_only | record_only>" }
```

并附执行口径**指针**（不复制）：通道探测顺序（`mvn -B sonar:sonar` → `./gradlew sonar` → `sonar-scanner`）、凭据读取（`SONAR_TOKEN` 缺失即该通道不可用；地址读 `SONAR_HOST_URL` 或既有 `sonar.host.url`，**不索要 token 明文、不新增配置文件**）、范围收窄（`-Dsonar.inclusions=` 对齐 `15.2` 的变更文件清单，**不整仓全扫**）、结果读取（`/api/qualitygates/project_status` + `/api/issues/search`）——全部按该技能 **Step 3**。

**副作用留痕**：扫描产生构建产物。执行者仍**不得修改任何源码或被审文件**；产物须在报告记一行（路径 + 是否已被 `.gitignore` 忽略），未被忽略的进 `verify-report.md` 的审查覆盖，本步不清理。

**三项都探不到**（缺命令 / 缺 token / 缺服务端地址）→ 按 `decision-point.md` 的停止条件报阻塞原因与恢复条件；**不得伪造扫描结果，也不得把 `scripts/analyze.*` 的结论冒名为 SonarQube 结论**。

**何时不问**：`15.1` 判定宿主无独立裁判能力、直接进入「降级决策」时，本子步随之跳过——降级路径不叠加外部扫描，保持最简。

#### 15.4 派独立 subagent

**工作区根**：记 `$WORK_ROOT` = `$WORK_DIRS` 按 task_id 查得的实值（SessionStart 注入的 JSON map，首选 state.yaml `work_dir`；查不到 → intake 交接 `worktree_path` 非空取 worktree 根，否则主仓根）。本步 materials 与 `output_path` 中的 openspec 路径一律按 subagent-dispatch「路径锚定规则」**类 B** 锚定到 `$WORK_ROOT`（每项为可直接读取的最终绝对路径，subagent 端不做任何拼接），并在 `task_description` 中带 `workDir: <$WORK_ROOT 实值>`。

调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch`，传入：

| 参数 | 值 |
|------|-----|
| `platform` | 宿主平台 id |
| `agent` | `15.1` 结果（`null` = 宿主默认 subagent） |
| `task_spec.task_type` | `code_review` |
| `task_spec.task_description` | 对本次变更的 diff 做独立代码评审，找缺陷不找风格偏好；含 `workDir: <$WORK_ROOT 实值>` 行（按 task_id 从 `$WORK_DIRS` 查表填充） |
| `task_spec.materials` | diff 内容 / 变更文件清单 / `$WORK_ROOT/openspec/changes/<task_id>/tasks.md` / `$WORK_ROOT/openspec/changes/<task_id>/specs/` 验收场景 / `$WORK_ROOT/openspec/changes/<task_id>/detailed-design.md`（若存在；均类 B 锚定为最终绝对路径） |
| `task_spec.constraints.output_path` | `$WORK_ROOT/openspec/changes/<task_id>/code-review-report.md` |
| `task_spec.constraints` | 见下方「评审判据」与「硬约束」 |
| `task_spec.language` | 跟随主会话 |

**评审判据（本步唯一出处）**：

1. **正确性 + 边界** —— 逻辑错误；`null` / 空 / 0 / 极大值 / off-by-one / 溢出；异常路径与错误处理
2. **安全** —— 注入（SQL / OS 命令）、越权、硬编码密钥、新增 `unsafe` / 关闭校验
3. **规格一致性** —— 实现是否覆盖 `specs` 验收场景与 `tasks.md` 描述；是否有 tasks 范围外的改动
4. **AI 幻觉模式** —— 幽灵导入（引用不存在的模块 / 符号）、缺失 `await`、永真 / 永假分支、重复条件、空 `catch`
5. **副作用与全局状态** —— 未声明的 I/O、隐式全局写入、跨模块的隐式耦合
6. **模块边界**（`scope.yaml` 存在时）—— in_scope 改动是否新增对 out_of_scope 的引用（判据见 `./policies/boundary-scope.md`）

> 需要更深的清单（Java/Spring 专项、OWASP 安全、代码异味）时，由 subagent 加载 `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview` 的 `references/`（清单与 rubric）；**报告结构同样按该技能的 `templates/review-report.md`（唯一源，本节不复制其字段清单）**；**SonarQube 扫描的实现在该技能的 `SKILL.md` Step 3**（`references/` 不含实现），开关与门禁规则由 `15.3` 传入。均**不在此复制**。上述技能内文档为**类 A** 路径：恒锚主仓根技能安装根，不随 worktree。

**写进 `constraints` 的硬约束**：

- 严重度只用 **Critical / Major / Minor / Nit**（rubric 口径，源头见 `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview` 的 `references/review-rubric.md` §严重级别定义）
- **每条发现必须带 `文件:行`**（自报告不是证据）；给不出定位的观察进「证据不足」，不写成缺陷
- **禁止修改任何源码与被审文件**；只输出报告（`15.3` 选 B 时允许扫描产生构建产物，按 `15.3` 留痕）
- **报告按 `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview` 的 `templates/review-report.md` 输出**（结构、字段、分级详略一律以该模板为唯一源）；模板中标注 **★ 的两行在本步必须填**：`评审标识`＝`task_id`、`执行者`＝`独立 subagent`，且「审查范围」行须写 base-ref 与变更文件数；`15.3` 选 B 时另在模板 §3「静态扫描门禁」节给出扫描结果与门禁判定
- 未覆盖的检查项（若有）写进模板「审查概览 · 审查覆盖」的未下结论项，**不写成缺陷**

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
| `skipped:off` | Step 1 已判 `review_mode=off` | 无需处理 |
| `skipped:no_independent_reviewer` | 降级决策选 B（跳过） | 记入报告，非 blocking |
| `blocked` | 存在未解决的 Critical，或启用的 SonarQube 门禁未过 | **阻断** → [验证失败决策](#验证失败决策阻塞点) |

**降级决策（无独立裁判能力时）** —— 触发：`PLATFORM_DEGRADATION=inline|unsupported`、`15.1` 后宿主无可用 subagent、或派发返回 `unsupported`。

**必须**按 `./policies/decision-point.md` 暂停，不得自动选：

| 选项 | 动作 | 记录 |
|------|------|------|
| **A. 降级同会话自审** | 主代理按 `15.4` 的评审判据逐项自审 | 模板 ★ 行 `执行者` 写「**降级 · 非独立裁判**」；`independent: false`，供 retro 识别 |
| **B. 跳过本次代码评审** | 不产出报告 | 记 `skipped:no_independent_reviewer`，在 `verify-report.md` 与 state 留痕 |
| **C. 阻断回 build** | 停止，报阻塞原因与恢复条件 | 不得伪造「已评审」 |

- **禁止**默认选 A（A 是降级不是等价物）
- **禁止**把 A 的结果描述成独立评审
- 用户选 B 时**不阻断**（本步可选）；但 `14.1` #6 / `14.2` 与 Step 17 的出口校验须能读到该跳过状态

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

**人只判一件事**：*AI 是否正确理解了业务术语，实现是否符合业务规则的真实意图*。

典型误读三类：

| 误读类型 | 例 |
|----------|-----|
| **作用域错** | 本客群 / 本租户的校验用到了别处的数据（券商跨客群额度复用案例） |
| **口径错** | 「逾期」的起算点、「金额」含税与否、「有效期」是否含当天 |
| **同名不同义** | 代码里的 `User` / `Account` 与需求文档里的同名术语不是一回事 |

**聚焦边界**：**不做机械性检查** —— 不让人跑命令、对行号、查格式、核编译（那些属 Step 4 / 7 / 14；环境类问题走三级分叉第 2 级）。

**人工审核签收（回读 tasks.md 头部「人工验证节点」清单；人工验证只在本步做）**：先机器、后人工 —— 编译 / 测试 / 独立评审都过了才请人看实物。tasks Step 5.5 布的 HV 点，须在本步逐项闭环：

- 读 `openspec/changes/<task_id>/tasks.md` 头部「人工验证节点」清单。
- 清单为「无」/ 空（纯内部重构）→ 跳过，无动作。
- 清单非空 → **先由 AI 拿证据**：涉用户可见 UI 的，用浏览器打开 HV 对应页面、按验证动作走一遍，**截图 ≥ 2 张**存证（关键字段有内容不空白、数据与接口 response 一致）；涉真实外部服务的，复用 Step 13 的真实调用证据。拿不到实物（无浏览器 / 服务未起）→ 如实标注，交人自己看。
- 再按 `./policies/decision-point.md` **一次**询问：逐项列 HV 的验证动作 / 预期结果 / 证据（截图路径或真实调用证据），请用户签收或指出不符项；用户可自行再打开页面点一遍。
- 任一 HV 未签收 / 与预期不符（含 UI 空白、字段缺失）→ 进 [验证失败决策](#验证失败决策阻塞点)。
- 全部签收 → 在 verify-report 的「业务语义确认」段并列记录 HV 签收结论与证据路径。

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
  --set verify_mode=<light|full> \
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
- `runtime.verify.status=completed`，且 `phase=ship`

## 上下文压缩恢复

重载：`task_id`、`worktree_path`、**分级三字段 `complexity_level` / `risk_level` / `current_tier`**、`verify.*`（status / verify_mode / score_level / blocked / build_command / test_command / **test_source** / test_result / test_slots / semantics_review / risk_escalation_reason）、最新 metrics 文件、本 skill 停在哪一步、失败项清单（若有）、`test.*` 配置（`.polaris/config.yaml`，执行期只读）、`policies/response-posture.md`（回复姿态随上下文丢失，必须重读）。
- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 Step 3 命令确认 → 从该回路续；`test.commands.build` / `commands.unit` **有值则直接读、勿重新探测**（否则会把用户否定的答案再探一遍）；「固化到 config / 仅本任务」的去向已选过则不重复问，未选则从去向选择续
- 停在 Step 4 编译闸门 → 重跑闸门命令；**勿从 `state.yaml` 顶层读 `verify_mode`**（唯一来源是 `runtime.verify.verify_mode`）
- 停在 Step 5 / 6 → 从该步续，勿重复已写入的 metrics（可追加新 timestamp 文件）
- 停在 Step 7 → 勿重复已产生证据的轨；三级分叉的判定看**有无测试结果摘要**，不看退出码记忆
- 停在 `7.2` 红名单确认 → 从决策点续，**勿重跑全量**；`baseline-tests.*` 已在则复用
- 停在 Step 8 → 覆盖率产物已在则直接打分；`overall_score` 已写入 metrics 则勿重算
- 停在 Step 9 → `runtime.verify.verify_mode` 已写则直接用（含升格结果），勿重新启发式；`risk_level` / `current_tier` 与 `risk_escalation_reason` 已写则视为**复核已完成**（只升不降，勿重判下调）
- 停在 Step 10 命令确认 → 同 Step 3 的规则（已有 confirmed 值直接读）
- 停在 Step 11–13 → 勿重复已产生证据的轨；「两轨同源」已标记则复用
- 停在 Step 15 → 代码评审报告在则从回报消费续，不在则重派；**勿把 `degraded_inline` 当独立评审**
- 停在 Step 16 → 从人工确认续；`runtime.verify.semantics_review` 未写即视为**未处理**（不得因「上次好像确认过」而放行）
- 停在失败决策 → 从决策点续，勿重跑已通过的检查项（除非用户要求全量重跑）
- 勿重新跑 build apply；勿进入 ship 直到出口校验通过
