# state.yaml 配置键迁移：程序与技能同步

> **范围更新（2026-12-23，用户确认全量同步）**：模板在四键迁移外又引入以下结构变更，一并纳入本次同步：
> - 顶层 `phase` → `workflow.phase`
> - 顶层 `kind` → `task_kind`
> - 顶层 `install-time` → `create-time`
> - 新增顶层 `task_mode`（原 tasks.type：single|multiple|none）
> - 新增 `requirement:` 节点（requirement_type / complexity_level / risk_level / current_tier 收编）
> - 新增 `task_splitting:` 节点（task_type〔原 role〕/ parent_task_id / split_status / pending_children / depends_on 收编；原 tasks.child_tasks 并入 pending_children）
>
> 同步原则不变：模板为真源，TS 类型对齐，技能引用与测试同步，不做旧结构兼容。

## Summary

state.example.yaml 模板已完成结构变更（未提交），需将程序（TS）与技能（assets/zh）同步迁移四个键的位置：

| 旧（顶层） | 新位置 |
|---|---|
| `enable_deep_design` | `workflow.enable_deep_design` |
| `auto_transition` | `workflow.auto_transition` |
| `artifact_review_mode` | `workflow.artifact_review_mode` |
| `artifact_max_round` | `workflow.artifact_max_round` |
| `verify_mode` | `workflow.verify_mode`（全局快照，唯一读取来源仍为 `runtime.verify.verify_mode`） |
| `isolation` | `git.isolation` |
| `worktree:{created_by_polaris_flow,path,branch,origin_repo,status,created_at}` | `git.worktree:{...}` |

用户已手动把 `artifact_review_mode`/`artifact_max_round`/`verify_mode` 移入模板 `workflow:` 节点（:119-127），本计划执行时一并对齐。

关键事实：state.yaml 的**创建走模板拷贝**（task.ts:145 → stateTemplate），`createDefaultTaskState` 只做读取/patch 层兜底（task-state.ts:833/846），两者都要改。`task-state-entry.mjs --path/--set` 是 YAML 根起点的普通点路径（task-state-entry.ts:97-129），无特殊处理，技能里的路径字符串直接加前缀即可。按仓库规则**不做旧结构读取兼容**。

## Current State Analysis

- 模板 [state.example.yaml](../../assets/shared/templates/state.example.yaml) 已是新结构；三方校验脚本 `scripts/check_state_yaml_three_way.py` 实跑已报 1 处：`TaskWorkflowState` 缺 `auto_transition`/`enable_deep_design`。
- TS 类型（task-state.ts）：`TaskState` 顶层仍留 `auto_transition`(:331)/`isolation`(:333)/`enable_deep_design`(:336)/`worktree`(:339)；`TaskGitState`(:255-260) 仅 branch_mode/main_branch；`TaskWorkflowState`(:237-249) 缺迁入字段；`createDefaultTaskState`(:643-663) 默认值仍在顶层。
- `git.isolation`/`git.worktree` 新路径当前全仓**零使用**；`git.branch_mode`/`git.main_branch` 已在用（task-entry.ts:273-274）。
- 程序运行时读者（旧顶层）：
  - state-next.ts:115,120 读 `taskState?.auto_transition`
  - worktree.ts:164-169 set `worktree.*` 六条点路径
  - task-state-entry.ts:214-227 `resolveStateFilePath` 读顶层 `worktree.path`（worktree 内任务 state 指针）；IDENTITY_KEYS:390 含 `'worktree'`（get-identity 无技能消费方，纯 CLI 透出）
  - dashboard/scan/state.ts:194-198 读 `state.worktree.path` → worktreePath；顺带 collectPhaseStatuses(:105-126) 把顶层 `worktree.status` 当伪阶段键收进 phaseStatuses，迁移后自动消除
