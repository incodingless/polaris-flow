---
name: polaris{{SKN_SPR}}debug{{SKN_SPR}}diagnose
description: "缺陷修复-诊断与方案阶段，用户要求：复现某个缺陷、排查报错、帮我复现测试环境的异常、定位 bug 根因、分析报错调用链、设计修复方案、评估缺陷影响面、线上故障 / 生产故障处理、按 Jira 单号处理缺陷，或从缺陷修复入口命令进入时使用。"
---

# 诊断与方案 · 缺陷修复通道 · diagnose

<HARD-GATE>
- **禁止**在未做场景分流前就动手；场景（测试/生产）由**人指定**、不由 AI 推断，渠道分流结果决定通道（测试→`bugfix`，生产→`hotfix`），**不得**默认某一通道
- **Step 3 禁止写任何 state**（`state.yaml` / `workflow.yaml`）——运行态初始化统一在 Step 4；Step 3 只动 git，靠 git 状态自证与幂等采纳
- **禁止**信息缺项时靠推测补齐——缺项一次问齐（不逐条追问），仍缺则打回
- **禁止**改写、美化或转述用户给的证据；原始输出必须原样留存
- **禁止**测试通道复现失败仍继续——先补齐信息或补观测
- **禁止**「改代码试试」——那是赌博不是修复
- **禁止**把「根因其实是需求有误」当缺陷修（转 `coding/normal` / `coding/tweak`）
- **issue_id 优先用 Jira 单号**：用户提供 Jira 单号时**直接用单号**（不做 LLM 推荐命名、不追加日期前缀）；无单号才走 kebab-case 命名
- **Jira 读取兜底**：存在 Jira MCP 但读取失败、或未接入 Jira MCP → 明确告知用户并要求**手动补充问题单内容**，**禁止**凭空编造问题单字段
- **生产通道（channel=hotfix）专属**：生产保全已由**运维前置完成**、材料随 Jira 单提供——本技能**不抢先取证、不做平台拉取、不读生产环境**，按保全清单（`./templates/preservation-checklist.md`）**核对单内材料并登记落盘**，缺项按【索要】要求修复人补充；复现降为可选（成功加分、失败不阻塞）；出口以「时间线·影响面·变更清单三对齐」为准
- **深度分档（两通道，`depth`）**：Step 5 信息校验后按「自明性三问」判定 `trivial` / `standard`，**判定结果必须暂停等用户确认**——不得默认轻量；轻量档只裁「诊断深度」（假设枚举 / 排除记录 / 确认次数），通道加严项（保全、独立验证、回退路径、边界用例 ≥2 等）一律不省
- 场景分流（由人指定）与两通道边界见 `./policies/scene-routing.md`；产物契约见 `./references/artifacts.md`；能力分档见 `./policies/capability-tiers.md`；**停顿（暂停等用户选 / 信息索要 / 阻塞报告）见 `./policies/decision-point.md`**
- **H8**：进入与每个 Step 入口输出 `[polaris-flow 调试]缺陷修复 - diagnose <动作>`
</HARD-GATE>

**启动时必须先输出**：`[polaris-flow 调试]缺陷修复 - 进入诊断与方案：使用 polaris{{SKN_SPR}}debug{{SKN_SPR}}diagnose 技能。`

## 进入协议

1. 复用 SessionStart 注入的 `$REPO_ROOT` / `$PLUGIN_ROOT`；缺失则停止并报告阻塞原因（SessionStart 未注入环境变量），提示用户重启会话以触发 SessionStart。

## 流程

### Step 0: 设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。本技能所有提问与产出物均采用 `$LANG`。

### Step 1: 检查存量任务

```bash
if [ -z "$PLUGIN_ROOT" ] || [ ! -f "$PLUGIN_ROOT/scripts/workflow-entry.mjs" ]; then
  echo "PLUGIN_ROOT unset or hooks missing — restart session to run SessionStart" >&2
  exit 2
fi

ACTIVE_RESULT=$(node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" get-active-changes --kind debug --repo-root "$REPO_ROOT")
ACTIVE_EXIT=$?
echo "ACTIVE_EXIT=$ACTIVE_EXIT ACTIVE_RESULT=$ACTIVE_RESULT"
```

**输出解读**（读 `ACTIVE_RESULT` JSON 数组，元素为 `task_id`）：

