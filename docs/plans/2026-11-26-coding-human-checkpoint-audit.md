# coding 族人工检查点审计与优化

> 日期：2026-11-26 · 范围：`assets/zh/skills/coding/**` + 全局 `assets/zh/policies/decision-point.md`
> 依据：人工回路原则（human-in-the-loop），结合工作流目标与风险等级（`risk-signals.md` 档位映射）。

## 1. 审计结论

人工检查点体系是 coding 族工作流的强项：有全局统一协议（`decision-point.md`）、档位差异化（tweak 档派生 vs normal/strict 档询问）、「只升不降」风险闸门。但存在 **1 个致命闭环断裂（HV 人工验证节点）、若干冗余确认与审批职责不明**。

分五维度审查：**位置**（合理，但 HV 落点断裂）、**数量**（偏重，2 处冗余）、**触发条件**（多数清晰，1 处过宽）、**审批职责**（无全局角色模型）、**异常处理与反馈闭环**（较好，但 HV 收口缺失）。

## 2. 检查点全链路盘点

| 阶段 | 人工检查点 | 数量 | 档位差异 |
|---|---|---|---|
| intake | 恢复分发选任务、入口判档升级提示、孤儿 draft 裁决、ambiguous 追问 | 7 | 无 |
| specify | 3.0 探索问答、3.2 Reframe、3.3 选型、3.4 Premise、4.1 命名、5.3 整体确认、5.5 出口判档 | 7 | tweak 只留「一次理解确认 + 命名 + 整体确认」 |
| plan | 2.2 worktree、3.3 确认、4.3 审查模式、5.2 降级、5.3 OV、5.4 消化、6.1 深化决策 | 7 | normal 不提供 6.1 |
| design | 1 续写、3.3 方案确认、4.2 专项预检、5.1 降级、5.2 OV、5.3 消化 | 6 | 仅 strict |
| tasks | 1 续写、3 TDD 策略、7 主审降级、7.2 OV、8 消化、9.0 定稿 | 6 | tweak 豁免主审，改 9.0 人补 |
| build | 2 模式×3、3 agent 选择、HV 暂停、pause、5 审查降级、6 硬阻断 | 6 | tweak 模式派生 |
| verify | 2 dirty、3/10 命令×2、6.1 宪法、6.2 scorer、7.2 红名单、9 下调、14.2 漂移、15.3 sonar、15.6 降级、16 语义、失败决策 | 12 | 靠 verify_mode 分档 |
| ship | 3 分支、4.3 合并、4.5 冲突、6.1 归档 | 4 | 无 |

normal 档全流程约 20–24 次阻塞式确认。

## 3. 问题清单（分级）

### 🔴 致命

1. **HV 触发只局限在分批派发**。`build/SKILL.md` 的 HV 暂停检查（`<!-- HV-M 触发点 -->`）只写在 4.A.2（`batch_dispatch=true` 逐批循环），4.A.1 单批派发与 4.B inline 完全缺失。而 `build Step 2.3` 推荐规则「< 8 个任务 → 单批派发」使默认路径下 HV 全部失效。
2. **HV 验证收口在 verify 缺失**。`tasks/SKILL.md` 5.5 与 `tasks-template.md` 148 行承诺「verify Step 16 逐项签收 HV」，但 verify Step 16 实际内容只有业务语义确认 + UI 实物，没有回读 tasks.md 头部 HV 清单的动作。三环「tasks 布点 → build 触发 → verify 收口」中后两环均未闭环。
3. **审批职责无全局角色模型**。verify Step 16 内部有「配置确认者/验证者/裁决者」三角色切分，但未全局化；其余阶段审批人笼统写成「用户」，team 模式下「谁有资格 override 谁」模糊。

### 🟠 冗余 / 不一致

4. **plan 3.3 与 specify 5.3 对同一份 intention 双重确认**。specify 5.3 已整体确认并锁定，plan 3.3 又让用户「A 确认/B 回 specify」，增量价值低。
5. **intake Step 2「升级提示」不满足决策点定义**。它不落盘、不改任何状态（权威判档在 specify 出口），本质是预警，却按 decision-point 制造确认。
6. **build `review_mode` 可派生却仍询问**。off/standard/thorough 与 `current_tier` 强相关，可档位派生，却违反「只是选强度的询问改由档位派生」的既有原则。

### 🟡 低

7. **specify 3.4 Premise 逐条确认粒度偏细**。3–5 条前提逐条「认可/不认可/不确定」，可合并为一次展示、一次选择。
8. **轮次上限分散**。reframe 2 轮、premise 3 轮、verify 3 次循环各写各的，无统一总则。

## 4. 优化计划

| 优先级 | 问题 | 动作 |
|---|---|---|
| 🔴 | HV 触发局限 | HV 暂停上移到 build Step 4 共同出口，不分派发模式；单批模式退化为「全部完成后一次 HV」 |
| 🔴 | HV 收口缺失 | verify Step 16 增补回读 HV 清单逐项签收 |
| 🔴 | 审批职责不明 | decision-point.md 增补检查点→角色矩阵 |
| 🟠 | plan 3.3 冗余 | 降级为仅在缺失/缺节时阻断 |
| 🟠 | intake 升级非决策点 | 改非阻塞预警 |
| 🟠 | review_mode 可派生 | 按 current_tier 派生，留覆盖入口 |
| 🟡 | premise 粒度偏细 | 一次展示全部前提、一次选择 |
| 🟡 | 轮次上限分散 | decision-point.md 统一总则 |
