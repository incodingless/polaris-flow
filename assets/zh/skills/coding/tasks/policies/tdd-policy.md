# TDD 策略 — 选项、标注规则与例外（tasks 私有）

> 本文随 `tasks` 安装（落在 `coding/tasks/policies/`），不注入其他技能——别处写 `./policies/tdd-policy.md` 是坏引用。
> 消费方：`tasks/SKILL.md` Step 3（策略选择）与 Step 5.2（标注规则）。
> **档位分叉（谁询问、谁派生）的唯一源在 SKILL.md HARD-GATE 档位表**，本文不复制。

## 1. 策略选项（仅 `normal` 档询问）

询问前必须向用户说明：TDD 决定的是 **tasks.md 里每条顶层任务的子步骤形态**（TDD = 用例清单 + 5 步 / 非 TDD = 3 步），不是 build 阶段再选的全局开关；build 将严格按标注执行。

| 选项 | 写入值 | 含义 | 适用 |
|------|--------|------|------|
| **A**（默认推荐） | `prefer_tdd` | **按任务类型标注**：新功能 / Bug 修复 / 含分支逻辑 → `<!-- TDD 任务 -->`；配置 / 重命名 / 文档 / 依赖升级 / 纯脚手架 → `<!-- 非 TDD 任务 -->`；无法判断 → **默认 TDD** | 大多数标准变更 |
| **B** | `require_tdd` | **从紧**：凡含行为或接口变更的任务一律 TDD；仅纯文档 / 纯文案可标非 TDD | 高风险、核心业务、安全相关 |
| **C** | `prefer_direct` | **从宽**：默认非 TDD（三步）；仅当 `detailed-design` 测试策略点名（若已深化）、或用户在本决策中另行指定的任务标 TDD | hotfix、探索性小改、明确不要求测试覆盖时 |

- 按 `./decision-point.md` 暂停询问；**推荐只能说明，不能代选**，选定前禁止进入 Step 4。
- `normal` / `strict` 档：不询问，档位派生 `prefer_tdd`（记录为「档位派生」，非用户选择）。

## 2. 标注规则（Step 5.2 消费；唯一源）

| `tdd_policy` | 标注规则 |
|--------------|----------|
| `prefer_tdd` | 逻辑/API/bugfix → TDD；配置/文档/脚手架 → 非 TDD；无法判断 → **默认 TDD** |
| `require_tdd` | 含行为或接口变更 → **必须 TDD**；仅纯文档/文案 → 非 TDD |
| `prefer_direct` | **默认非 TDD**；仅 detailed-design 测试策略点名（若已深化）或用户例外清单中的任务 → TDD |

用户声明的例外优先于默认规则。骨架模式须服从本表：`prefer_direct` 下不得把配置类以外的任务强行全部打成 TDD；`require_tdd` 下不得把含行为变更的任务标成非 TDD。

## 3. 例外清单

用户若要改**个别**任务的 TDD/非 TDD：在 Step 3 选 A/B/C 定总策略后，可在 Step 5 覆写前用 decision-point 追加例外清单；例外必须写进 tasks 标注，并在自审中可追溯。**禁止留到 build 再改策略。**

## 4. 续跑

若 `runtime.tasks.tdd_policy` 已存在：

- `normal` 档 → 展示当前值并按 decision-point 问是否沿用（沿用跳过改写；不沿用更新后再进 Step 4）。
- `strict` / `tweak` 档 → 直接沿用（档位派生值，不询问）。