| `ACTIVE_EXIT` | 含义 | 后续动作 |
| ------------- | ---- | -------- |
| 0 且数组非空 | 存在未完结缺陷任务 | 暂停等用户选 A/B/C/D（见下） |
| 0 且数组为空 | 无活跃缺陷任务 | 进入 Step 2 开启新任务 |
| 非 0 | 参数/环境错误 | 停止并报告阻塞原因（按 stderr） |

存在活跃任务时，**必须按 `./policies/decision-point.md` 暂停等用户选**（不得默认续写）：

- **A. 继续最近任务**：`task_id` = 列表最后一项 → 进入 Step 1.5
- **B. 选择一个**：列出所有 `task_id` 候选让用户选择之后，再发出以下询问：

  > 当前选择问题单 <task_id>，请确认以下操作：
  >
  > - **A. 续写当前任务**：进入 Step 1.5
  > - **B. 重新开始任务**：对当前目录执行下列命令后，进入 Step 2

  ```bash
  rm -rf "$REPO_ROOT/.polaris/tasks/$task_id"
  node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" delete-active --kind debug --skill diagnose --repo-root "$REPO_ROOT" --where-task-id "$task_id"
  ```
- **C. 丢弃所有**：对每个 id 执行下列命令后，进入 Step 2

```bash
for d in <ACTIVE_RESULT 列表>; do
  rm -rf "$REPO_ROOT/.polaris/tasks/$d"
  node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" delete-active --kind debug --skill diagnose --repo-root "$REPO_ROOT" --where-task-id "$d"
done
```

- **D. 取消退出**：结束本 skill

### Step 1.5: 读取任务进展，继续执行任务

读取 `$REPO_ROOT/.polaris/tasks/$task_id/state.yaml` 与任务目录下已落盘的产物，按**落盘产物**判定当前进展并进入对应步骤（**产物即状态**，不靠 `state.yaml` 的 `workflow.phase` 回推）：

| 判断依据（任务目录下已落盘产物） | 进入步骤 |
|---|---|
| `diagnose-brief.md` 缺失 | **Step 5**（信息校验；运行态已初始化，目录不重建） |
| `diagnose-brief.md` 已落盘、`rca-report.md` 缺失 | **Step 8**（根因分析；先确认 Step 3 工作区已就绪） |
| `rca-report.md` 已落盘、`tasks.md` 缺失 | **Step 9**（设计修复方案 + `tasks-lint`） |
| `tasks.md` 已落盘且过 `tasks-lint` | **推进与回流**（本阶段已完成，执行阶段推进） |
| 无法判定 | 按 `./policies/decision-point.md` 询问用户从哪一步继续 |

### Step 2：场景分流 + 收集问题单

#### Step 2.1 场景分流

按 `./policies/decision-point.md`询问用户，禁止代替用户选择：

> 本次缺陷发生在哪个阶段 / 环境？
>
> - **A. 测试阶段（bugfix）**：测试、提测、联调中发现的问题，尚未影响真实用户或真实数据。
> - **B. 线上阶段（hotfix）**：生产 / 线上 / 灰度真实流量中出现的问题，已影响真实用户或真实数据。

**两通道的加严差异以 `./policies/scene-routing.md` 的「bugfix vs hotfix 边界」表为唯一真相，此处不复述**。

#### Step 2.2 问题单接入（Jira 优先，手动兜底）

请用户提供 **Jira issue 单号**（如 `PROJ-123`）：

- **有单号**：
  1. **`issue_id` = Jira 单号**（仅对目录不安全字符做最小清洗，如空格→`-`，保留原单号可读性）
  2. 尝试调用 **Jira MCP** 读取问题单内容（标题 / 描述 / 复现步骤 / 预期结果 / 实际结果 / 环境 / 优先级 / 模块 / 附件等字段）：
     - **读取成功** → 把问题单内容结构化填入 Step 5 的四要素 / 三对齐**初始值**（原始内容原样保留，不转述、不摘要）
     - **未接入 Jira MCP 或读取失败** → 明确告知用户，要求**手动补充问题单内容**（标题 / 描述 / 复现 / 环境等），进入 Step 5 逐项补全
- **无单号**：
  - 要求用户手动补充问题单内容；`issue_id` 走 kebab-case + 日期前缀命名，**命名结果暂停等用户确认**（不得静默推断或自动落盘）

> 无论哪种路径，`issue_id` 在本步**定死**，后续 Step 4 初始化与下游各段直接复用，不再重新命名。

### Step 3：git 工作区准备（纯 git，零 state 写入）

