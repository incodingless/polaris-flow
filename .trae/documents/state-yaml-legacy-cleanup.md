# state.yaml 三方一致性清理：模板 / task-state.ts / 校验脚本 / 测试

## Summary

核对 `assets/shared/templates/state.example.yaml` 与 `src/core/config/task-state.ts`、`src/core/hooks/state-next.ts` 后发现三类问题：

1. **死代码**：task-state.ts 的整套旧结构迁移层（`migrateLegacyShape` / `flattenWorkflow` 等 7 个函数）——其覆盖的全部旧结构在 assets/ 技能层**零引用**，按仓库「不留后向兼容」规则整体删除。
2. **键名漂移（实 bug）**：coding 模板顶层 4 个键用 kebab（`create-time` / `main-repo-root` / `worktree-dir` / `work-dir`），而 init 补丁（task-kind-layout `initPatches`）与技能全部走 snake。`applyInitPatches` 对不存在的 snake 键 `setIn` 会**追加新键**——现网 state.yaml 里同时存在 kebab 占位符与 snake 实值两套键；testcase / debug 模板还残留 `main-repo-root` 孤键。统一模板为 snake 后，`normalizeKeys`（kebab→snake 归一层）随之删除。
3. **模板与类型互缺字段**：类型有模板无（`runtime.verify.test_source`——verify 技能在写；`runtime.design.outside_voice_report`——design 技能在写）、类型有无人用（`runtime.design.draft_dir`——全仓零引用，删）、模板有类型默认缺（createDefaultTaskState 的 verify 段缺 10 个字段、多个默认值与模板不一致）。

**state-next.ts 核对结论：无需改动**。nested/flat 双布局均真实存在（root-gitignore.ts:60），`skillForPhase` 映射为权威单一真相，无失效引用。

## Current State Analysis

### 死迁移层（assets 零引用，[COMPUTED] 探索代理全量 grep）

`task-state.ts` 中以下代码只服务于旧结构读取归一，技能层（assets/zh/skills、policies）对 `clarify` / `delivery` / `runtime.propose` / `workflow.tweak` / `workflow.normal` / `runtime.tweak` / `runtime.normal` / `workflow_state` / 顶层 `review_mode` / `build_mode` 的引用数为 **0**：

- `WORKFLOW_CHANNEL_FIELDS`、`asRecord`、`channelFieldFilled`、`foldChannelFields`、`channelHasData`、`flattenWorkflow`（:427-530）
- `migrateLegacyShape`（:536-632）及其在 `loadTaskStateFromFile` 的调用（:807）
- `TaskState` 顶层遗留字段 `review_mode` / `build_mode`（:354-356）、`context_compression`（:358，模板无、技能无、src 无读者；config.example.yaml 的 `context_compression` 是**项目配置**，存活，不受影响）
- `createDefaultTaskState` 里的 `context_compression: 'beta'`（:681）与 `runtime.design.draft_dir: ''`（:733）；`TaskRuntimeDesignState.draft_dir`（:114）类型字段——全仓仅类型+默认值+已删测试引用
- 头注释 :12-14「旧字符串、workflow.tweak/normal 折进」、:20-23「兼容归一」、normalizeKeys 文档串中已不存在的 `install-time / context-compression` 举例

### 键名漂移

| 文件 | kebab 键 | 证据 |
|---|---|---|
| state.example.yaml | `create-time` / `main-repo-root` / `worktree-dir` / `work-dir`（:19,22,25,28） | initPatches 写 snake（task-kind-layout.ts:126-127）；技能读写 `work_dir` snake（coding/plan/SKILL.md:60、specify/SKILL.md:551） |
| testcase-state.example.yaml:15、debug-state.example.yaml:14 | `main-repo-root` | 两文件其余键已是 snake（如 `create_time` :12），孤键无人读 |
| task-state.ts `normalizeKeys`（:385-398） | kebab→snake 归一层 | 模板统一 snake 后无存在必要 |

