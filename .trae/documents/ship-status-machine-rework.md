# ship 状态机重构：完结三标志 + `ship.archive_*` 字段改名全链路同步

## Summary

按用户定义的 **ship 完结三标志**（① 代码已提交（worktree/主仓功能分支）② harness 产物已合回主仓 ③ openspec 归档已落定）重构 `runtime.ship.status` 状态机，并把用户已在模板中改名的 `ship.archive_*` 四字段同步到 TS 类型、ship SKILL、policy 与设计文档。终值用模板枚举 `completed`（废除越界值 `delivered`）。

已确认决策（AskUserQuestion）：
- **归档维度语义**：仅归档成功（A 成功）写 `completed`；A 失败 → `failed`；C 跳过 → `skipped`；B 暂不 → 保持 `in_progress`
- **取值对齐模板枚举**（`in_progress | completed | failed | skipped`），不用 `delivered`
- Step 3 保留不动（用户未表达删除意图；上轮推荐已呈报）

## Current State Analysis

1. **模板（用户已改，作为唯一真相起点）** `assets/shared/templates/state.example.yaml:410-434`：
   - `status`: `in_progress | completed | failed | skipped`，默认 `none`
   - `harness_sync_result`（原`harness_sync`）、`harness_archive_dir`（原 `archive_dir`）
   - `openspec_archive_result`（原 `archive`）、`openspec_archive_path`（原 `archive_path`）、`openspec_archive_error`（原 `archive_error`）
   - `backfill`、`started_at`、`finished_at` 不变
2. **SKILL/代码全是旧名**：
   - ship SKILL.md：Step 5 命令块 L173-185、说明 L188、注释 L191（`delivered`）、6.1 呈现 L224（`delivered`）、6.2 表 L238-239、6.3 L245-246、Step 7 摘要 L277、7.1 L294 区域（`archive=failed`）
   - `src/core/runtime/tasks/task-state-types.ts:164-175`（`TaskRuntimeShipState`）
   - `src/core/runtime/tasks/task-state.ts:213-221`（`createDefaultTaskState` ship 块）
   - `assets/zh/skills/coding/ship/policies/artifact-backfill.md:111`
   - `docs/design/coding-workflow-flows.md` ship mermaid L480-515（L494 `delivered`；整段还画着已删除的「4.2 脏检查」与旧合回顺序，另有 L485 `git add -A -- . ':!.polaris'` 与现行提交范围漂移）
3. **三方一致性校验已彻底失效**（实测 exit 1）：`scripts/check_state_yaml_three_way.py:21-23` 读 `src/core/config/task-state.ts` / `config/task-state-types.ts`——4.5 拆分后实际在 `src/core/runtime/tasks/`。不修则本次改名无校验保护。
4. **writer/reader 盘点**（改名安全边界）：`ship.archive_*` 旧名的 writer = ship SKILL（Step 5/6.2/6.3）+ artifact-backfill.md；reader = ship SKILL（6.2/6.3/7.1/摘要）。`harness-sync.mjs`、`dashboard/src`、`test/ts` 均无引用。
5. **其他通道模板死字段**（共享类型有对应但无任何 SKILL writer / 代码 reader）：
   - `debug-state.example.yaml` closeout 块 `archive_dir`（`archive_verified` 是否死字段执行时单独 grep 后决定，不盲删）
   - `testcase-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_path` / `archive_error`
   - `prototype-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_error`（无 path）
   - `prd-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_path` / `archive_error`
6. **语义冗余（接受不删）**：归档维度语义下 `status` 与 `openspec_archive_status` 同构（completed↔archived / in_progress↔deferred / skipped↔skipped / failed↔failed）。保留两个字段：`status` 是阶段通用状态（与 verify/build 块同构、dashboard 通用展示），`openspec_archive_status` 是挂 path/error 同前缀的自解释明细。SKILL 双写保证一致。

## Proposed Changes

### 1. `scripts/check_state_yaml_three_way.py` — 修 TS 路径错位（改名的前提）

