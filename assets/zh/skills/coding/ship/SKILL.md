---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}ship
description: "verify 通过后完成交付：终验、把代码提交到功能分支、worktree 产物合回与清理、OpenSpec 归档，并清空游标。由 intake 转交后执行本阶段；用户直接提出交付、收尾、归档、完结一个 change 的诉求时，从入口技能（tweak / normal / strict）进入。"
version: 0.11
---

# Polaris 工作流 - 阶段：交付（ship）

<HARD-GATE>
本 skill **仅**负责：在 **verify 已完成** 的前提下，做终验、把本 change 的改动提交到功能分支、worktree 产物合回与清理、OpenSpec 归档询问，并清理 workflow 游标。

- **禁止**跳过 Step 1（ship lock）进入后续步骤（H11）
- **禁止**跳过 Step 2.5 的提交确认：未提交改动不得被 `git worktree remove --force` 丢弃；本流程是 coding 链路里唯一执行 `git commit` 的阶段（build / verify 按约定不提交）
- **禁止**在 `git.worktree.created_by_polaris_flow=true` 时，跳过 Step 4.2 的产物合回（`policies/polaris-sync.md`）直接 `git worktree remove`（H9）
- **禁止**未按 `./policies/decision-point.md` 询问用户就执行 `/opsx:archive` / `openspec archive`
- **禁止**因 archive 失败回滚已完成的 worktree 合回；失败时**不做归档**（不声称 archived、不移动 openspec 目录），照常进入 Step 7.1
- **tweak 快速工作流**：`workflow.mode=tweak` 时**必须**执行 Step 5.5 产物补齐；**禁止**跳过补齐直接 `openspec archive`，**禁止**因补齐失败阻断交付收尾
- **禁止**本阶段编写业务实现代码；终验失败 → 回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}verify`（必要时再回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}build`）
- **H8**（状态行）：每个 Step 入口输出 `[polaris-flow 开发]交付 - 进入Step <N>: <动作>`
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 开发]交付 - 进入阶段：使用 polaris{{SKN_SPR}}coding{{SKN_SPR}}ship 技能。`

## 遵守的 Hard Stops

H8（状态行）、H9（worktree 合回必须）、H11（ship lock 串行）、H12（写 workflow.yaml 须持 workflow.lock；本阶段清理走 `ship-cleanup.mjs` / `workflow-entry.mjs`）。

## 标识约定

| 项 | 路径 / 值 |
|----|-----------|
| 业务档案 | `.polaris/tasks/<task_id>/state.yaml` |
| OpenSpec 变更目录 | `openspec/changes/<task_id>/`（四件套 + intention / detailed-design / `*-design.md`；tweak 档仅 `intention.md` + `tasks.md`，四件套由 Step 5.5 补齐；归档后进 `openspec/changes/archive/`） |
| 产物快照 | `.polaris/archive/<task_id>/`（合回的 **state** 等运行态；叙事文档随 openspec archive） |
| Metrics（顶层） | `.polaris/metrics/*-metrics.json`（worktree 合回追加到主仓顶层） |
| ship lock | 主仓 `.polaris/.locks/ship.lock` |
| sync 脚本 | `$PLUGIN_ROOT/scripts/harness-sync.mjs` |
| sync policy | `policies/polaris-sync.md` |
| lock policy | `policies/ship-lock.md` |
| tweak 产物补齐策略 | `./policies/artifact-backfill.md`（仅快速工作流触发） |
| workflow 游标 | `.polaris/workflow.yaml`（写入走 hooks） |

> **链路**：`specify → plan → (design 可选) → tasks → build → verify → **ship**`（tweak：`specify → tasks → build → verify → **ship**`，无 plan / design）。
> 本阶段交付与归档；不再做 Constitution / scorer（那是 verify / tweak 出口检查）。
>
> **tweak 档差异**：tweak 只产出 `intention.md` + `tasks.md`，没有 proposal / design / specs。归档前必须由本阶段按 `./policies/artifact-backfill.md` **以 `intention.md` 为源**补齐四件套（Step 5.5），否则 `openspec archive` 会失败。

## 输入：接收 `intake` 交接

**前置**：根据交接中是否存在 `task_id`（由 `intake` 的 Step 4 给出；阶段出口的自动衔接同样会带），做以下操作：

| 情形 | 动作 |
| ---- | ---- |
| 有 | **采纳**；`work_dir` 一并取（**工作目录唯一值**：后续读 state / 产物一律以它为工作根；为空回退交接 `worktree_path` 非空 → worktree 根，否则主仓根）。`worktree_path` 同时保留备查（Step 4 合回用，权威值以 state `git.worktree.*` 为准）。中断续跑时按文末「上下文压缩恢复」表定位断点 |
| 没有 | **阻断**：告知「本技能须经 `intake` 进入，请从入口技能（`tweak` / `normal` / `strict`）重新开始」。|

读 `$WORK_DIR/.polaris/tasks/<task_id>/state.yaml`（`$WORK_DIR` = 交接 `work_dir`，即 state.yaml 顶层 `work_dir`；为空回退主仓 `$REPO_ROOT`）。**读不到且为 worktree 恢复场景**（`$WORK_DIR` 指向的 worktree 已移除——见「上下文压缩恢复」）→ 回退读主仓 `.polaris/archive/<task_id>/state.yaml`（Step 4 合回态），此后 `$WORK_DIR` 视为 `$REPO_ROOT`：

| 检查 | 条件 | 失败动作 |
|------|------|----------|
| verify 已完成 | `runtime.verify.status=completed` | 阻断，提示先 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}verify` |
| 未阻塞 | `runtime.verify.blocked != true`（或已合法 override） | 阻断，提示回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}verify` 处理 |
| worktree 模式 | `git.isolation=worktree`（即 `git.worktree.created_by_polaris_flow == true`） | 触发本 skill Step 4；工作目录模式 Step 4 整段跳过 |

通过后由 Step 1.5 的脚本推进 `workflow.phase: ship`（本步不单独写）。

## 流程

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

本技能所有提问与产出物均采用 `$LANG`。

### Step 1：获取 ship lock（串行保护）

`read_file "./policies/ship-lock.md"`，按其规定在主仓 `.polaris/.locks/ship.lock` 上获取互斥锁；失败即阻断。

锁内容、`trap` 自动释放与 stale 判定（≥ 30min）见 `./policies/ship-lock.md`；stale 时须用户显式确认清理（H11）。

输出：`[polaris-flow 开发]交付 - ship lock 已获取：task_id=<task_id> pid=<PID>`

### Step 1.5：设置任务开始状态

写入 `$REPO_ROOT/.polaris/tasks/<task_id>/state.yaml`（**主仓路径**——不写 worktree 内的权威 state，避免弄脏工作树卡住 4.2 第三步的 `git worktree remove`）。**走脚本**（持 `task-state-<id>.lock` + 写后校验；**禁止**直接编辑该文件）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set workflow.phase=ship \
  --set runtime.ship.status=in_progress \
  --set "runtime.ship.started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
```

### Step 2：终验

在 verify 已通过的前提下，再跑一轮 `superpowers:verification-before-completion` 作为交付前冒烟（构建/测试等宿主检查）。

- 全部通过 → Step 3
- 任一失败 → **阻断**；提示修复后重新触发 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}verify`，通过后再回 `/polaris{{SKN_SPR}}coding{{SKN_SPR}}ship`。本阶段不写业务修复代码。

### Step 2.5：提交本 change 的改动

**前置**：
```bash
UNCOMMIT_COUNT=$(git -C "$WORK_DIR" status --porcelain | wc -l)
```

- `UNCOMMIT_COUNT > 0` ⇒ 起草提交信息（含 `task_id` 与本 change 的一句话目标，取自 `proposal.md`（tweak 取 `intention.md` 的「目标」节）），连同 `git status` 摘要（文件数；与本 change 无关的文件单列提醒）**一并展示**，按 `./policies/decision-point.md` 三选一：
| 选项 | 动作 |
|---|---|
| **A** 代为提交（推荐） | `git add -A` + `git commit -m "<起草的提交信息>"`（与 debug 族 closeout 同口径）；**不 push** |
| **B** 我自己提交 | 暂停；用户提交完成后重新校验工作区，干净才进 Step 3，否则回到本步再问 |
| **C** 先放着 | 不提交，直接进 Step 3。worktree 模式下，Step 4.2 第三步 `git worktree remove` 会拒绝不干净的工作树并阻断，届时须先提交再重进 ship |

提交范围： 工作区全部改动（含未跟踪文件）；`.polaris/` 运行态是否入库由各项目 `.gitignore` 决定，本步不替项目判断
`push` / 合并进基线分支 / 建 PR 一律不代执行：本流程不做任何分支操作，这些由用户在交付后自己处理。

- `UNCOMMIT_COUNT == 0` ⇒ 整步跳过（Step 7 摘要记「工作区已干净」），直接进 Step 3。

### Step 3：确认代码已在功能分支上（只读，无交互）

| 隔离模式 | 核对命令 | 期望 |
|---|---|---|
| `worktree` | `git -C "$WORKTREE_PATH" branch --show-current` | = `git.branch` |
| `branch` | `git -C "$MAIN_REPO" branch --show-current` | = `git.branch` |

`$WORKTREE_PATH` = state `git.worktree.path`。`$MAIN_REPO` = 主仓根：worktree 模式取 `git.worktree.origin_repo`，工作目录模式即 `$REPO_ROOT`。

- 相符 ⇒ 输出 `[polaris-flow 开发]交付 - 代码已在功能分支 <git.branch> 上。`，进 Step 4
- 不相符（detached HEAD、被切到了别的分支）⇒ 阻断：展示实际分支，提示用户切回后重新进入本技能；**不得**代为切分支

**分支模式判定**（供 Step 7 摘要的「后续」文案二选一；**按任务冻结的分支模型**）：

`MODE` = 输入阶段已读 state 的 `git.branch_mode` 字段（`flow` / `bare`）；存量任务缺省时回落 live 探测：`node "$PLUGIN_ROOT/scripts/git-workspace-status.mjs" "$MAIN_REPO"` 的 `gitflow_initialized`
- `MODE=flow` ⇒ git-flow 项目：摘要「后续」写 `git flow feature finish <task_id>`
- `MODE=bare` ⇒ 简单分支模式：只写「自行合并」，**不指名具体合并命令**

### Step 4：worktree 产物合回 + 清理（仅 worktree 模式）

**条件**：`state.yaml: git.isolation=worktree`。工作目录模式整段跳过——主目录本来就停在功能分支上。
**顺序不可调换**：4.1 读元信息 → 4.2 主目录切回功能分支、再合回产物、最后移除 worktree。
先切分支再合回的理由：sync 写入主仓的运行态不会挡 `git switch`（若先合回再切，sync 刚写入的 `.polaris/` 会与功能分支已提交的运行态冲突，switch 必败）；且第一步失败时 worktree 未动，重进本技能可自愈接续。

#### 4.1 读取 worktree 元信息

从 `git.worktree` 块取 `path`（`$WORKTREE_PATH`）、`branch`（`$BRANCH`）、`origin_repo`（`$ORIGIN_REPO`）。

#### 4.2 主目录切回功能分支 → 产物合回 → 移除 worktree

**主目录占用护栏（对齐 specify 5.2）**：切分支前核对主仓当前分支是否为**其它在途任务**的现场 —— 读 `.polaris/workflow.yaml` 在途条目（排除本任务），命中条件 = 该任务未用 worktree 且其 `branch` = 主目录当前分支。命中 ⇒ **阻断**：告知「主目录当前被在途任务 `<owner>` 占用（分支 `<cur>`）」，请用户自行让出（切回基线分支）或等该任务收尾后重试；**本技能不代切分支、不 stash、不代为提交 `owner` 的改动**（与 specify 5.2 同一口径）。

必须按下面的顺序，**禁止**跳过第二步（sync）直接执行第三步（移除）——那会丢弃产物：

```bash
# ━━━ 第一步：主目录切到功能分支 ━━━
cd "$ORIGIN_REPO"
git switch "$BRANCH"

# ━━━ 第二步：polaris-sync（合回产物到主仓 .polaris/）━━━
SYNC_RESULT=$(node "$PLUGIN_ROOT/scripts/harness-sync.mjs" "$WORKTREE_PATH" "$ORIGIN_REPO" "$task_id")
SYNC_EXIT=$?
# 0=synced / 1=partial_failure / 2=archive 目录冲突（弹三选项后带 flag 重调）/ 3=skipped_no_source

# ━━━ 第三步：移除 worktree（前两步完成后）━━━
git worktree remove "$WORKTREE_PATH"
rmdir "$(dirname "$WORKTREE_PATH")" 2>/dev/null || true
```

- 第一步失败（主目录有会被切换覆盖的改动）→ **停止并报告**实际原因，**不得**代为 stash 或强制切换；worktree 未动，用户处理主目录改动后重进本技能即可接续
- `SYNC_EXIT=2` → 先按 decision-point 三选项（overwrite / suffix / skip）重调脚本，再执行第三步
- 第三步 `git worktree remove` 失败 → **停止并报告**（多半是未提交/未跟踪文件 ⇒ 回 Step 2.5 口径提交后重试移除；仅用户明确确认不需要时才可 `--force`，**不得**借 `--force` 丢弃未提交改动）
- **禁止**删除功能分支（`git branch -d` / `-D`）：是否合并进基线分支、何时删，由用户自己的分支流程决定
- 移除 worktree 后，任务档案的终态以第二步合回的 `.polaris/archive/<task_id>/state.yaml` 为准；`.polaris/tasks/<task_id>.snapshot` 是只读快照，由 Step 7.1 一并清理

合回目标（脚本契约，目标态）：

- metrics → 主仓 `.polaris/metrics/`
- overrides 追加 → 主仓 `.polaris/overrides.log`
- `state.yaml` → `.polaris/archive/<task_id>/`（运行态快照）
- 叙事文档（intention / detailed-design / `*-design.md` / `*`）已在 `openspec/changes/<task_id>/`，随后续 `/opsx:archive` 一并归档；**本步不要求**再把 detailed-design 拷进 `.polaris/archive/`

### Step 5：状态写入

写入 `.polaris/tasks/<task_id>/state.yaml`（worktree 模式下 worktree 已移除，写入落到主仓的同名路径；
**走脚本**（持 `task-state-<id>.lock` + 写后校验；**禁止**直接编辑该文件）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set "runtime.ship.harness_sync_result=<synced|partial_failure|skipped_no_source|deferred_archive_conflict|none>" \
  --set "runtime.ship.harness_archive_dir=<.polaris/archive/<task_id>|空串>" \
  --set "git.worktree.status=<removed|main>"
```

- `runtime.ship.harness_sync_result = none`：工作目录模式，本次没有 worktree，无需合回（枚举缺省值）。
- `runtime.ship.harness_archive_dir` 仅 `harness_sync_result ∈ {synced, partial_failure}` 时给路径，否则传空串。
- `git.worktree.status`：worktree 模式写 `removed`（worktree 已移除，功能分支保留）；工作目录模式保持 `specify` 出口写的 `main`，该 `--set` 可省。

> 完结三标志的落盘分工：开始标记（`in_progress` / `started_at` / `workflow.phase=ship`）在 **Step 1.5**、① 代码提交在 **Step 2.5**、② harness 合回（`harness_sync` / `harness_archive_dir`）在**本步**、③ openspec 归档终态在 **Step 6**（completed / failed / skipped；B 暂不归档保持 in_progress）。中断恢复时读 `in_progress` + `harness_sync` 是否已离开缺省 `none`，即可区分「停在合回前（Step 1.5–4.2）」与「停在归档询问（Step 5 之后）」。openspec 归档域（`openspec_archive_result` / path / error）由 Step 6 全权写入。

### Step 5.5：tweak 产物补齐（条件执行）

**触发条件**（须同时满足，否则整步跳过）：

- `state.yaml` 中 `workflow.mode == "tweak"`
- `proposal.md` / `design.md` / `specs/` 任一缺失（四件套尚未就绪）

**执行**：`read_file ./policies/artifact-backfill.md`，按 **§3 归档路径**把 `intention.md` 转换为四件套（`proposal.md` / `design.md` / `specs/<capability>/spec.md`）。

约束：

- **禁止**修改 `tasks.md`（执行的唯一真相）
- **禁止**删除 `intention.md`（补齐的源，随 openspec 一并归档）
- **禁止**新增 intention 中不存在的目标、模块、验收场景或设计决策——补齐只是格式转换

写状态（走脚本，勿直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set "runtime.ship.backfill=<done|skipped:no_need|failed:<reason>>"
```

输出：`[polaris-flow 开发]交付 - 产物补齐：<done | 无需补齐 | 失败：<reason>>（源：intention.md）`

**失败处理**：不阻断交付收尾。记录 `backfill=failed:<reason>`，照常进入 Step 6——用户可在归档询问时选择「暂不归档（B）」，事后手动补齐再跑 `openspec archive <task_id>`。

### Step 6：OpenSpec 归档（强制询问，主代理执行）

#### 6.1 询问是否归档

按 `./policies/decision-point.md` 呈现 `task_id` 与 `runtime.ship.status=in_progress`，三选项：

- **A**：立即归档（推荐）
- **B**：暂不归档（PR 仍在 review / 稍后手动）
- **C**：跳过归档（实验性变更）

##### 6.1.1 用户选 A

```bash
openspec archive "$task_id" --yes
ARCHIVE_EXIT=$?
```

| 结果 | 处理 |
|------|------|
| 成功（含 warnings） | 走脚本写终态（见下）：`openspec_archive_result=archived` + `openspec_archive_path=<归档后目录>` + `runtime.ship.status=completed` + `finished_at`；warnings 追加到 Step 7 摘要 |
| exit ≠ 0 | **不做归档**：保持 `openspec/changes/<task_id>/` 原位；走脚本写 `openspec_archive_result=failed` + `openspec_archive_error=<原因>` + `runtime.ship.status=failed`；摘要注明失败原因。不阻断交付收尾 |

终态写入（走脚本，勿直接编辑 `state.yaml`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set "runtime.ship.openspec_archive_result=<archived|failed>" \
  --set "runtime.ship.openspec_archive_path=<归档后目录|空串>" \
  --set "runtime.ship.openspec_archive_error=<失败原因|空串>" \
  --set "runtime.ship.status=<completed|failed>" \
  --set "runtime.ship.finished_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
```

无论成功或失败，进入 Step 7（含 6.1）。用户若要事后补归档，可手动 `openspec archive <task_id>`。

##### 6.1.2 用户选 B / C

- **B** → 走脚本写 `runtime.ship.openspec_archive_result=deferred`（`status` 保持 `in_progress`、不写 `finished_at`）；提示稍后手动 `openspec archive <task_id>` 或 `/opsx:archive`
- **C** → 走脚本写 `openspec_archive_result=skipped` + `runtime.ship.status=skipped` + `finished_at`

然后进入 Step 7（含 6.1）。

### Step 7：交付摘要

```
交付完成：

  task_id     : <task_id>
  tier          : <current_tier>（complexity=<complexity_level> / risk=<risk_level>）   # 读 state.yaml requirement 节点分级三字段
  功能分支      : <git.branch>   # 代码已提交在此分支；未合并基线分支
  提交          : <已代提交 <sha> | 用户自行提交 | 未提交（先放着）| 工作区已干净>   # 来自 Step 2.5
  worktree      : <已合回产物并移除 | 未创建（工作目录模式）>
  产物合回      : <已合回主仓 .polaris/archive/<task_id>/ | 部分失败：<失败项> | 无源可合回 | n/a>
  verify 总分   : <X>（来自 state.yaml 的 `runtime.verify.overall_score`）
  产物补齐      : <已补齐四件套（源：intention.md）| 无需补齐 | 补齐失败：<reason>>   # 仅 tweak 工作流显示
  archive       : <已归档于 <openspec_archive_path> | 已延迟（B）| 已跳过（C）| 未归档（失败：<openspec_archive_error>）>   # 来自 runtime.ship.openspec_archive_result
  工作区        : <干净 | 有 <N> 项未提交改动>   # 来自 Step 7.1 末尾的检查

后续：
---
当前分支已停在功能分支 <git.branch>。合并进基线分支由你执行（工作区须干净）：
  git-flow 项目：git flow feature finish <task_id>
  简单分支模式（未启用 git-flow）：自行合并（不指名具体命令，Polaris 不代跑）
下一个变更：从入口技能（`tweak` / `normal` / `strict`）重新进入；
度量回顾：`retro`（**可选** —— 由用户**直接**说「看度量 / 复盘」调用，不经调度层）

恢复：本技能是链路终点。若会话中断，先读 .polaris/tasks/<task_id>/state.yaml 的 runtime.ship.* 与 openspec/changes/<task_id>/verify-report.md 判断落点（Step 7.1 未执行时先补），再从本技能对应 Step 续跑。
```

#### 7.1 主仓游标重置 + 清理

**必做**（含 `runtime.ship.openspec_archive_result=failed`：OpenSpec 目录仍在原位，仅清 polaris 游标与 tasks 档案）。

**① 子任务收尾联动（拆分清单成员才执行）**：`finish-child.mjs` 读本任务 `task_splitting.parent_task_id` —— **有父**（普通子任务，父 = 拆分承接任务）：从父任务 `task_splitting.pending_children` 移除自己（父已无剩余成员时的归档兜底仅作存量纯容器防御，承接模型下不可达）；**无父且清单含自己**（拆分承接任务，specify 4.4 选定后由父 draft 转化）：从自己的清单移除自己，清单清空即拆分收尾完成，无独立归档动作（档案随本任务自身 ship 处理）；**无父且清单不含自己**（独立任务）：跳过。**必须先于 ②**（本任务的 `state.yaml` 此时仍在，`parent_task_id` / `pending_children` 读得到）：

```bash
node "$PLUGIN_ROOT/scripts/finish-child.mjs" "$REPO_ROOT" "$task_id" "$MAIN_REPO" || exit 1
```

**② 清理自己**：

```bash
node "$PLUGIN_ROOT/scripts/ship-cleanup.mjs" "$task_id" "$ORIGIN_REPO" || exit 1
```

输出：`[polaris-flow 开发]交付 - workflow: entry removed, active changes: <N>`

清理会删掉 `.polaris/tasks/<task_id>/`，若该目录被项目纳入了版本管理，这里会留下待提交的删除。所以清理后检查一次：

```bash
git -C "$MAIN_REPO" status --porcelain
```

非空 ⇒ 在交付摘要「工作区」行写明项数，并提醒：**合并进基线分支之前先处理这些改动**。

## 退出条件

- ship lock 已获取并在流程结束时由 trap 释放
- ① 代码已提交到功能分支：Step 2.5 已处理（已代提交 / 用户自行提交 / 工作区已干净；「先放着」仅工作目录模式可完结——worktree 模式会被 4.2 第三步 `git worktree remove` 拒绝）
- Step 3 已核对：代码在功能分支 `git.branch` 上
- ② harness 产物已合回主仓：`harness_sync` 已落盘（worktree 模式 sync 完成、`harness_archive_dir` 按结果写入；工作目录模式写 `none`）
- 若 `git.isolation=worktree`：已完成 4.2（产物已合回、worktree 已移除、主目录已切到功能分支）
- Step 5.5 已处理（补齐 done / 无需补齐 / 失败已记录）
- ③ openspec 归档已落定：`openspec_archive_result ∈ {archived, deferred, skipped, failed}` 已写入，`runtime.ship.status` 终值与之对应（completed | failed | skipped；deferred 保持 in_progress）；failed 时 openspec 目录**未**移动，不阻断收尾
- Step 7.1 已成功

## 上下文压缩恢复

重载：`task_id`、`work_dir`、`verify.*`（status / blocked / overall_score）、`ship.*`、`git.worktree.*`、本 skill 停在哪一步。

- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 Step 1 → 重新获取 lock（注意 stale）；停在 Step 1.5 → 开始标记幂等重写即可（`started_at` 刷新可接受）
- 停在 Step 2.5（用户选自行提交）→ 先确认工作区已干净，再进 Step 3；选「先放着」的，worktree 模式下 Step 4.2 第三步被 `git worktree remove` 拒绝后先提交再重进
- 停在 Step 4.2 中途 → 以 git 现状判断，**勿重做已完成的部分**：`git worktree list` 里还有该 worktree ⇒ 游标与 state 都还在 worktree 内（重进本技能经 intake 可正常路由回 ship）：主目录尚未在功能分支 → 补 `git switch "$BRANCH"`；已在功能分支 → 只确认 `.polaris/archive/<task_id>/` 是否已合回（已合回则不重跑 sync），再移除 worktree。**worktree 已不在** ⇒ sync 必已完成（顺序保证），只补「主目录若尚未在功能分支则手动 `git switch "$BRANCH"`」，然后**直接进 Step 5**（Step 1.5 的开始标记已在，勿重写 `started_at`；state 从 `.polaris/archive/<task_id>/` 合回副本读取，勿重做 Step 2/3/4）
- 停在 Step 6 之后、6.1 之前 → 只补 6.1；openspec_archive_result=failed 时勿假装已归档
- 停在 Step 5.5 补齐失败 → 不阻断；照常进入 Step 6，建议用户选 B 暂不归档
- 勿重新跑 verify 全流程，除非 Step 2 终验失败
- 「压缩上下文」与「恢复清单」的用词、提示语模板见 `./policies/auto-transition.md` 的「压缩时机与恢复清单」