另两个实值问题：
- `work-dir: "<worktree-dir>/<change_id>"`：initPatches **不写** work_dir，占位符会一直留在实盘 state.yaml，而 plan/SKILL.md:60 依赖「work_dir 为空→回退推导」判定——占位符破坏回退。应改 `""`。
- `created_by_polaris_flow: none`（模板 :166）：类型是 boolean，唯一写入方 worktree.ts:164 写 `true`，技能零读取。改 `false`，注释删 `none` 枚举。

### 模板 ↔ 类型互缺

| 字段 | 现状 | 处置 |
|---|---|---|
| `runtime.verify.test_source` | 类型 :173 有、模板无、verify/SKILL.md:200,207,218,530,906,995 在写 | **补模板** |
| `runtime.design.outside_voice_report` | 类型 :113 有、模板无、design/SKILL.md:249 在写 | **补模板** |
| `runtime.design.draft_dir` | 类型有、模板无、**全仓零引用**（src 仅 task.ts/draft-create.ts 的局部同名变量） | **删类型** |
| PendingChild `mode/goal/non_goal/acceptance` | 类型 :62-70 有、specify/policies/task-split-precheck.md §5.1 指示写入、模板 :78-79 注释未提 | **补模板注释** |
| createDefaultTaskState.verify | 缺 risk_escalation_reason / build_command / test_command / test_source / codereview_status / codereview_report / test_result / test_slots / semantics_review / semantics_skip_reason | **补齐并对齐模板序** |
| createDefaultTaskState 其余默认值 | `language:'zh-CN'` vs 模板 `zh`；`mode:'sdd'` vs 模板 `normal`；`status:''` vs `in_progress`；`tdd_mode:''` vs `auto_by_task_type`；`build_mode:''` vs `inline`；`verify.constitution_valid:false` vs 模板 `""`（未判定）；`build.review_mode:''` vs `standard` | **对齐模板** |

### check_state_yaml_three_way.py 陈旧项

- sub_types 含 `"propose": "TaskRuntimeProposeState"`——该类型已不存在，正则永远 miss（:84）
- `cur_workflow_sub` 注释 `'tweak' | 'normal' | None`（:35）、:230「workflow.tweak.signals 一律是旧结构残留」注释措辞过时

### state-next.ts 核对（不改）

- nested/flat 双布局均真实：install/root-gitignore.ts:60 明示两种布局并存 → `resolveSkillNameSeparator` 双分支存活
- `skillForPhase` / `FAMILY_BY_KIND` 与 task-kind-layout.ts 阶段表一致；`isAutoTransitionEnabled` 读 `config.context_compression`（项目配置，存活）
- 头注释 :8-12 的历史段落指向 docs/specs/2026-09-19 设计文档 D13，属防回归记录，保留
- 已知行为缺口（**本次不改**）：state.yaml 读不到时静默 `NEXT: done`，而 assets/zh/policies/auto-transition.md:46-47 要求「读不到=故障回报用户」——行为变更超出本次清理范围

### 技能层

探索代理全量审计：migrateLegacyShape 覆盖的全部旧结构在 assets/ 中**零引用**，技能无需改动。

## Proposed Changes

### 1. assets/shared/templates/state.example.yaml

- :19 `create-time` → `create_time`；:22 `main-repo-root` → `main_repo_root`；:25 `worktree-dir` → `worktree_dir`；:28 `work-dir` → `work_dir`（:27 注释内 `<worktree-dir>` 同步改 `<worktree_dir>`）
- :28 值改 `""`（消除占位符破坏回退判定）
- :165-166 `created_by_polaris_flow: none` → `false`，注释改「可选值: true-是 | false-否；draft 阶段未创建为 false」
- runtime.verify 段（test_command 之后）补一行 `test_source: ""` + 注释「命令来源：config-读自配置，H16 执行期只读 | confirmed-确认 | corrected-修正（未固化到 config）」
- runtime.design 段补 `outside_voice_report: ""` + 注释（与 plan/tasks 段同款：「外部声音报告，可选值: openspec/changes/<change_id>/reviews/openspec-review-report.md（design 阶段）」）
- :78-79 pending_children 注释补：「子项可含 mode（建议档位）/ goal / non_goal / acceptance（供子任务 specify 澄清）」

