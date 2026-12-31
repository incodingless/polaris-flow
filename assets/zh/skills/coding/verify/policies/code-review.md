# 独立代码评审 — 判据、SonarQube 与降级（verify 私有）

> 本文随 `verify` 安装（落在 `coding/verify/policies/`），不注入其他技能。
> 消费方：`verify/SKILL.md` Step 15（15.3 SonarQube / 15.4 判据与硬约束 / 降级决策）。Step 15 是这些口径的入口与唯一出处，本文是其展开源。
> 派发通用协议（能力/probe/锚定/回读）见共享 `./review-dispatch.md`； deeper 清单与报告模板唯一源 = `polaris{{SKN_SPR}}maintance{{SKN_SPR}}codereview`（类 A，不随 worktree），本文不复制其字段清单。

## 1. 评审判据（15.4，本步唯一出处）

**范围口径**（与 build Step 5 的去重，唯一出处）：build 的审查由**生成方**执行，Step 15 是**独立裁判**——聚焦「build 之后的新增改动 + 独立视角复核」，build 已审过且未再改动的 diff 不整份重审（verify Step 15 正文、exit-checklist §1 均引用本条，不另立副本）。

1. **正确性 + 边界** —— 逻辑错误；null/空/0/极大值/off-by-one/溢出；异常路径与错误处理
2. **安全** —— 注入（SQL/OS 命令）、越权、硬编码密钥、新增 unsafe/关闭校验
3. **规格一致性** —— 实现是否覆盖 specs 验收场景与 tasks.md 描述；是否有 tasks 范围外改动
4. **AI 幻觉模式** —— 幽灵导入（引用不存在的模块/符号）、缺失 await、永真/永假分支、重复条件、空 catch
5. **副作用与全局状态** —— 未声明的 I/O、隐式全局写入、跨模块隐式耦合
6. **模块边界**（scope.yaml 存在时）—— in_scope 改动是否新增对 out_of_scope 的引用（判据见 `./boundary-scope.md`）

需要更深清单（Java/Spring 专项、OWASP、代码异味）时由 subagent 加载 maintance codereview 的 references/；报告结构按该技能 templates/review-report.md（唯一源）。

## 2. 写进 constraints 的硬约束（15.4）

- 严重度只用 **Critical / Major / Minor / Nit**（rubric 源头见 maintance codereview references/review-rubric.md §严重级别定义）
- **每条发现必须带 `文件:行`**（自报告不是证据）；给不出定位的观察进「证据不足」，不写成缺陷
- **禁止修改任何源码与被审文件**；只输出报告（15.3 选 B 时允许扫描产生构建产物，按 §3 留痕）
- **报告按 maintance codereview templates/review-report.md 输出**（结构/字段/分级详略以该模板为唯一源）；模板 ★ 两行本步必填：`评审标识`＝task_id、`执行者`＝独立 subagent，「审查范围」行须写 base-ref 与变更文件数；15.3 选 B 时另在模板 §3「静态扫描门禁」节给出扫描结果与门禁判定
- 未覆盖的检查项写进模板「审查概览·审查覆盖」的未下结论项，不写成缺陷

## 3. SonarQube 扫描（15.3，用户决策点，派发前）

**为什么在这里问**：subagent 非交互（H13）问不出用户；扫描会写目标仓构建产物（`mvn sonar:sonar` 写 target/、`sonar-scanner` 写 .scannerwork/），不该让只读评审者自行决定跑不跑。决策由主代理在派发前完成，结论作为 flag 随 constraints 下传。

**决策点**（按 `./decision-point.md` 暂停，不得自动选）：

| 序 | 问题 | 选项 |
|---|---|---|
| 1 | 是否追加 SonarQube 扫描？ | A **不启用**（默认）→ 跳过，报告记「SonarQube 未执行（用户跳过）」/ B 启用 |
| 2 | （仅 B 追问）门禁规则 | A 质量门禁 FAILED（**默认**）/ B 存在 Blocker/Critical / C 仅新增问题 / D 仅记录不改结论 |

门禁规则语义与默认值以 maintance codereview Step 3「决策点 2/2」为唯一出处——本步只传名不复制定义。

**选 B 时**注入 constraints：`sonarqube: { enabled: true, gate_rule: "<quality_gate|blocker_critical|new_only|record_only>" }`，并附执行口径指针（不复制）：通道探测顺序（`mvn -B sonar:sonar` → `./gradlew sonar` → `sonar-scanner`）、凭据读取（SONAR_TOKEN 缺失即该通道不可用；地址读 SONAR_HOST_URL 或既有 sonar.host.url，不索要 token 明文、不新增配置文件）、范围收窄（`-Dsonar.inclusions=` 对齐 15.2 变更文件清单，不整仓全扫）、结果读取（`/api/qualitygates/project_status` + `/api/issues/search`）——全部按该技能 Step 3。

**副作用留痕**：执行者不得修改任何源码或被审文件；产物须在报告记一行（路径 + 是否已被 .gitignore 忽略），未被忽略的进 verify-report.md 审查覆盖，本步不清理。
**三项都探不到**（缺命令/缺 token/缺地址）→ 按 decision-point 停止条件报阻塞原因与恢复条件；不得伪造扫描结果，不得把 scripts/analyze.* 结论冒名 SonarQube。
**何时不问**：15.1 判定宿主无独立裁判能力、直接进降级决策时，本子步随之跳过。

## 4. 降级决策（无独立裁判能力时）

触发：`PLATFORM_DEGRADATION=inline|unsupported`、15.1 后宿主无可用 subagent、或派发返回 unsupported。**必须**按 `./decision-point.md` 暂停，不得自动选：

| 选项 | 动作 | 记录 |
|------|------|------|
| **A. 降级同会话自审** | 主代理按 §1 判据逐项自审 | 模板 ★ 行 `执行者` 写「**降级·非独立裁判**」；`independent: false`，供 retro 识别 |
| **B. 跳过本次代码评审** | 不产出报告 | 记 `skipped:no_independent_reviewer`，在 verify-report.md 与 state 留痕 |
| **C. 阻断回 build** | 停止，报阻塞原因与恢复条件 | 不得伪造「已评审」 |

- **禁止**默认选 A（A 是降级不是等价物）；**禁止**把 A 的结果描述成独立评审。
- 用户选 B 时不阻断（本步可选）；但 14.1 #6 / 14.2 与 Step 17 出口校验须能读到该跳过状态。