产物（`.polaris/tasks/`、归档）始终落在**主仓库**；worktree / hotfix 分支只承载**代码改动**。

**本步不写 state**（见 HARD-GATE）。中断重进**先探测、幂等采纳**：`.worktree/<issue_id>/` 已存在、已在目标分支、或已检出 `hotfix/<版本号>` ⇒ 不重建、不切换、不重问版本号。

**入口快照**（进本步先执行一次，后续判断一律读它的 JSON 字段，不解读裸 git 命令；恒 exit 0）：

```bash
WS_RESULT=$(node "$PLUGIN_ROOT/scripts/git-workspace-status.mjs" "$REPO_ROOT")
WS_EXIT=$?
```

`$WS_RESULT` 字段：`gitflow_initialized`（是否已 git-flow 初始化）/ `feature_prefix`（功能分支前缀，未初始化为 `null`）/ `develop`（集成分支名，未初始化为 `null`）/ `current_branch`（当前检出分支）/ `dirty`（是否有未提交变更，含未跟踪）。

#### 3.0 切换前检查（任何分支切换之前执行）

1. 按入口快照的 `dirty` 字段判断当前分支是否有未提交变更（快照之后工作区若有新变化，以切换脚本内的脏检查兜底为准）
2. **干净** → 直接进入后续切换
3. **有未提交变更** → **暂停等用户选**（不得代做决定）：
   - **A. 手动提交**：用户自行提交（AI 不代提交），完成后继续
   - **B. 暂存（AI 代执行）**：

     ```bash
     node "$PLUGIN_ROOT/scripts/git-stash-push.mjs" "$REPO_ROOT" --message "polaris: <issue_id>"
     ```

     含未跟踪文件；**可恢复**——`git stash list` 查看，回到原分支后 `git stash pop` 找回。输出 `{"stashed":false}` 表示本就干净（幂等）。

#### 3.1 测试通道（bugfix）· 分支决策 + worktree（可选）

**分支决策**（按入口快照的 `gitflow_initialized` 字段分流）：

- **已启用 git-flow**（`gitflow_initialized: true`）：
  - 快照的 `current_branch` 以 `feature_prefix` 开头 → **暂停等用户选**：**A.** 基于该分支变更（目标 = 当前分支）/ **B.** 另选一个
  - 否则、或用户选 B → 列出**本地** feature 分支供选（前缀取快照的 `feature_prefix`，不写死），用户选定 → `target_branch`：

    ```bash
    node "$PLUGIN_ROOT/scripts/git-branch-list.mjs" "$REPO_ROOT" --prefix "$feature_prefix"
    ```

- **未启用 git-flow**：
  - **暂停等用户选**（显示当前分支名）：**A.** 在当前分支 `<name>` 上操作（目标 = 当前分支）/ **B.** 另选一个 → 列出全部本地分支供选，用户选定 → `target_branch`：

    ```bash
    node "$PLUGIN_ROOT/scripts/git-branch-list.mjs" "$REPO_ROOT"
    ```

**切换**：`target_branch` ≠ 当前分支 → 先走 3.0 切换前检查，然后：

```bash
node "$PLUGIN_ROOT/scripts/git-branch-checkout.mjs" "$target_branch" "$REPO_ROOT"
```

（已在目标分支时脚本幂等成功，不重复 switch。）

**worktree 询问（分支确定后必问）**：

> 是否为本次修复建立独立的隔离工作区（避免污染当前开发分支）？
>
> A. 是，创建隔离工作区（基于 `$target_branch`）
> B. 否，改动留在目标分支

用户选 A：

```bash
WT_RESULT=$(node "$PLUGIN_ROOT/scripts/worktree-create.mjs" "$issue_id" "$REPO_ROOT" --branch "$target_branch")
WT_EXIT=$?
```

- exit 0 → `$WT_RESULT` 含 JSON（`target_path` / `target_branch`），记下来供 Step 4 初始化写入；**后续代码改动在 worktree 里执行，产物仍写主仓库**
- exit 1 → **阻断**，stderr 有错误信息

输出 `[polaris-flow 调试]缺陷修复 - 隔离工作区已创建，检出分支：<target_branch>，工作区路径：<target_path>`。

用户选 B：不动 git（已在目标分支上），输出 `[polaris-flow 调试]缺陷修复 - 未创建隔离工作区，代码改动在 $target_branch 分支上进行。产物落主仓库。`

