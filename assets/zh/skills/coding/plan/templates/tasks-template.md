# tasks.md 模板与规则（polaris-flow 工作流）

> **重要**：
> - **plan** 阶段生成四件套前，必须 `read_file` 重读本文件（产出**粗骨架** tasks）—— `per_batch` 下由 `openspec-artifact-generate-agent` 通过派发的 `materials` 读取，`after_all` 下由主代理读取。
> - **tasks** 阶段在 design 完成后**覆写**同一路径的 `tasks.md` 为可执行细计划；每次覆写前必须再次 `read_file` 本文件。

## 模板正文（plan 初稿 / tasks 覆写须按此格式）

```markdown
# {{CHANGE_ID}} — 实施任务计划

> **执行入口**：本计划由 **build** 阶段通过 `/opsx:apply` 在 implementer subagent 内逐 task 执行。
> **规划入口**：细计划由 **tasks** 阶段按 writing-plans（骨架模式）覆写；plan 仅提供粗骨架。


**目标**：{{GOAL_ONE_SENTENCE}}

**架构**：{{ARCHITECTURE_2_3_SENTENCES}}

**技术栈**：{{TECH_STACK}}

---

## 1. {{TASK_GROUP_NAME}}

- [ ] 1.1 {{TASK_NAME}}  <!-- TDD 任务 -->

  **文件**:
  - 创建 / 修改: `{{IMPL_PATH}}`
  - 单元测试: `{{TEST_PATH}}`

  **接口**:
  - 调用方: {{PRIOR_SYMBOLS_OR_NONE}}
  - 提供方: {{EXPORTS_FOR_LATER_TASKS}}

  - [ ] 1.1.1 写失败测试：`{{TEST_PATH}}`
  - [ ] 1.1.2 验证测试失败（运行：`{{TEST_COMMAND}}`，确认失败原因是缺少功能）
  - [ ] 1.1.3 写最小实现：`{{IMPL_PATH}}`
  - [ ] 1.1.4 验证测试通过（运行：`{{TEST_COMMAND}}`，确认所有测试通过，输出干净）
  - [ ] 1.1.5 重构：移除重复 / 改善命名 / 抽提 helper（保持所有测试通过）

- [ ] 1.2 {{TASK_NAME}}  <!-- 非 TDD 任务 -->

  **文件**:
  - 修改: `{{PATH}}`

  **接口**:
  - 调用方: {{PRIOR_SYMBOLS_OR_NONE}}
  - 提供方: {{EXPORTS_OR_N_A}}

  - [ ] 1.2.1 执行变更：`{{PATH}}`
  - [ ] 1.2.2 验证无回归（运行：`{{VERIFY_COMMAND}}`，确认输出干净）
  - [ ] 1.2.3 检查变更完整性（无遗漏文件、无未更新引用）

## 2. {{NEXT_TASK_GROUP_NAME}}

（按需追加任务组，编号连续）

---

## N. 文档同步 (REQUIRED — 必须为最后一组)

- [ ] N.1 同步 `openspec/changes/<change-id>/design.md`：记录实施过程中的技术决策、与设计的偏差、关键实现细节
- [ ] N.2 同步本 `tasks.md`：检查所有顶层任务及子任务的 checkbox 状态；将已完成但仍为 `[ ]` 的条目标记为 `[x]`（每次更新只改 `[ ]` → `[x]`，禁止修改任务描述文字）
- [ ] N.3 同步 `openspec/changes/<change-id>/proposal.md`：若 scope/impact 与原 proposal 有偏差，更新对应章节
- [ ] N.4 同步 `openspec/changes/<change-id>/specs/*.md`：若 requirements 在实施中有调整，更新规约文件
- [ ] N.5 Final review：确认所有 OpenSpec 四件套（proposal/design/specs/tasks）反映实际实施结果
```

---

## tasks.md 强制规则（plan 初稿与 tasks 覆写均必须遵守）

### 1. 任务类型判定与标注

- 新功能 / Bug 修复 / 含分支逻辑的实现 → TDD 任务（5 步）
- 配置修改 / 重命名 / 文档更新 / 依赖升级 / 构建脚本 / 纯模板与脚手架 → 非 TDD 任务（3 步）
- 无法判断时**默认按 TDD 任务处理**
- 每条 task 必须以 HTML 注释形式标注类型：`<!-- TDD 任务 -->` 或 `<!-- 非 TDD 任务 -->`

### 2. 子任务顺序固定

- **TDD 任务**：写失败测试 → 验证 RED → 写最小实现 → 验证 GREEN → REFACTOR（顺序不可调换）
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

### 7. 执行批次与分批边界（plan 初稿与 tasks 覆写均适用，lint 机判）

- `## N.` 任务组即执行批次，**编号必须连续**（1..K，Documentation Sync 恒为最后一组）
- **单批顶层任务 ≤ 8**：超出按依赖序拆成两个连续批次（lint 机判 + 主审复核）
- 批次按依赖拓扑分层：Consumes 为空的任务进最早批；后任务不得 Consumes 未完成批次的产物
- TDD 任务的用例清单与五步子任务整体归本批，不跨批

---

## 与 plan / plan / lock / build 的契约

| 上游消费方 | 期待 tasks.md 提供什么 |
|------------|----------------------|
| **plan** 阶段 | 按本模板生成**粗骨架**（可过 lint）；细粒度留给 plan |
| **tasks** 阶段 | **覆写**为可执行细计划（Files + Interfaces + TDD/非TDD + 可复制命令）；跑 `tasks-lint`；再派 `tasks-review-agent` |
| `tasks-review-agent`（由 plan 派发） | 评审粒度、依赖排序、可执行性、测试缺口；写入 `reviews/tasks-review-report.md`，**评审期间不直接改 tasks**；消化与改写由 plan skill 完成；可选 Outside Voice（`openspec-ov-review-agent`） |
| **build** 阶段（implementer 跑 `/opsx:apply`） | 按 task 顺序逐条执行；通过 `<!-- TDD 任务 / 非 TDD 任务 -->` 决定子步骤节奏；apply 负责更新 checkbox |
| verify / audit | 实施完成后对照产物；audit 可不读 tasks，只看代码改动与产出 |