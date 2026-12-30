# tasks.md 模板与规则

> **重要**：
> - **plan** 阶段调用 `/opsx:propose` 生成四件套前，必须 `read_file` 重读本文件（产出**粗骨架** tasks）。
> - **tasks** 阶段在 design 完成后**覆写**同一路径的 `tasks.md` 为可执行细计划；每次覆写前必须再次 `read_file` 本文件。
> - 最终供 build / verify 消费的，以 **tasks 覆写后** 的版本为准。

## 任务粒度规则

tasks.md 支持两类任务：

| 类型 | 适用场景 | 子任务步数 |
|------|---------|-----------|
| **TDD 任务** | 新功能、Bug 修复、含分支逻辑的实现 | 用例清单 + 5 步（按清单写失败测试 → RED → 写最小实现 → GREEN → REFACTOR） |
| **非 TDD 任务** | 配置修改、重命名、文档更新、依赖升级、构建脚本、纯模板/脚手架 | 3 步（执行变更 → 验证无回归 → 检查完整性） |

**判定原则**：无法判断时**默认按 TDD 任务处理**。该判定结果以 HTML 注释形式标注在每条 task 后（`<!-- TDD 任务 -->` / `<!-- 非 TDD 任务 -->`），供 `/opsx:apply` 在 implementer subagent 内识别子步骤顺序。

---

## 执行批次规则（组 = 批次）

`## N.` 的 N 就是**执行批次号**。build 阶段按批次号**串行逐批派发 subagent**，每个 subagent 只实施一批，避免单个 subagent 上下文溢出。

- 批次按**依赖拓扑 + 文件关联**划分：Consumes 为空的任务归最早批次；依赖某任务 Produces 的任务排在其后；改同一文件 / 模块的任务合并同批。
- 单批顶层任务数 **≤ 8**；超限按依赖序拆成两个连续批次。
- 一条顶层任务的用例清单 + 子步骤（TDD 五步 / 非 TDD 三步）**整体属于该批次，不跨批**。
- 每批任务尽量改**相邻的文件**（缩小 subagent 要读的文件面）。
- build 执行时，implementer 会在组标题行下追加 / 原位更新一行 `> 批次时间：开始 <时间戳> · 完成 <时间戳>`（组级开始 / 完成时间，见 build skill 的「批次时间行」）。plan 初稿与 tasks 覆写**不得预写**该行；tasks.md 中已含该行 = build 已执行过该组。
- build 执行时，implementer 另在 `openspec/changes/<change-id>/execution-log.md` 为**每条二级任务（N.M）**维护一行执行时间（`| 任务 | 开始 | 完成 | 状态 |`：开始执行前写「开始 + in_progress」，全部子步骤勾完后补「完成 + done」，见 build skill 的「任务时间日志」）。plan 初稿与 tasks 覆写**不得预写**该文件；文件已存在 = build 已开始执行。

---

## 模板正文（plan 初稿 / tasks 覆写须按此格式）

```markdown
# {{CHANGE_ID}} — 实施任务计划

> **执行入口**：本计划由 **build** 阶段按 `## N.` 批次逐批派发 implementer subagent、每批通过 `/opsx:apply` 实施（见「执行批次规则」）。
> **规划入口**：细计划由 **tasks** 阶段按 writing-plans（骨架模式）覆写；plan 仅提供粗骨架。


**Goal**：{{GOAL_ONE_SENTENCE}}

**Architecture**：{{ARCHITECTURE_2_3_SENTENCES}}

**Tech Stack**：{{TECH_STACK}}

**人工验证节点（HV）**：{{涉 UI / 真实外部服务时列出；纯内部重构写「无」}}
- HV-1：{{验证动作（看什么 / 怎么触发）· 预期结果 · 验证人}}
- HV-2：{{验证动作 · 预期结果 · 验证人}}

---

## 1. {{TASK_GROUP_NAME}}

- [ ] 1.1 {{TASK_NAME}}  <!-- TDD 任务 -->

  **Files**:
  - Create / Modify: `{{IMPL_PATH}}`
  - Test: `{{TEST_PATH}}`

  **Interfaces**:
  - Consumes: {{PRIOR_SYMBOLS_OR_NONE}}
  - Produces: {{EXPORTS_FOR_LATER_TASKS}}

  **用例清单**（tasks 阶段枚举，按 `test-case-checklist.md` 的 6 大类）：
  | ID | 分类 | 场景（Given-When-Then） | 优先级 |
  |----|------|--------------------------|--------|
  | UC1 | 正常路径 | 给定合法输入，当调用时，应返回预期结果 | P0 |

  - [ ] 1.1.1 按清单写失败测试：`{{TEST_PATH}}`
  - [ ] 1.1.2 验证测试失败（运行：`{{TEST_COMMAND}}`，确认失败原因是缺少功能）
  - [ ] 1.1.3 写最小实现：`{{IMPL_PATH}}`
  - [ ] 1.1.4 验证测试通过（运行：`{{TEST_COMMAND}}`，确认所有测试通过，输出干净）
  - [ ] 1.1.5 重构：移除重复 / 改善命名 / 抽提 helper（保持所有测试通过）

- [ ] 1.2 {{TASK_NAME}}  <!-- 非 TDD 任务 -->

  **Files**:
  - Modify: `{{PATH}}`

  **Interfaces**:
  - Consumes: {{PRIOR_SYMBOLS_OR_NONE}}
  - Produces: {{EXPORTS_OR_N_A}}

  - [ ] 1.2.1 执行变更：`{{PATH}}`
  - [ ] 1.2.2 验证无回归（运行：`{{VERIFY_COMMAND}}`，确认输出干净）
  - [ ] 1.2.3 检查变更完整性（无遗漏文件、无未更新引用）