#### 3.2 生产通道（hotfix）· 询问版本号 + 基于主干建修复分支（必建，无 worktree 询问）

hotfix 分支按经典 git-flow 以**版本号**命名（`hotfix/<版本号>`），`closeout` 凭它合并、打 tag、回合——**无论是否启用 git-flow 都必须先取得版本号**（分支名需要它）；git-flow 是否启用只决定 `closeout` 的收尾动作。

1. 先走 3.0 切换前检查（建分支要从当前分支切走）
2. **询问版本号（必答，一次问清，不得默认）**：先取建议值——

```bash
VS_RESULT=$(node "$PLUGIN_ROOT/scripts/hotfix-version-suggest.mjs" "$REPO_ROOT")
```

   `$VS_RESULT` 含 JSON（`main_branch` / `prefix` / `latest_tag` / `suggested_version`）：`suggested_version` 非空 → 向用户展示「主干最新 tag 为 `<latest_tag>`，建议版本 `<suggested_version>`」并让用户确认或改写；为 null（主干无版本 tag）→ 直接请用户给出版本号。**不得手算建议值**（以脚本输出为准）。分支 `hotfix/<版本号>` 已存在 ⇒ 该版本已发过，**回本段重新询问**并提示「该版本分支已存在」。
3. 建分支：

```bash
HF_RESULT=$(node "$PLUGIN_ROOT/scripts/hotfix-branch-create.mjs" "<version>" "$REPO_ROOT")
HF_EXIT=$?
```

- `HF_EXIT != 0` → **阻断**，stderr 含失败原因（常见：分支已存在 / git 异常；脏工作区已被 3.0 拦在前面）。**报告阻塞原因与恢复条件**，收到用户回复再重跑本段。此处**不得伪造选项**——这不是决策点。
- `HF_EXIT == 0` → `$HF_RESULT` 含 JSON（`main_branch` / `hotfix_branch`），记下来供 Step 4（`<version>` = 分支名去掉 `hotfix/` 前缀）；输出 `[polaris-flow 调试]缺陷修复 - 已基于主干（<main_branch>）创建修复分支，分支名：<hotfix_branch>`

### Step 4：运行态初始化（state 收拢写入）

`issue_id`（Step 2.2）、`channel`（Step 2.1 由人指定）与 Step 3 的 git 结果，在本步**一次写全**。任务目录与 `state.yaml` 从本步开始存在：

```bash
node "$PLUGIN_ROOT/scripts/task-init.mjs" "$REPO_ROOT" --kind debug --task-id "$issue_id"
node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" append-active --kind debug --skill <channel> --channel <channel> --task-id "$issue_id" --repo-root "$REPO_ROOT"
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" --set channel=<channel>
```

按 Step 3 结果补写工作区字段：

**bugfix 且创建了 worktree**（取 Step 3 `WT_RESULT` 的 `target_path` / `target_branch`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" \
  --set git.worktree.created_by_polaris_flow=true \
  --set git.worktree.path="$target_path" \
  --set git.worktree.branch="$target_branch" \
  --set git.worktree.origin_repo="$REPO_ROOT" \
  --set git.worktree.status=active \
  --set runtime.plan.worktree_decision=created

node "$PLUGIN_ROOT/scripts/workflow-entry.mjs" update-active --kind debug --skill diagnose --where-task-id "$issue_id" --set worktree-path="$target_path"
```

**bugfix 未建 worktree**（改动在 `target_branch` 上，git 状态自证，不另记分支名）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" \
  --set git.worktree.created_by_polaris_flow=false \
  --set runtime.plan.worktree_decision=declined
```

**hotfix**：不写 worktree 字段、无 worktree 路径可同步（`patch` 以主仓当前分支为准）；**写入版本号**（`closeout` 凭它合并 / 打 tag / 回合，分支名 = `hotfix/<version>`）：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" \
  --set hotfix.version="$hotfix_version"
```

最后进入阶段：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" enter-phase \
  --repo-root "$REPO_ROOT" --task-id "$issue_id" --kind debug --phase diagnose
```

### Step 5：信息校验（分通道）

**优先用 Step 2.2 已拉取 / 已补充的内容**，缺项再一次问全、不逐条追问。

**测试通道（bugfix）· 四要素校验**——四项**全部就绪**才继续：
1. **复现步骤**（命令 / 输入 / 操作路径）
2. **实际结果**（报错信息、截图、异常栈、错误码）
3. **预期结果**
4. **环境版本**（分支 / commit、服务版本、配置、数据状态）