- 技能引用旧路径（`--set/--path` 参数与叙述文字）：coding 的 specify/plan/ship/verify + ship/policies/polaris-sync.md + policies/auto-transition.md + policies/hard-stops.md(H9) + debug 的 diagnose/closeout/patch + 命令文档 flow/hotfix/bugfix 的描述句。build/tasks/intake/agents 仅用游标 `worktree_path`（workflow.yaml 条目字段），**不受影响**。
- 另一模板 debug-state.example.yaml:38-50 有顶层 `worktree:` 节点（无 isolation/四键其余），一并迁 `git.worktree`（三方校验脚本不覆盖该模板，仍须同步）。

## Proposed Changes

### A. 程序（src/）

1. **src/core/config/task-state.ts**
   - `TaskWorkflowState` 增加 `enable_deep_design?`、`auto_transition?`、`artifact_review_mode?: string`、`artifact_max_round?: number`、`verify_mode?: string`（verify_mode 注释：全局快照，与 runtime.verify.verify_mode 成对写入、唯一读取来源为后者）
   - `TaskGitState` 增加 `isolation?: 'worktree' | 'branch'`、`worktree?: TaskWorktreeState`
   - `TaskState` 删除顶层 `auto_transition`/`isolation`/`enable_deep_design`/`worktree`/`artifact_review_mode`/`artifact_max_round`/`verify_mode` 七字段；文件头注释（:12-15）同步
   - `createDefaultTaskState`：workflow 默认对象加上述五键默认值（false / false / 'per_batch' / 5 / 'light'）；新增 `git: { isolation: 'worktree', branch_mode: '', main_branch: '', worktree: {created_by_polaris_flow: false, path: '', branch: '', origin_repo: '', created_at: '', status: ''} }`；删除顶层七处默认值

2. **src/core/hooks/state-next.ts**（:115,120）：`taskState?.auto_transition` → `taskState?.workflow?.auto_transition`

3. **src/core/hooks/worktree.ts**（:164-169）：六条 set 点路径 `worktree.created_by_polaris_flow/path/branch/origin_repo/created_at/status` → `git.worktree.*`

4. **src/core/hooks/task-state-entry.ts**
   - `resolveStateFilePath`（:214-227）：顶层 `worktree.path` → `git.worktree.path`
   - `IDENTITY_KEYS` 移除 `'worktree'`（:390，无消费方，按仓库规则删除）

5. **src/dashboard/scan/state.ts**（:194-198）：`state.worktree` → `state.git?.worktree`（取 `path` 写 `base.worktreePath`）

6. 注释同步：src/core/hooks/session-start.ts:86、src/commands/hooks/session-start.ts:48,131（`state.yaml: isolation` → `git.isolation`）

7. 文档：docs/architecture/polaris-config-yaml-fields.md（:20-21,63-66,84）四键改记新位置

### B. 资产（assets/）

1. **templates/debug-state.example.yaml**：顶层 `worktree:` 节点改为 `git:` 节点下的 `worktree:` 子节点
2. **coding/specify/SKILL.md**：`--set isolation=worktree|branch`(:535,547) → `git.isolation=...`；`--path worktree.branch/status`(:178,219,446,460) 与 `--set worktree.branch/created_by_polaris_flow/status`(:262,548,549) → `git.worktree.*`；叙述文字(:162,224,226,240,256,514,542,587,592,593)同步
3. **coding/plan/SKILL.md**：`--set enable_deep_design=...`(:513,526) → `workflow.enable_deep_design=...`；叙述(:508,521)同步；`--set artifact_review_mode=...`(:179) → `workflow.artifact_review_mode=...`；「顶层」表述(:174,184,15,18,126,167,171,172,555) → `workflow.artifact_review_mode`；`artifact_max_round`(:396) → `workflow.artifact_max_round`；`state.yaml: worktree.path/branch`(:64,70) → `git.worktree.*`；`isolation`(:60,62,67,266) → `git.isolation`
4. **coding/plan/policies/artifact-batch-generation.md**：`artifact_review_mode`(:9,25,58,153) → `workflow.artifact_review_mode`；「读取顶层字段 artifact_max_round」(:322,323,325,330,336) → `workflow.artifact_max_round`
5. **coding/ship/SKILL.md**：`isolation=worktree|branch`(:63,127,329) → `git.isolation=...`；`worktree.created_by_polaris_flow/branch/origin_repo/status`(:14,63,111,112,114,116,188,194,327,337) → `git.worktree.*`
6. **coding/verify/SKILL.md**：`--set verify_mode=...`(:507,899) → `--set workflow.verify_mode=...`（与 `runtime.verify.verify_mode` 成对写入的表述保留）；顶层快照表述(:16,514,998) → `workflow.verify_mode`；`worktree.origin_repo`(:206) → `git.worktree.origin_repo`；`worktree` 段描述(:369) → `git.worktree` 段
7. **coding/ship/policies/polaris-sync.md**（:13,64）：`isolation=worktree|branch` → `git.isolation=...`
8. **policies/auto-transition.md**（:38）：state.yaml 的 `auto_transition` → `workflow.auto_transition`（:15,65,71 行描述同步）
9. **policies/hard-stops.md** H9（:16）：`isolation=worktree` → `git.isolation=worktree`
10. **debug/diagnose/SKILL.md**（:237-241,252）：`--set worktree.*` → `git.worktree.*`；**debug/closeout/SKILL.md**(:110)、**debug/patch/SKILL.md**(:138,187) 叙述同步
11. 命令文档：**commands/flow.md**(:346)、**commands/maintance/hotfix.md**(:23)、**bugfix.md**(:20) 中「state.yaml 的 auto_transition」描述 → `workflow.auto_transition`

