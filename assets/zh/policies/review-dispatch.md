# 评审派发通用协议（跨技能共享）

> 本文件随安装注入每个叶技能的 `policies/`。只承载「评审类 subagent 派发」的**通用编排**（R1–R6）；
> 评审标准在各评审 agent 定义内，派发执行（D-0 / D-1 / D-2）在 `polaris{{SKN_SPR}}subagent-dispatch`——两者本文均不复制。
> **调用方**（当前：`coding/tasks` Step 7.1 / 7.2；plan / design / verify 后续迁移）在自身 SKILL 中给出参数表：
> `agent` / `降级策略` / `轮次字段与上限` / `task_description` / `materials` / `output_path`。
> 报告直写与回读的**契约句由调用方保留在其章节内**（受 `test/ts/coding-review-output-contract.test.ts` 锁定），本文提供展开规则。

## R1 能力结论与 probe

读 SessionStart 注入（`SUPPORTS_SUBAGENT` / `PLATFORM_DEGRADATION`；全量清单在 `$SUBAGENT_PROBE_CACHE`，勿假定 additionalContext 含 agents）：

- `PLATFORM_DEGRADATION=inline|unsupported` → 按调用方参数表的**降级策略**执行（阻断 / decision-point）；不得 inline 假评审；**不派发 → 不涉及 probe**。
- `SUPPORTS_SUBAGENT=true`（degradation 空）→ **仍须 probe（H10）**：调用 `polaris{{SKN_SPR}}subagent-probe`（传 `platform`）。
- **缺注入** → 调用 `polaris{{SKN_SPR}}subagent-probe`（传 `platform`；**优先读** `$SUBAGENT_PROBE_CACHE`，勿重复扫盘）；`inline` / `unsupported` → 同上降级策略。

## R2 路径锚定

- **类 A（skill 标准文档）**：恒锚**主仓根技能安装根**，不随 worktree。nested = `$PLUGIN_ROOT/<family>/<skill>`；flat = 项目 skills 下的 `polaris{{SKN_SPR}}<family>{{SKN_SPR}}<skill>`（记 `$skillRoot`）。目录缺失 → 阻断，提示 `polaris init/update`。
- **类 B（任务产物）**：锚 `$WORK_ROOT` = `$WORK_DIRS`（SessionStart 注入的 task_id → work_dir JSON map）按 task_id 查得的实值；查不到回退 state.yaml 顶层 `work_dir`（为空：worktree 模式 → worktree 根，否则主仓根）。**不得用 `$REPO_ROOT`**——worktree 模式下主仓没有本任务的 openspec 目录。
- 每项 material 须为主代理代入实值后**可直接读取的最终绝对路径**；subagent 端不做任何拼接。

## R3 派发前置

1. agent 文件存在性检查（init 已装到 `.<platform>/agents/`）；缺失 → 阻断，提示 `polaris-flow init/update`。
2. 准备报告目录（**必须先于派发**）：`mkdir -p "$WORK_ROOT/openspec/changes/<task_id>/reviews"`。
3. **轮次落盘**（调用方给出`轮次字段`时）：读现值（缺失按 0）→ **+1 写回** → 再派发；上限 = 调用方声明的来源。get / set 均走 `task-state-entry.mjs`（**禁止**直接编辑 `state.yaml`）：

   ```bash
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" get \
     --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --path <轮次字段>
   node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
     --repo-root "$REPO_ROOT" --task-id "$task_id" --kind coding --set <轮次字段>=<现值 + 1>
   ```

## R4 派发

调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-dispatch` 执行派发（D-0 工具判定 → D-1 路径引用型 / D-2 内容注入型，见该技能 `references/dispatch-execute.md`）。传入 `platform`、`agent`（probe 结果中对应 id 的项）、`task_spec`（`task_type` / `task_description` / `materials` / `constraints` / `language` 按调用方参数表）。

通用 constraints（调用方逐字保留）：`output_path` 由评审 agent **直接写入完整报告**，只回报结构化结果与路径，不贴正文；**除写入 `output_path` 指定的评审报告外**，禁止修改评审对象、输入材料或其他任何文件。

## R5 回读校验

只接受 `dispatch.status=dispatched`；`result.status=FAILED`、`artifact_path` 未指向本次 `output_path`、文件缺失或为空，均为本轮产出无效。

`read_file` 实际报告，只核对 `change_id`、调用方声明的结论字段（Verdict / STATUS）与 findings，随后消费结论；主代理**禁止代写、补写、格式化或覆盖报告**。无有效报告不得进入消化 / 完成步骤；合规报告中的业务结论（如 `BLOCKED` / `NEEDS_CONTEXT`）按调用方的消化表处理，不误判为传输失败。

## R6 失败处理

派发失败 / 超时 / 回读校验失败 → **不得静默重试、不得当作完成**；按 `./decision-point.md` 暂停，呈现失败证据与选项（重派 / 重试 / 阻断或接受跳过——选项集合由调用方按档位规则给出）。