**生产通道（hotfix）· 故障信息核对（三对齐）**——运维提单时通常已采集，**先从 Jira 单摘录核对**，缺项向修复人要：
1. **时间线**（异常起始 / 扩散 / 峰值点）
2. **影响面**（受影响用户量 / 功能范围 / 损失等级）
3. **变更清单**（故障窗口内的代码发布 / 配置 / 依赖 / 数据变更）

变更清单技能可用 `git log` / `git blame` 自查补全（A 档）；单内无时间线 / 影响面时不得靠推测补齐。

#### 5.5 缺陷深度判定（暂停点，两通道）

**自明性三问**（信息在手后判定，**三条全中**才可判 `trivial`）：

1. 报错点**直接指向修复点**（栈顶即病灶：缺注解 / 缺转换器 / 字段名笔误 / 配置值写错）
2. 修复 **≤2 处、单文件**，无接口 / 数据 / 依赖变更
3. 回归范围 = 该接口**既有用例 + ≤1 条新增**

**暂停等用户选**（展示三问的逐条判定依据，不得默认轻量）：

> 依据以上信息，本缺陷符合「自明缺陷」三问（报错点即根因 / ≤2 处单文件 / 回归范围小），可走**轻量档**——跳过假设枚举与排除记录，直接单假设验证 + 极简 RCA，根因与方案合并一次确认。
>
> A. 走轻量档（`trivial`）
> B. 走标准流程（`standard`）

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" set \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" \
  --set runtime.diagnose.depth=<trivial|standard>