- `TS_TASK_STATE` → `src/core/runtime/tasks/task-state.ts`
- `TS_TASK_STATE_TYPES` → `src/core/runtime/tasks/task-state-types.ts`
- 修后立即跑通（确认基线绿），再进行后续改名

### 2. `src/core/runtime/tasks/task-state-types.ts` — 类型改名

`TaskRuntimeShipState`（L164-175）：

| 旧 | 新 |
|---|---|
| `archive_dir?: string` | `harness_archive_dir?: string` |
| `archive?: string` | `openspec_archive_status?: string` |
| `archive_path?: string` | `openspec_archive_path?: string` |
| `archive_error?: string` | `openspec_archive_error?: string` |

注释按两个维度重写：harness 合回（快照目录）vs openspec 归档（状态/路径/错误）。

### 3. `src/core/runtime/tasks/task-state.ts` — createDefault 缺省同步

ship 块（L213-221）：`archive_dir: ''` → `harness_archive_dir: ''`；`archive: 'none'` → `openspec_archive_status: 'none'`；`archive_path: ''` → `openspec_archive_path: ''`；`archive_error: ''` → `openspec_archive_error: ''`。

### 4. `assets/zh/skills/coding/ship/SKILL.md`（version 0.9 → 0.10）— 状态机重构

**Step 5（L169-191）**：合回完成、归档未落定 → `in_progress` + `started_at`：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding \
  --set runtime.ship.status=in_progress \
  --set "runtime.ship.started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --set "runtime.ship.harness_sync=<synced|partial_failure|skipped_no_source|deferred_archive_conflict|n/a>" \
  --set "runtime.ship.harness_archive_dir=<.polaris/archive/<task_id>|空串>" \
  --set "git.worktree.status=<removed|main>" \
  --set workflow.phase=ship