## 2. {{NEXT_TASK_GROUP_NAME}}

（按需追加批次，`## N.` 的 N = 批次号，按依赖拓扑连续编号）

---

## N. Documentation Sync (REQUIRED — 必须为最后一组)

- [ ] N.1 同步 `openspec/changes/<change-id>/design.md`：记录实施过程中的技术决策、与设计的偏差、关键实现细节
- [ ] N.2 同步本 `tasks.md`：检查所有顶层任务及子任务的 checkbox 状态；将已完成但仍为 `[ ]` 的条目标记为 `[x]`（每次更新只改 `[ ]` → `[x]`，禁止修改任务描述文字）
- [ ] N.3 同步 `openspec/changes/<change-id>/proposal.md`：若 scope/impact 与原 proposal 有偏差，更新对应章节
- [ ] N.4 同步 `openspec/changes/<change-id>/specs/*.md`：若 requirements 在实施中有调整，更新规约文件
- [ ] N.5 Final review：确认所有 OpenSpec 四件套（proposal/design/specs/tasks）反映实际实施结果
```

---

## tasks.md 强制规则（plan 初稿与 tasks 覆写均必须遵守）

### 1. 任务类型判定与标注

- 新功能 / Bug 修复 / 含分支逻辑的实现 → TDD 任务（用例清单 + 5 步）
- 配置修改 / 重命名 / 文档更新 / 依赖升级 / 构建脚本 / 纯模板与脚手架 → 非 TDD 任务（3 步）
- 无法判断时**默认按 TDD 任务处理**
- 每条 task 必须以 HTML 注释形式标注类型：`<!-- TDD 任务 -->` 或 `<!-- 非 TDD 任务 -->`

### 2. 子任务顺序固定

- **TDD 任务**：用例清单前置 → 按清单写失败测试 → 验证 RED → 写最小实现 → 验证 GREEN → REFACTOR（顺序不可调换）
- **非 TDD 任务**：执行变更 → 验证无回归 → 检查完整性

### 3. 文件、接口与命令必须可执行

- 文件路径相对项目根目录（如 `src/api/auth.ts`），禁止使用 `<...>` 占位符
- **Interfaces**（tasks 覆写后强制；plan 初稿鼓励填写）：Consumes / Produces 写清后续任务依赖的符号或路径约定
- 测试命令、验证命令必须可直接复制到终端运行
- **骨架模式**：tasks.md **不**贴大段实现代码（实现由 build 的 apply 完成）；必须写清行为与验证，禁止 TBD/TODO
- 路径中如出现占位符，必须明确标注用 `{{...}}`，生成时替换为真实值

### 4. Documentation Sync 强制要求

- DocSync **必须**作为最后一组（编号 N，N = 实施任务组数 + 1）
- 子任务为平铺检查项，不再展开二级子任务
- DocSync 内不做 commit / PR / merge 决策——这些动作交给 ship 阶段

### 5. YAGNI 原则

- 只列本次 change 实际需要的任务，不做推测性规划
- 禁止为"未来可能要做"预留占位任务

### 6. 禁止条款

- 禁止在子任务里添加 `git commit` 步骤（统一在最后由 ship 阶段处理）
- 禁止在未观察到测试失败的情况下编写 TDD 任务的实现代码（N.M.2 必须在 N.M.3 之前完成）
- 禁止跳过 REFACTOR 步骤（即便代码已干净，也必须显式确认"无需重构"）

### 7. 人工验证节点（HV）

- 涉真实外部服务 或 有最终用户可见 UI 的 change，头部「人工验证节点」清单按场景列点：每个用户可见的核心场景、每个关键外部调用**各 ≥ 1 个 HV**；纯内部重构（零 UI / 零真实服务）写「无」并在 Goal 说明
- HV 是**规划布点**（哪些实物必须人看），verify 的 Step 16 是**验证收口**（先机器后人工，逐项签收）——HV 列出即须在 verify 阶段逐项闭环，不另起炉灶
- HV **不写触发时机、批次标题不加触发标记**：build 不为人工验证暂停

---

## 与 plan / tasks / build / verify 的契约

| 上游消费方 | 期待 tasks.md 提供什么 |
|------------|----------------------|
| **plan** 阶段 | 按本模板生成**粗骨架**（可过 lint）；细粒度留给 plan |
| **tasks** 阶段 | **覆写**为可执行细计划（Files + Interfaces + TDD/非TDD + 可复制命令）；跑 `tasks-lint`；再派 `tasks-review-agent` |
| `tasks-review-agent`（由 plan 派发） | 评审粒度、依赖排序、可执行性、测试缺口；写入 `reviews/tasks-review-report.md`，**评审期间不直接改 tasks**；消化与改写由 plan skill 完成；可选 Outside Voice（`openspec-ov-review-agent`） |
| **build** 阶段（implementer 跑 `/opsx:apply`） | 按 `## N.` 批次逐批派发 subagent 执行；每批通过 `<!-- TDD 任务 / 非 TDD 任务 -->` 决定子步骤节奏；apply 负责更新 checkbox；另落「批次时间行」（组级）与 `execution-log.md`（任务级时间日志） |
| verify / audit | 实施完成后对照产物；audit 可不读 tasks，只看代码改动与产出 |

---