```

- **升档规则**：轻量档中途发现与三问不符（修复点超出 2 处 / 需动接口或数据 / 单假设被推翻且无下一候选）→ **立即升回 `standard`**，改写 state 并**补跑**被跳过的步骤（假设枚举从当前证据续做），不得在轻量口径下硬凑结论。

### Step 6：证据结构化 + 历史同类

- 从文本 / 日志 / 截图提取异常类型、报错文件、代码行、模块、触发请求；取不到的字段标 `未提供`，原始证据**原样保留**
- 历史同类：读 `$REPO_ROOT/docs/troubleshooting/INDEX.md`（不存在则跳过），按模块 / 异常类型 / 关键符号匹配；命中项作为后续根因分析的假设之一，**禁止**套用结论跳过根因定位

### Step 7：诊断档案落盘

#### 7.1 落盘问题档案

必读 `read_file` `./templates/diagnose-brief-template.md`，按骨架写 `$REPO_ROOT/.polaris/tasks/<issue_id>/diagnose-brief.md`（缺陷信息 + 四要素/三对齐 + 证据提取 + 复现段/保全材料登记段）。`issue_id` 为 Jira 单号时，在「缺陷信息」节记录单号与 Step 2 的读取来源。

**脱敏纪律**：凡展示或落盘的命令输出 / 日志 / 截图，密钥、token、认证头、内网地址等敏感值先替换为 `<REDACTED>`；凭证走环境变量（构建命令时引用 env，不把凭据写进档案）；引用长输出只取**有信号行**，不整段倾倒。脱敏后不足以定位时，向用户明说并索要。

#### 7.2 按通道收尾

**测试通道（bugfix）· 反馈回路（复现的升级目标）**

- **回路标准**：一条**已实际运行过**的命令（展示调用与输出），满足——
  - **红可命中**：断言的是**用户所述确切症状**（报错信息 / 错误输出 / 慢的具体表现），不是「没报错就行」；红错缺陷 = 修错方向
  - **确定**：每次跑同判；**快**：秒级不是分钟级
- **轻量档（`depth=trivial`）**：原始报错请求 / 调用**即红**——把它原样固化成一条可重复执行的命令作为回路（复跑一次并留存输出即可），**不走**下方构造手段清单的按序尝试与多轮收紧；回路标准不变（红可命中 + 确定）
- **构造手段（按序择宜，不限于）**：失败测试（单测 / 集成 / e2e，在能触及缺陷的任意缝隙）→ curl / HTTP 脚本打 dev server → CLI + 已知良好快照 diff → **重放真实 trace**（把真实请求 / 载荷 / 事件日志存盘，隔离重放）→ 一次性 harness（最小子集 + mock 依赖，单调用走缺陷路径）→ **属性 / 模糊循环**（「有时错」跑 N 次随机输入找失败模式）→ **二分 harness**（缺陷出现在两已知状态之间时，自动化「起于状态 X → 检查 → 重复」供 `git bisect run`）→ **差异回路**（同一输入跑新旧版本 / 两配置，diff 输出）
- **收紧**：有了回路就继续拧——更快（缓存 setup、砍无关初始化）、更锐（断言确切症状而非「不崩」）、更确定（钉时间 / 种子 / 隔离文件系统 / 冻结网络）。30 秒的抖动回路 ≈ 没有回路——继续收紧
- **偶发缺陷**：目标不是干净复现，是**提高复现率**——循环触发 100 次 / 并行 / 加压 / 收窄时序窗口；复现率提到可调试（如 ≥50%）即继续。**「偶发不得继续」只适用于复现率怎么都提不上去且无任何证据时**
- **防过早假设（硬规则）**：回路没建成前，**不读代码构建理论**——发现自己在建环前就开始读代码推根因，立即停下先建环
- 执行并把**原始输出**（含栈、错误码、时间戳；**落盘前脱敏**，见 7.1）原样粘入 `diagnose-brief.md`「复现」段；最小化到单点，逐步剥掉无关输入与依赖，**剩下的每项都必须是承重的**（去掉任意一项回路就转绿才算最小）
- **无法建环**：停下、显式声明，**列出已试手段清单**，向用户索要：(a) 能复现该缺陷的环境 (b) 脱敏现场产物（HAR / 日志转储 / 带时间戳录屏）(c) 加临时埋点的许可；**未建环不进入 Step 8**，不得无回路空想根因

**生产通道（hotfix）· 保全材料按单登记 + 三对齐（复现可选）**
- 必读 `./templates/preservation-checklist.md`，按清单**核对 Jira 单内已附材料并直接写入** `diagnose-brief.md`「保全材料登记」段（原始证据原样）；运维已前置保全，技能**不做平台主动拉取、不读生产环境**；单内未附的项标「未取得 + 原因」走【索要】向修复人要，拿到后由技能落盘
- 核对**时间线 / 影响面 / 变更清单三对齐**（三者能互相印证；优先从单内摘录，变更清单可 `git log` 自查补全）
- 复现**可选**：类生产 / 预发布能稳定复现 → 加分项写入「复现」段；无法复现 → 标注「未复现 + 原因」，**不阻塞**（靠证据充分性兜底，见 Step 8 根因分析）

#### 7.3 出口门禁

**测试通道（技能自证）**：四要素齐全 + 场景由人指定为测试 + `diagnose-brief.md` 落盘 + `state.yaml` 初始化 + **反馈回路达标**（红可命中确切症状 + 确定，或偶发缺陷复现率已提到可调试）。

**生产通道（技能自证）**：故障信息核对齐全 + 时间线/影响面/变更清单**三对齐** + 保全材料登记段已落盘（单内已有项 + 缺项及索要状态）+ `diagnose-brief.md` 落盘 + `state.yaml` 初始化（`channel=hotfix`）。复现为可选加分项，缺失不阻塞；类生产环境能建反馈回路时按测试通道同标准。

### Step 8：根因分析

> 本步目标：**先在 AI 内部把根因收敛成「单一假设 + 已验证」**；收敛失败才降级为「多候选 + 置信度」交人裁决（默认单一根因）。

#### 8.1 栈溯源

从报错点向上追完整调用链，定位**最早引入异常**的节点；区分「直接报错点」与「根本原因」，二者分开写清。

#### 8.2 变更关联

- `git log` / `git blame` 定位相关文件近期变更、配置变更、依赖升级
- 必须能说明「这次变更如何导致该现象」，否则只是线索

#### 8.3 单假设收敛（默认路径）

**轻量档（`depth=trivial`）**：**不做假设枚举**——报错点即根因假设，写明「`<path:line>` 是根因，因为 `<栈证据>`」，用**最小改动**验证一次（同下方 1.2 的验证方式）；验证成立 → 8.4 写**极简形态 A**；验证不成立、或冒出第二个可信解释 → **按升档规则回 `standard`** 补跑本步枚举。

**标准流程 · 先广度生成、再串行验证**：

0. **先内部生成 3–5 个可证伪假设并排序**，再开始验证——只生成一个会锚定在第一个看似合理的想法上。每个假设必须**可证伪**、写明预测：「若 `<X>` 是因，则 `<改 Y>` 会让缺陷消失 / `<改 Z>` 会让它更糟」；说不出预测的是感觉不是假设，丢弃或打磨。假设排序列表**展示给用户但不阻塞**——用户常有能即时重排的领域知识（「我们刚发过 #3 涉及的版本」）或知道哪些已排除；展示后即按序继续
1. **按排序一次只验一个假设**，不得叠加多个修复：
   1. 形成**单一**明确假设：「我猜 `<path:line>` 是根因，因为 `<依据>`」
   2. 用**最小改动**验证该假设（改一行能验就只改一行，只用测试 / 脚本 / 请求验证，不修真实代码）
   3. 验证成立 → 收敛成功，进入 Step 8.4 产出**形态 A（单一根因）**
   4. 验证不成立 → 写进 `diagnose-brief.md`「被推翻的假设」，**换排序中的下一个假设**重来，不得在旧假设上叠加第二个修复
   5. 排序假设验完仍无法稳定验证，或证据不足无法排除 ≥1 个替代假设 → 判定**收敛失败**，进入 Step 8.4 产出**形态 B（多候选）**——形态 B 直接以第 0 步的排序列表为骨架补置信度与解释范围

#### 8.4 产出

1. 回填 `diagnose-brief.md`「排查过程与假设」段（试过的假设 + 被推翻的假设）
2. 必读 `./templates/rca-report-template.md`，`mkdir -p ".polaris/tasks/<issue_id>/reviews"` 后生成 `.polaris/tasks/<issue_id>/rca-report.md`：
   - **收敛成功** → 写形态 A（单一根因 + 收敛依据）
   - **收敛失败** → 写形态 B（多候选 + 置信度 + 解释范围 + 待人裁决）
   - **轻量档** → 写**极简形态 A**（见 `./templates/rca-report-template.md` 对应节）：报错点 = 根因 + 栈证据 + 修复一句话 + 最可疑替代解释一条

#### 8.5 出口门禁

**技能自证 + 人确认**：

- 形态 A（单一根因）：报错点 ≠ 根因 + 解释全部现象 + ≥1 排除记录 + 每个结论能在档案中找到对应证据
- **轻量档（极简形态 A）**：报错点 = 根因 + 栈证据对应 + 最可疑替代解释已给出；**不要求排除记录**
- 形态 B（多候选）：≥2 个候选、每个带置信度与依据 + 明确「待人裁决」需人补的证据

然后**暂停等用户确认根因**（选项：A 正确进入方案 / B 存疑回 Step 8 补证据 / C 场景有误改走其他通道）。**此点无条件必停**——唯一例外：轻量档（`depth=trivial`）将本确认与 Step 9.5 的方案确认**合并为一次暂停**（在 9.5 一次问清根因与方案，此处不停）。

用户回复后**回填** `diagnose-brief.md` 的「根因确认」段（`A 正确:<ISO>` / `B 存疑:<理由>` / `C 场景有误:<通道>`）——恢复清单据此判断门禁是否已过，**不得**只留在会话记忆里。

### Step 9：设计修复方案

#### 9.1 最小修复方案 + 影响面

- 只改与缺陷直接相关的代码路径，明确「改 / 加 / 删」与「**不做什么**」
- 影响面逐项判断：上游调用方、下游依赖、关联模块、对外接口、共享数据结构
- **生产通道（channel=hotfix）**：同步设计**回退路径**（代码回滚 + 数据回滚脚本 + 特性开关）并写进方案；回退路径作为**发布物料**的一部分，随发布包 / SQL 脚本一并交运维评审与执行（运维在隔离环境经发布平台操作，研发不直连生产）；不具备回滚条件 → 本段不过

#### 9.2 回归范围

按影响面列出必须复跑的既有用例 / 场景；回归范围**只增不减**，用户要求缩小范围时在报告记录该决定与风险。

#### 9.3 方案对比（存在 2 条以上可行路径时）

列出 2–3 方案 + 各自代价（改动面 / 风险 / 回归成本），按 `./policies/ask-question-react.md` 让用户选；未选方案与拒绝理由写进报告。唯一路径 → 跳过本步。

#### 9.4 生成 tasks.md + tasks-lint

- 必读 `./templates/tasks-template.md`
- 任务数 ≤5；TDD 标注规则：写回归/写修复/跑回归 → `<!-- TDD 任务 -->`；简报补全/报告整理/归档 → `<!-- 非 TDD 任务 -->`；至少 1 个 TDD 任务
- 修复方向（改/加/删、影响面、回归范围）**定稿在 `tasks.md` 的 Goal / Root Cause / Regression Scope**，不另写回 brief

```bash
node "$PLUGIN_ROOT/scripts/tasks-lint.mjs" ".polaris/tasks/<issue_id>/tasks.md"
```

- lint 真实校验项见 `./templates/tasks-template.md` 末节；「任务数 ≤5」「路径相对」lint 不校验，须自行核对
- 不通过 → 修 `tasks.md`；仍不通过则阻塞

#### 9.5 用户确认修复方案（阻塞点）

**轻量档（`depth=trivial`）· 根因 + 方案合并确认**（即使唯一路径也必停——轻量档没有独立的根因确认点）：

> 极简 RCA：报错点 `<path:line>` 即根因（`<依据>`）；修复方案：`<改什么>`；回归范围：`<…>`。
>
> A. 根因与方案都认可，开始修复
> B. 根因存疑，升回标准流程补 RCA（重跑 Step 8 标准路径）
> C. 方案要改（说明后重新确认）

用户回复后**回填** `diagnose-brief.md` 的「根因确认」段（`A 正确:<ISO>`）与「方案确认」段（`A 可接受:<ISO>` / `C 改方案:<理由>`；选 B 走升档规则）。

**标准流程 · 技能自证 + 人确认（仅分叉时）**：方案符合最小变更 + 影响面与回归范围已列 + tasks-lint 通过。存在分叉时**暂停等用户确认「方案可接受」**（A 开始修复 / B 换方案 / C 范围过大转 normal）；唯一路径时跳过。

用户回复后**回填** `diagnose-brief.md` 的「方案确认」段（`A 可接受:<ISO>` / `B 换方案:<理由>` / `C 转 normal`；唯一路径跳过时写 `auto:<ISO>`）。

## 推进与回流

过门禁后推进到 patch：

```bash
node "$PLUGIN_ROOT/scripts/task-state-entry.mjs" complete-phase \
  --repo-root "$REPO_ROOT" --kind debug --task-id "$issue_id" \
  --phase diagnose --next-phase patch