### C. 测试（test/ts/）

1. task-state.test.ts:54：`state.enable_deep_design` → `state.workflow.enable_deep_design`；:45-46 `state.artifact_review_mode/artifact_max_round` → `state.workflow.*`；补 `state.git.isolation === 'worktree'` 与 `state.workflow.verify_mode === 'light'` 断言
2. worktree-create.test.ts:83-96：`state.worktree` → `state.git.worktree`
3. task-state-entry.test.ts:266-274：种子 state.yaml 顶层 `worktree:` → `git.worktree:`
4. state-next.test.ts:134-160：`{ auto_transition: ... }` → `{ workflow: { auto_transition: ... } }`
5. dashboard-scan.test.ts:172-183：种子顶层 `worktree:` → `git.worktree:`
6. task-entry.test.ts:142,218：`toEqual({branch_mode, main_branch})` 期望补 `isolation` 与 `worktree` 默认块（因 createDefaultTaskState 新增 git 默认值）

### D. 明确不做

- 模板顶层 `tasks:` 节点 vs `TaskState.tasks` 的既有失配（与本次四键无关，另行处理；三方校验会继续报这一条）
- 存量旧结构 state.yaml 的读取兼容（AGENTS.md：不保留向后兼容）
- en 版技能（现阶段无维护义务）

## Assumptions & Decisions

1. `createDefaultTaskState` 的 git 默认值对齐 coding 模板（isolation: 'worktree' + 空 worktree 块）——它是读取兜底与 patch 落盘源。
2. `get-identity` 移除 worktree 导出：全仓无消费者（技能/程序/dashboard 均不用 identity.worktree）。
3. 三方校验脚本无需改代码：模板 workflow 子字段自动纳入校验、技能 `workflow.enable_deep_design` 两段引用被 `if not sub: continue` 跳过、`git.*` 引用不在校验范围。
4. dashboard 前端不改：`TaskItem.worktree_path` 是 API 字段，后端字段名不变。

## Verification

1. `pnpm build && pnpm test`（重点：state-next / worktree-create / task-state-entry / dashboard-scan / task-entry / task-state 测试组）
2. `python3 scripts/check_state_yaml_three_way.py` → 预期仅剩既有失配 `tasks`（模板顶层）一条，四键相关全部通过
3. 构建后 CLI 冒烟：临时目录 task-init → `task-state-entry get --path git.worktree.branch` / `set git.worktree.branch=x` / `git.isolation` 读写正常；`state next` 的 auto/manual 判定读 `workflow.auto_transition`
4. 复核 grep：`--set worktree.`、`--path worktree.`、`isolation=worktree`（旧路径）在 src/assets/test 中清零（docs 与 .workbuddy 记忆除外）
