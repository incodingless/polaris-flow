# 评分与验证模式 — metrics 聚合、加权、等级与 verify_mode 判定（verify 私有）

> 本文随 `verify` 安装（落在 `coding/verify/policies/`），不注入其他技能。
> 消费方：`verify/SKILL.md` Step 8（覆盖率打分 + metrics 聚合 + 等级）与 Step 9（verify_mode 判定）。
> scorer 脚本调用、mkdir/TS 命令、state 写入命令在 SKILL.md；本文承载 JSON 结构、加权规则、等级映射与模式判定表。
> 两轴复核判据唯一源 = `./complexity-review.md`；风险 glob 兜底 = 共享 `./risk-signals.md` §3。

## 1. metrics 单文件结构（Step 8.2）

```json
{
  "timestamp": "20260525-074800",
  "task_id": "<task_id>",
  "mode": "solo",
  "audit": { "violations": 0, "total_checks": 12 },
  "overall_score": 90,
  "scorers": [
    {"scorer":"audit-violation-rate","score":100,"reason":"..."},
    {"scorer":"constitution-violation-count","score":100,"reason":"..."},
    {"scorer":"test-coverage","score":85,"reason":"..."},
    {"scorer":"complexity","score":78,"reason":"..."},
    {"scorer":"doc-sync","score":92,"reason":"..."}
  ]
}
```

- `audit.violations` / `audit.total_checks` 来自 Step 6.1 Constitution 审计。
- `scorers[]` 由两块拼成：Step 6.2 的 4 个 + Step 8.1 的 `test-coverage`。
- 🔴 `mode` 取值 = `.polaris/config.yaml` 的 **`kind`**（solo | team），**不是** state 的 `workflow.mode`（取值 sdd|tweak|normal|bugfix|strict，永不等于 solo）——按后者读会永远走 team 分支。
- 覆盖率产物缺失（项目单测没开覆盖率）：记 `reason: 无覆盖率产物`，该维按缺失写入报告——不得伪造分数，也不为它改项目单测命令。

## 2. Overall Score 加权聚合（Step 8.3）

```
overall_score = round( Σ(score_i × w_i) / Σ(w_i) )
```

- `w_i` 取自配置 `[scorer.weights]`（`.polaris/config.yaml` 或项目约定）；整段缺失 → 全部 `1.0`。
- `w_i = 0` → 该 scorer 不参与 overall，但仍写入 `scorers[]`。
- `Σ(w_i) = 0` → `overall_score = 0`，reason 注明「所有 scorer 权重为 0」。
- 负权重 → 按 `1.0` 处理并警告。

## 3. 得分等级（Step 8.4）

```
if kind == solo:
  score_level = (overall_score < thresholds.solo.warn_below) ? "low" : "high"
else:  # team
  score_level = (overall_score < thresholds.team.block_below) ? "low" : "high"
```

- **solo**：低分仅告警，可继续验证。
- **team**：低分 → `runtime.verify.blocked: true`，需用户 override（记 overrides.log）后才可继续；未 override 禁止出口通过。
- 本步只产出 `score_level`；「规模小但得分低 → 升格」的判定在 Step 9 消费它（不在此处改模式）。

## 4. verify_mode 判定（Step 9，强度的唯一出口）

输入 = 规模启发式 + `score_level` + 风险轴复核。影响面：Step 10 探哪些槽 / Step 13 是否跑功能 / `no_framework_policy` 处置 / Step 14 选哪份清单。一处定、后面全用。

**启发式基础档**（满足任一 → `full`，否则 `light`）：

| 信号 | 阈值 |
|------|------|
| `tasks.md` 任务条数（`- [x]` / `- [ ]`） | > 3 |
| delta/specs 下 capability 目录数 | > 1 |
| 相对 base 的变更文件数 | > 8 |

变更文件数优先用 build 以来的提交区间；任务均已提交致工作区 diff 低估时，用 `detailed-design.md`/plan 头信息 `base-ref`（若有）或 `git merge-base` 与主干估算（`git diff --stat <base-ref>...HEAD`）。

**补强（一）—— 消费 Step 8 `score_level`**：

| 基础档 | `score_level` | 最终 `verify_mode` |
|---|---|---|
| 未命中（小改动 → light） | `low` | **full**（升格） |
| 未命中（小改动 → light） | `high` | light |
| 命中 → full | 任意 | full |

**两轴复核（两段式第二段）—— 只升不降**：用 build 以来 diff 复核深度轴+风险，按 `./complexity-review.md` §二~§四（深度轴用 diff 判、风险一票语义判断、glob 兜底沿用 `risk-signals.md` §3）。取 `risk_level' = max(Step 1 读入值, 本次复核值)`——只升不降（下调须用户按 decision-point 显式确认）。`requirement.complexity_level` 本步不重判（实现侧不改需求幅度）。

**补强（二）—— 消费复核后 `risk_level'`**：

| `risk_level'` | 最终 `verify_mode` |
|---|---|
| `critical` | **full**（一票覆盖基础档） |
| `standard` / `trivial` | 沿用补强（一）结果 |

必须在此处定格：Step 10 按最终模式决定探不探 smoke 槽。agent 或用户仍可随时按 decision-point 改为 light|full。