### 2. assets/shared/templates/testcase-state.example.yaml / debug-state.example.yaml

- `main-repo-root:` → `main_repo_root:`（各 1 处）

### 3. src/core/config/task-state.ts

- 删除：`WORKFLOW_CHANNEL_FIELDS`、`asRecord`、`channelFieldFilled`、`foldChannelFields`、`channelHasData`、`flattenWorkflow`、`migrateLegacyShape`；`loadTaskStateFromFile` 去掉 `migrateLegacyShape` 调用；`normalizeKeys` 及其调用
- 删除 `TaskState` 的 `review_mode` / `build_mode` / `context_compression` 字段及注释；删除 `TaskRuntimeDesignState.draft_dir`
- `WorkflowMode` 收窄为 `'tweak' | 'normal' | 'strict'`（仅本文件 6 处引用，无外部赋值路径），注释删「历史值 full/sdd/bugfix 仍可读」
- 头注释重写：顶层 snake 字段列表（去 `context_compression`）、删「兼容归一」两段、补「模板顶层键已统一 snake，读取不做键名归一」
- `createDefaultTaskState` 对齐模板：`language:'zh'`、`workflow.mode` 默认 `'normal'`、`status:'in_progress'`、`tdd_mode:'auto_by_task_type'`、`build_mode:'inline'`、`verify.constitution_valid:''`；verify 段按模板序补齐 10 字段（test_source 含义注释同模板）；删 `context_compression` / `draft_dir`
- 附带收益：init 补丁（snake）此后命中模板现存键，不再追加重复键

### 4. scripts/check_state_yaml_three_way.py

- sub_types 删 `"propose"` 项；:35 注释改 `cur_workflow_sub = None`；:230 注释改「workflow 无两段子路径（唯一合法嵌套为 mode_change.{before,after,reason}）」

### 5. test/ts/task-state.test.ts

- 头注释覆盖清单更新（删 kebab 兼容、旧结构归一两项）
- 「createDefaultTaskState 含新结构骨架」：断言改 `mode:'normal'`、`status:'in_progress'`、`tdd_mode:'auto_by_task_type'`、`build_mode:'inline'`、`language:'zh'`、`build.review_mode:'standard'`、`verify.constitution_valid:''`，补 verify 新字段抽查、断言无 `draft_dir` / `context_compression`
- 「load 兼容 kebab 键」→ 改名「patch 不丢未改字段」：fixture 删 `context-compression: beta` 行与对应断言
- 整体删除「旧扁平结构自动归一到 runtime.*」「旧 workflow.tweak / runtime.tweak 折进扁平 workflow」两个用例

## Assumptions & Decisions

- **不留旧文件兼容**（AGENTS.md 明规则 + 用户明确要求清理旧结构）：删除迁移层后，存量旧结构 state.yaml 的顶层 intention/clarify/review/delivery 等键加载后为未知键被忽略、不再归一；kebab 信息字段（main-repo-root 等）同理。技能层全部走现行路径，不受影响。
- `check_state_yaml_three_way.py` 属本清理的直接关联件（正解析 task-state.ts），纳入清理；其「模板 ⊆ TS」单向校验逻辑不变。
- skills / state-next.ts 经审计无需改动；auto-transition.md 的「读不到 state 应报错」行为缺口记录在案，不属本次。
- 不改 config.example.yaml（`context_compression` 属项目配置，存活）与 polaris.example.yaml（另一子系统，kebab 键自洽）。

## Verification

1. `pnpm build`（tsc 通过，验证 WorkflowMode 收窄无隐性赋值错误）
2. `npx vitest run`（全量；重点 task-state.test.ts / task-state-entry.test.ts / state-next.test.ts / workflow-entry.test.ts）
3. `python3 scripts/check_state_yaml_three_way.py`（三方一致性全过）
4. `pnpm lint && pnpm format:check`
5. 手工抽查：grep 全仓确认无 `runtime.design.draft_dir` / 顶层 `review_mode` 残留引用、模板无 kebab 键（`rg '^[a-z]+(-[a-z]+)+:' assets/shared/templates/*.yaml` 仅剩 polaris.example.yaml）
