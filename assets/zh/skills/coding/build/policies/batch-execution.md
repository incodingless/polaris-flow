# 派发执行细则 — implementer prompt 组装与时间记账（build 私有）

> 本文随 `build` 安装（落在 `coding/build/policies/`），不注入其他技能。
> 消费方：`build/SKILL.md` Step 4（4.A.1 / 4.A.2 的 prompt 组装；4.B 与 implementer 的时间记账）。
> **出口强校验、批次游标落盘、pause / error 与派发层失败规则的唯一源在 SKILL.md**（受契约测试锁定），本文不复制。
> implementer 的行为边界与返回契约在 `../assets/implementer-prompt.md`，本文只规定主代理侧的组装与记账口径。

## 1. 单批派发 prompt 组装（4.A.1，`batch_dispatch=false`）

先 `read_file "../assets/implementer-prompt.md"`，用「实施范围」块的**单批派发**行，删去分批派发行：

- `<task_id 或省略>` → Step 1 的 `task_id`（方括号命令写成 `/opsx:apply <task_id>`）
- 末尾追加（若模板未含）：

```text
Change: <task_id>
Tasks: openspec/changes/<task_id>/tasks.md
单批派发: 实施 tasks.md 全部任务（含 Documentation Sync）
TDD: 严格遵守 tasks.md 内每个 task 的 <!-- TDD 任务 --> / <!-- 非 TDD 任务 -->；禁止全局跳过 RED。
Review mode (final, by parent): <off|standard|thorough> — 你不必在 apply 循环内派发 reviewer。
workDir: <$WORK_DIRS 按 task_id 查得的实值（= state.yaml `work_dir`；为空回退：启用 worktree → worktree 根，否则主仓根）>
```

派发一个 fresh subagent（复用 Step 3 的 `dispatch` 结论），`prompt` = 组装结果。运行期间**不得干预**，只收最终汇报。

## 2. 逐批派发 prompt 组装（4.A.2，`batch_dispatch=true`，对每批 N）

先 `read_file "../assets/implementer-prompt.md"`，用「实施范围」块的**分批派发**行：

- `<task_id 或省略>` → Step 1 的 `task_id`（方括号命令写成 `/opsx:apply <task_id>`）
- `<批次号>` → N
- `<本批编号范围>` → `N.1 ~ N.M`（本组全部顶层任务编号）
- `<上游 Consumes 摘要>` → 本批任务 `Interfaces.Consumes` 汇总（上游批次已 Produces 的符号 / 路径，写全签名，让 subagent 无需重读上游实现）
- 末尾追加（若模板未含）：

```text
Change: <task_id>
Tasks: openspec/changes/<task_id>/tasks.md
本批: ## N（编号 N.1 ~ N.M）
TDD: 严格遵守 tasks.md 内每个 task 的 <!-- TDD 任务 --> / <!-- 非 TDD 任务 -->；禁止全局跳过 RED。
Review mode (final, by parent): <off|standard|thorough> — 你不必在 apply 循环内派发 reviewer。
workDir: <$WORK_DIRS 按 task_id 查得的实值（= state.yaml `work_dir`；为空回退：启用 worktree → worktree 根，否则主仓根）>
```

派发一个 fresh subagent（复用 Step 3 的 `dispatch` 结论），`prompt` = 组装结果。运行期间**不得干预**，只收最终汇报。

## 3. 时间记账（implementer 与 inline 主代理同口径）

### 3.1 组级：批次时间行（tasks.md 上唯一允许的额外写入）

`tasks.md` 每个 `## N.` 组标题下维护一行 `> 批次时间：开始 <时间戳> · 完成 <时间戳>`：

- 每组第一个 task 开始前取 `date +%Y-%m-%dT%H:%M:%S%z`，在该组 `## N.` 标题行下一行插入 `> 批次时间：开始 <时间戳>`（已存在则沿用，不重复插入）；该组全部 `[x]` 后原位更新补「· 完成 <时间戳>」。
- implementer 按 implementer-prompt 的「批次时间行」节落笔（单批 / 逐批均适用）；inline 由主代理按同口径落笔。主代理（`subagent_dispatch` 时）**不重复写**。
- 该行只是进度记账：不参与勾选校验、`tasks-lint` 不校验它。
- 出口校验纠正越界时：若受影响组的批次时间行已含「· 完成 <时间戳>」，同步移除完成段。

### 3.2 任务级：execution-log.md

执行过程中在 `openspec/changes/<task_id>/execution-log.md` 为每条二级任务（`N.M`，含 Documentation Sync 平铺项）维护一行 `| 任务 | 开始 | 完成 | 状态 |`：

- 开始执行前追加 `| <N.M> <任务名> | <时间戳> | — | in_progress |`（文件不存在先创建标题与表头；该任务已有行则沿用开始时间）；全部子步骤勾完后原位补「完成 + done」；paused / errored 时原位改状态列。
- implementer 按 implementer-prompt 的「任务时间日志」节落笔（单批 / 逐批均适用）；inline 由主代理按同口径落笔。主代理（`subagent_dispatch` 时）**不重复写**。
- tasks 阶段**不生成**该文件，首次执行时创建；不参与勾选校验、`tasks-lint` 不校验它。
- 出口校验纠正越界时：越界任务在 execution-log.md 的日志行一并删除。