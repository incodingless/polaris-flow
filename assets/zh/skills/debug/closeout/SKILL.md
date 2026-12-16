---
name: polaris{{SKN_SPR}}debug{{SKN_SPR}}closeout
description: "缺陷修复通道的「关闭Bug」阶段：交付打包 + 收尾归档。生成交付报告（bugfix-report.md，根因节引用 rca-report 不重述）与评审要点，出口门禁自检，归档到 docs/troubleshooting/<issue_id>/ 并追加 INDEX.md 一行，回读校验后 git 收尾（bugfix 清理 worktree / hotfix 合并主干，git-flow 启用时打 tag 并回合 develop·release·删分支）；修复改动的提交已在 patch 完成。用户要求：收尾这个缺陷修复、生成修复报告、归档修复记录、准备提交，或承接 debug:patch 时使用。不触发：改代码（走 polaris{{SKN_SPR}}debug{{SKN_SPR}}patch）、定位根因（走 polaris{{SKN_SPR}}debug{{SKN_SPR}}diagnose）。"
---

# 关闭Bug · 缺陷修复通道 · closeout

<HARD-GATE>
- **禁止**在上游门禁未过时进入（`patch` 未过）
- **禁止**未 `read_file ./templates/bugfix-report-template.md` 就生成交付报告
- **禁止**自行执行 `git push` / 远端 PR；本地 `merge` / `tag` / worktree 清理按本技能 Step 4「git 收尾」执行（**提交已在 `patch` 1.6 完成**，本技能不代提交），`push` 仍交用户
- **禁止**归档回读校验未通过时宣告完成
- **禁止**交付物缺项时输出「修复完成」
- **生产通道（channel=hotfix）专属**：产出回滚说明（`./templates/release-runbook.md`，**发布物料**，运维经发布平台提交发布申请时随发布包 / SQL 脚本一并评审）+ **修复结果反馈确认**（修复人反馈修复是否成功）后方可收尾；发布 / 回滚由**运维在隔离环境经发布平台执行**，技能不执行、不参与评审与观测
- 产物契约与归档规则见 `./references/artifacts.md`；**停顿（暂停等用户选 / 信息索要 / 阻塞报告）见 `./policies/decision-point.md`**
- **H8**：进入与每个 Step 入口输出 `[polaris-flow 调试]缺陷修复 - closeout <动作>`
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 调试]缺陷修复 - 进入关闭Bug：使用 polaris{{SKN_SPR}}debug{{SKN_SPR}}closeout 技能。`

## 进入协议

1. 复用 `$REPO_ROOT` / `$PLUGIN_ROOT`（缺失则停止并报告阻塞原因：SessionStart 未注入环境变量）。
2. 找任务：`get-active-changes --kind debug`；多条则**暂停等用户选**。
3. 读上游：`rca-report.md` + `tasks.md` + `verification.md` + `diagnose-brief.md`。
4. `task-state-entry enter-phase --kind debug --task-id <id> --phase closeout`。

## 流程

### Step 0：定位任务标识 + 入口校验

```bash
TASK_IDS=$(node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" get-active-changes --kind debug --skill closeout --repo-root "$REPO_ROOT" --phase closeout)
RTID_EXIT=$?
```

- `RTID_EXIT != 0` → **阻断**，按 stderr 处理
- `RTID_EXIT == 0` → `$TASK_IDS` 形如 `["id-a","id-b"]`（可能为 `[]`）

按 `$TASK_IDS` 数组长度解读：

- **唯一匹配**：直接读取 `task_id`
- **多个匹配**：**暂停等用户选**——列出候选让用户选择
- **零匹配**：阻断，提示「未找到 关闭 Bug 阶段的 active change，请先执行 /polaris{{SKN_SPR}}debug{{SKN_SPR}}patch」

> 若选择的任务已是 `phase=closeout`（中断续跑），可从中断点续跑；不得重新筛成「零匹配」。
> 若上次中断在“关单”中（`closeout.status=in_progress`），从中断点续跑；不得因「已是 closeout」而报零匹配。

**入口校验**（已完成 → 阻断重跑）：

| 检查 | 条件 |
|------|------|
| 实现与自验 已完成 | `state.yaml` 中 `patch.status=completed` |

输出：`[polaris-flow 调试]缺陷修复 - 进入关闭 Bug：问题单号=<task_id>`

执行：
1. 更新 `state.yaml`：`phase: closeout`，`closeout.status: in_progress`。

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase --repo-root "$REPO_ROOT" --task-id "$task_id" --kind debug --phase closeout
```

2. 设置语言

执行脚本：
```bash
LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")
LANG_EXIT=$?
```

- `LANG_EXIT != 0` → 使用当前用户请求语言
- `LANG_EXIT == 0` → 本阶段所有提问与澄清摘要均采用 $LANG。

### Step 1：生成交付报告 + 评审要点

- 建立审查文档目录
```bash
mkdir -p "$REPO_ROOT/.polaris/tasks/<issue_id>/reviews"
```

必读 `read_file` `./templates/bugfix-report-template.md`，生成 `.polaris/tasks/<issue_id>/bugfix-report.md`（根因与证据链**引用** `rca-report.md`，不重述）
- 评审要点：按「根因 / 改动范围 / 风险点 / 测试覆盖 / 未覆盖项」五段输出；报告内引用 `patch` 1.6 的提交 SHA（可追溯）

### Step 2：出口门禁自检

逐项核对报告模板第 8 节的清单。**不得被跳过的硬项**：修复代码、新增用例、交付报告、**清理检查**——调试埋点按前缀 `grep` 为零、一次性调试脚本 / harness 已删除或移入明确标注的调试目录。缺任一项 → 补齐，不允许输出「修复完成」。

### Step 3：归档 + 索引 + 回读校验

- 归档文档

```bash
ARCHIVE="$REPO_ROOT/docs/troubleshooting/$issue_id"
TASK="$REPO_ROOT/.polaris/tasks/$issue_id"
mkdir -p "$ARCHIVE"
cp "$TASK/diagnose-brief.md" "$ARCHIVE/"
cp "$TASK/rca-report.md" "$ARCHIVE/"
cp "$TASK/tasks.md" "$ARCHIVE/"
cp "$TASK/bugfix-report.md" "$ARCHIVE/"
```

- 在 `$REPO_ROOT/docs/troubleshooting/INDEX.md` **追加一行**（`issue_id | 日期 | 模块 | 异常类型 | 根因一句话 | 修复一句话`），只追加不改写历史行

- **回读校验 5 项**（4 文件 + INDEX.md 均存在且非空）——任一失败不得宣告完成

### Step 4：git 收尾（分通道；提交已在 `patch` 1.6 完成，本步只做清理 / 合并 / 打 tag）

**测试通道（bugfix）**

- **建了 worktree**（`state.yaml` 的 `worktree.created_by_polaris_flow=true`）：清理 worktree（分支保留，提交已由 patch 在 worktree 内完成）：

```bash
WT_REMOVE_RESULT=$(node "$PLUGIN_ROOT/scripts/worktree-remove.mjs" "$worktree_path")
WT_REMOVE_EXIT=$?
```

  - `WT_REMOVE_EXIT != 0` → **阻断**，stderr 有原因（脏区 ⇒ 说明 patch 段提交缺失，回 `debug:patch` 1.6 补确认与提交，**不得**由本技能代提交或强删）
  - `WT_REMOVE_EXIT == 0` → `$WT_REMOVE_RESULT` 含 JSON（`removed` / `branch`，`removed=false` = 路径本就不存在的幂等跳过）；分支保留（历史可追溯）

- **未建 worktree**：无 git 动作（patch 已在目标分支提交），直接跳过。

**生产通道（hotfix）**——版本号读 `state.yaml` 的 `hotfix.version`（缺失 ⇒ **阻断**，回 `debug:diagnose` 3.2 补问）；修复改动已在 `patch` 1.6 提交到 `hotfix/<version>`。

- **git-flow 已启用**（`develop` 分支存在）→ 走经典 hotfix finish（合并 + 打 tag + 回合 develop·release + 删分支；**约定同一时间只允许 1 个 release 分支**——存在多个时脚本阻断，先人工 finish 或删除多余 release 分支再重跑）：

```bash
HF_FINISH_RESULT=$(node "$PLUGIN_ROOT/scripts/hotfix-finish.mjs" "$hotfix_version" "$REPO_ROOT")
HF_FINISH_EXIT=$?
```

  - `HF_FINISH_EXIT != 0` → **阻断**，stderr 有原因（脏区 / 冲突已 abort / 同名 tag 已存在等）；冲突时 tag 或主干合并可能已完成——按 stderr 报告已完成步骤，人工解决冲突后续跑（脚本逐步幂等）
  - `HF_FINISH_EXIT == 0` → `$HF_FINISH_RESULT` 含 JSON（`main_branch` / `hotfix_branch` / `tag` / `develop_merged` / `release_branch` / `branch_deleted`）；输出 `[polaris-flow 调试]缺陷修复 - hotfix 已收尾：tag=<tag>，develop 已回合=<develop_merged>，release 回合=<release_branch 或 无>`

- **git-flow 未启用** → 单步合并（不打 tag、不回合 develop、分支保留）：

```bash
MERGE_RESULT=$(node "$PLUGIN_ROOT/scripts/git-branch-merge.mjs" "hotfix/$hotfix_version" "$REPO_ROOT")
MERGE_EXIT=$?
```

  - `MERGE_EXIT != 0` → **阻断**，stderr 有原因（脏工作区 ⇒ 回 `debug:patch` 1.6 补提交）
  - `MERGE_EXIT == 0` → `$MERGE_RESULT` 含 JSON（`main_branch` / `source_branch`）

> 仅本地 git 操作（`merge` / `tag` / worktree 清理；提交已前移 patch）；`push` / 远端 PR 一律不代执行，交用户。

### Step 5：生产通道专属：修复结果反馈 + 回滚说明（仅 channel=hotfix）

必读 `./templates/release-runbook.md`，产出**回滚说明**作为发布物料（运维经发布平台提交发布申请时随发布包 / SQL 脚本一并携带、过发布前评审）；**暂停等修复人反馈修复结果**（A 修复验证通过，回滚说明一并交运维提发布申请 / B 未通过，回流处理）。发布 / 回滚由**运维在隔离环境经发布平台执行**，技能不执行、不参与评审与观测窗口；不得把「建议回滚」写成「已回滚」。

## 出口门禁

**技能自证**：交付物齐全 + 归档回读 5 项通过 + 提交信息与评审要点已产出 + **本任务已 `delete-active` 移出活跃列表**。

## 收尾

1. 更新 `state.yaml`（`complete-phase` 无 `--next-phase` —— 本阶段是链路终点）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$task_id" --phase closeout

node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind debug \
  --set runtime.closeout.status=completed
```

2. **移出活跃列表**（链路终点必做）：

```bash
node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" delete-active --kind debug --skill closeout \
  --repo-root "$REPO_ROOT" --where-task-id "$task_id"
```

3. 状态行：`[polaris-flow 调试]缺陷修复 - closeout 完成，归档于 docs/troubleshooting/<issue_id>/`

- 发现结论错 → 回 `debug:diagnose`；缺项 → 原地补齐重校

## 上下文压缩恢复

重载：`task_id`、`.polaris/tasks/<issue_id>/bugfix-report.md` 是否落盘、归档目录与回读校验结果、
`state.yaml` 的 `runtime.patch` / `runtime.closeout`、git 收尾（提交 / 合并 / worktree 清理）是否完成、是否已 `delete-active`。

- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 **Step 1–2** → 核对报告模板第 8 节清单，缺哪补哪
- 停在 **Step 3（归档）** → 重跑回读校验 5 项，未过则该步重做
- 停在 **Step 4（git 收尾）** → 脚本均可续跑自证（`worktree-remove` 幂等 / `hotfix-finish` 逐步幂等，直接重跑）；脏区阻断 = patch 段提交缺失 → 回 `debug:patch` 1.6，**禁止**在未确认时清理或强删
- 停在 **Step 5（生产通道修复结果反馈）** → 只补修复结果反馈与回滚说明交付，**不重做** Step 3/4
- 「压缩上下文」与「恢复清单」的用词、提示语模板见 `./policies/auto-transition.md` 的「压缩时机与恢复清单」

## 自动衔接下一阶段

本技能是**链路终点**，因此**不调用** `polaris-flow state next`：收尾步已 `delete-active` 移除本任务的
`debug_tasks[]` 条目，调用只会得到 `NEXT: done`。

调试链路 `diagnose → patch → closeout` **到此结束**，没有后续阶段技能。