```

- 删 `archive=` / `archive_path=` / `archive_error=` 三行预清空（openspec 域归 Step 6 全权；重跑时 Step 6 重写覆盖，无残留实害）
- 删 `finished_at`（挪到 Step 6 终态；本步任务未完结）
- L188 说明：`runtime.ship.harness_archive_dir` 仅 `harness_sync ∈ {synced, partial_failure}` 时给路径
- L191 注释改：Step 5 写 `in_progress`（合回完成、待归档落定）；终态在 Step 6 按归档结果写入；中断恢复时 `in_progress` 即「停在归档询问」的判据

**Step 6.1（L224）**：呈现条件 `runtime.ship.status=delivered` → `runtime.ship.status=in_progress`。

**Step 6.2（L230-241）**：归档后写终态（走 task-state-entry set，与 Step 5 同口径）：

| 结果 | 写入 |
|---|---|
| 成功（含 warnings） | `openspec_archive_status=archived` + `openspec_archive_path=<path>` + `status=completed` + `finished_at=<date>`；warnings 追加到摘要 |
| exit ≠ 0 | 不做归档（openspec 目录原位）：`openspec_archive_status=failed` + `openspec_archive_error=<err>` + `status=failed`；摘要注明原因，不阻断收尾 |

**Step 6.3（L243-248）**：
- B → `openspec_archive_status=deferred`（`status` 保持 `in_progress`）；提示事后手动 `openspec archive <task_id>` 或 `/opsx:archive`
- C → `openspec_archive_status=skipped` + `status=skipped`

**Step 7 摘要（L277）**：`archive` 行改读 `openspec_archive_status`（已归档于 `<openspec_archive_path>` | 已延迟（B）| 已跳过（C）| 未归档（失败：`<openspec_archive_error>`））。

**7.1（L294 区域）**：`runtime.ship.archive=failed` → `openspec_archive_status=failed`。

**退出条件（L317-327）按三标志重构**：

- ① 代码已提交：Step 2.5 已处理（代提交 / 自行提交 / 工作区已干净）
- ② harness 产物已合回主仓：`harness_sync` 已落盘（worktree 模式 = sync 完成；工作目录模式 = `n/a`）
- ③ openspec 归档已落定：`openspec_archive_status ∈ {archived, deferred, skipped, failed}` 已写入，且 `runtime.ship.status` 终值与之对应（completed | failed | skipped；deferred 保持 in_progress）
- 其余条目保留（ship lock、Step 3 分支核对、5.5 补齐、6.5 发布物、7.1 已成功）

### 5. `assets/zh/skills/coding/ship/policies/artifact-backfill.md`（L111）

`runtime.ship.archive=failed`，写入 `archive_error` → `runtime.ship.openspec_archive_status=failed` + `runtime.ship.status=failed`，写入 `openspec_archive_error`。

### 6. `docs/design/coding-workflow-flows.md` — ship mermaid 重画（L480-515）

按现行 SKILL 重画该段，消除全部漂移：

- L485 提交范围：去掉 `':!.polaris'` 排除（现行 = 工作区全部改动，`.polaris/` 由项目 `.gitignore` 决定）
- L492-493：删「4.2 脏检查」节点；4.2 三步改为新顺序「主目录 git switch 回功能分支（失败阻断、worktree 未动可自愈）→ harness-sync 合回 → git worktree remove」
- L494：`runtime.ship.status=delivered` → 「状态写入 status=in_progress / harness_sync / harness_archive_dir」
- 归档节点（H5/H52）补终态写入分支：A 成功 → completed；失败 → failed；B → deferred（in_progress）；C → skipped
- L514 「4.3 的不可拆分」→ 4.2 新顺序说明（先切分支再合回：sync 写入不挡 switch；switch 失败时 worktree 未动，重进自愈）

### 7. 其他通道模板死字段删除

确认无 writer/reader 后删除（执行时对每通道 SKILL 再 grep 一次兜底）：

- `testcase-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_path` / `archive_error` 四行
- `prototype-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_error`（含注释行）
- `prd-state.example.yaml` ship 块：`archive_dir` / `archive` / `archive_path` / `archive_error`（含注释行）
- `debug-state.example.yaml` closeout 块 `archive_dir`：先 grep `closeout.archive_dir` / `archive_dir` 在 debug SKILL 的引用，确认死才删；`archive_verified` 同判

不删则 TS 类型改名后这些字段悬空且永无对应（项目规则：删除死路径，不留兼容层）。

### 8. CHANGELOG + 版本

- ship SKILL version 0.9 → 0.10
- `CHANGELOG.md` 0.23.0（未发版，继续并入）追加一条；「最后更新时间」用 `date "+%Y-%m-%d %H:%M"` 现取现写

## Assumptions & Decisions

- `status` 归档维度语义、`completed` 取值：用户已确认
- Step 3 保留不动：用户未表达删除意图（上轮已呈报作用与建议）
- `openspec_archive_status` 与 `status` 同构冗余：保留双写（用户模板已定；删字段需用户另行表态）
- 其他通道模板死字段：删除（项目规则「Remove obsolete paths」）
- `deferred` 时 `status` 停在 `in_progress` 且任务照常在 7.1 清理：与现有「归档失败不阻断收尾」一致，`in_progress` 终值无读者依赖（state 随 7.1 删除，归档事实由 `openspec_archive_status=deferred` 承载）

## Verification

1. `python3 scripts/check_state_yaml_three_way.py` → 修路径后基线绿；改名全链路完成后再次绿（规则 6 会抓 SKILL 中漏改的 `runtime.ship.*` 旧名引用）
2. `pnpm build`（TS 类型改名无编译错）
3. `npx vitest run`（全量 969+ 用例；执行前 grep `test/ts` 的 `ship.archive\|archive_dir` 确认无测试引用——已查无）
4. `pnpm format:check` + `pnpm lint`
5. 人工核对：ship SKILL 全文 `grep -n "archive" SKILL.md`——确认只剩新名；`grep -rn "delivered" assets/zh/skills/coding docs/design/coding-workflow-flows.md` → 零命中
