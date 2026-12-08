# 技术型需求的 coding 工作流调整方案

> 状态：方案稿。三个决策点（D4 / D6）待用户裁定后执行。
> 触发：业务型需求（用户可见功能）与技术型需求（封装二方库 / 业务组件 / 中间件）在现有 coding 工作流中的对象语义不匹配。

## 一、结论

现有 coding 工作流（`specify → plan → design → tasks → build → verify → ship`）从头到尾按「业务型需求」建模。技术型需求**不需要新开任务类型（kind），也不需要新开阶段序列**，区别只落在「对象从用户可见行为换成 API / 组件契约」。

差异通过一个正交维度 `requirement_type` 承载，在 `intake` 准入时判定落盘，各阶段技能按它分派澄清维度 / 规格措辞 / 专项面 / 验收语义 / 交付语义。

## 二、6 个业务导向假设（张力点）

| # | 位置 | 现状假设 | 技术型需求撞在哪 |
|---|---|---|---|
| T1 | `intake/requirement-admission.md` | 三分类只看「功能开发 / 缺陷修复 / 非开发输入」，对象要求是「目标行为 / 状态」 | 谓语「封装 / 沉淀」，对象「库 / 组件」，非用户可见行为 → 被误判为非开发输入遭拒绝 |
| T2 | `specify` Step 3.0 | 探索五维度全是用户 / 产品导向 | 技术需求真问题是 API 契约、封装边界、消费方、兼容性、错误语义 |
| T3 | `plan` → OpenSpec `specs` | specs = requirement + scenario，面向系统可见行为 | 二方库的可观察行为 = API 契约 / 不变量；纯内部重构无 spec 级行为变化 |
| T4 | `design` 专项预检 | 四专项全 DDD 业务建模（领域 / 数据 / 仓储 / Rest API） | 中间件 / 库需要并发安全、错误语义、依赖倒置、兼容演进、性能预算、可观测性 |
| T5 | 风险一票 | 资金 / 合规 / 安全 / 回滚 / 数据迁移 | 二方库真实风险 = 改签名下游全断、并发 / 性能回归 |
| T6 | `verify` / `ship` | 验收 = 功能分层评审；交付 = 归档 `.polaris/archive/` | 库 / 中间件验收是契约测试 + 兼容测试；交付物是发布物 + changelog + 语义化版本 |

## 三、`requirement_type` 字段定义（决策点 D4）

- **取值**：`business | technical` 两值。默认 `business`（存量任务无此字段时读端按 `business` 兜底，不破坏存量）。
- **落点（待裁定）**：推荐**顶层**，与 `kind` 平级。理由：`kind` 判「任务类型」，`requirement_type` 判「coding 内的需求性质」，是同一层级的分类维度；`workflow` 块是 mode 升降档的通道决策容器，`requirement_type` 不进它。
- **判定时机**：`intake` Step 2 入口判档（`requirement-admission`），任务初始化时落盘。

技术型（`technical`）判定信号（写入 `requirement-admission`）：

| 维度 | 判据 |
|---|---|
| 谓语 | 封装 / 沉淀 / 抽取 / 下沉 / 抽象 / 平台化 / 纯技术重构 |
| 对象 | 库 / 组件 / 中间件 / 模块 / SDK / 服务 / 基建（而非功能 / 页面 / 流程） |
| 交付物 | 可复用技术实体，消费方是开发者（而非终端用户） |

边界提醒：「封装业务组件」交付的是可复用组件，判 `technical`；其验收语义偏「组件 API + 业务语义」，但分类仍走 technical。

## 四、改动清单（A / B / C 三批，按风险递增）

### A 批 · 判据层（零结构改动）

| 项 | 文件 | 改动 |
|---|---|---|
| A1 | `intake/policies/requirement-admission.md` | 三分类扩四分类：新增「技术建设」态，放行并落 `requirement_type: technical`；不要求补「用户可见目标」，改问「消费方 / 契约 / 边界」 |
| A2 | `intake/policies/entry-tiering.md` + `specify/policies/implementation-complexity.md` §四 | 风险一票补两条：对外 API / 契约变更（下游不可控）、并发 / 性能敏感链路 |

源码护栏（`requirement_type` 落盘，`set` 命令无字段白名单，仅需三处）：

| 文件 | 改动 |
|---|---|
| `src/core/config/task-state.ts` | `TaskState` 接口加 `requirement_type?: string`；`createDefaultTaskState` 加默认 `business` |
| `assets/shared/templates/state.example.yaml` | 顶层加字段注释 |
| `src/core/config/task-kind-layout.ts` | `initPatches` 加 `requirement_type: 'business'`（intake 判定后覆盖） |

### B 批 · specify / plan 语义适配

| 项 | 文件 | 改动 |
|---|---|---|
| B1 | `specify/SKILL.md` Step 3.0 + `specify/templates/intention-template.md` | `technical` 走技术澄清维度（API 契约 / 封装边界 / 消费方 / 兼容性 / 错误语义 / 发布物）；intention「验收场景」对技术型换「契约验收 + 消费方验收」 |
| B2 | `plan/SKILL.md` Step 4.2 | `technical` 类型 specs 措辞切契约规范（MUST / SHALL 不变量 + GIVEN / WHEN / THEN 契约场景）；纯内部重构允许 `skip_specs`，不硬凑 |

### C 批 · design / verify / ship 补齐技术面

| 项 | 文件 | 改动 |
|---|---|---|
| C1 | `design/policies/detailed-design-precheck.md` + 新增技术组件专项模板 | 专项预检加「技术组件」面：接口契约、错误语义、并发安全、兼容演进、性能预算、可观测性 |
| C2 | `verify/SKILL.md` + `verify/policies/complexity-review.md` | `technical` 补契约测试 + 兼容性测试策略 |
| C3 | `ship/SKILL.md` + `ship/policies` | `technical` 交付物从「归档」扩展为「归档 + changelog 条目 + 语义化版本 + 发布说明」（边界见下） |

## 五、C3 发布语义边界（决策点 D6）

推荐：ship 识别 `technical` 后**只生成发布物**（changelog 条目 + 语义化版本建议 + 发布说明），归档照旧；**不自动执行 npm publish / 发版**。发布是外部动作，需版本管理策略，超出 coding 工作流职责，由人触发。

## 六、验证口径

- 判据改动后跑 26/26 技能测试通过方可提交（项目硬约束）。
- A 批补 `requirement-admission` 判定单测覆盖「技术建设」态；`task-state` 补 `requirement_type` 字段读写。
- 存量任务（无 `requirement_type` 字段）读端按 `business` 兜底，行为不变。