```

运行 `state next`，`read_file ./policies/auto-transition.md`，按**层级 C 模板**「只告知」一套输出阶段完成提示；
状态行与「恢复」行取下方值：

```text
[polaris-flow 调试]缺陷修复 - 阶段完成，状态已落盘。
恢复：先读 .polaris/tasks/<issue_id>/ 的 diagnose-brief.md 与 rca-report.md（有 tasks.md 一并读），再从下一步技能的 Step 0 开始。
```

- 复现不稳 / 三对齐缺项 → 原地补信息，**不**推进；无证据偶发 → 停止，不推进
- 范围超界（跨 3+ 模块 / schema 变更 / 数据迁移 / 对外 API breaking）→ 停止，转 `coding/normal`（保留 rca-report 与 tasks.md 作输入）

## 上下文压缩恢复

重载：`issue_id`（= `task_id`）、`channel`（`bugfix` / `hotfix`）、`depth`（`runtime.diagnose.depth`，缺省 `standard`）、`worktree_path`、任务目录下已落盘的产出
（`diagnose-brief.md` / `rca-report.md` / `tasks.md` / **门禁确认**回填）、`state.yaml` 的 `runtime.diagnose`、停在哪一步。

- **恢复依据就是落盘产物** —— `state.yaml` 只存身份与指针、不存进度（产物即状态）
- 停在 **Step 1–2（存量检查 / 分流 / 问题单）** → 已建任务按 Step 1 的存量分支续跑，不重复建目录
- 停在 **Step 3（git 工作区准备）** → git 状态自证：worktree 目录已存在 / 已在目标分支 ⇒ 幂等采纳，不重建；然后补 Step 4 初始化
- 停在 **Step 4（运行态初始化）** → `set` 幂等，未写齐的字段补写即可，不重跑 git 准备
- 停在 **Step 5–7（信息校验 / 深度判定 / 证据结构化 / 档案落盘）** → 读已落盘的 `diagnose-brief.md`，从未补齐的节续做；停 在 **Step 5.5** → state 已有 `runtime.diagnose.depth` 则采纳不重问，否则重新发起判定询问
- 停在 **Step 8（根因分析）** → 从未补齐的假设 / 排除记录续做，**不重做**已验证的收敛（轻量档按其极简口径续做，不补做枚举）
- 停在 **Step 9（设计修复方案）** → 只补 `tasks.md` 与 `tasks-lint`，**不重做**根因分析
