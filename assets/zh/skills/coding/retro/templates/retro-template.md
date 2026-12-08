# 复盘报告

> **使用约定**：本模板由 `polaris{{SKN_SPR}}coding{{SKN_SPR}}retro` skill。 主代理读取本模板后，按节顺序填充；各节内容来源标注见行内注释。

- 范围：<overview|monthly|by-change> <补充：N 次 / YYYY-MM / change_id=…>
- 生成时间：<ISO8601>
- 配置 mode：<solo|team|未配置>
- 数据：metrics=<n> 文件；overrides=<n> 行；解析失败=<n>  [MACHINE_VERIFIED]

## 1. Scorer 趋势 [MACHINE_VERIFIED]

| 时间 | change_id | overall | audit-violation-rate | constitution-violation-count | test-coverage | complexity | doc-sync |
|------|-----------|---------|----------------------|------------------------------|---------------|------------|---------|
| … | … | … | … | … | … | … | … |

（overview：最近 N 行；可另附「按 change_id 桶」均值表）

## 2. Constitution 合规 [MACHINE_VERIFIED]

- 范围内 violations 合计 / checks 合计
- 按 change_id 分布（含「未归因」）

## 3. Override 分析 [MACHINE_VERIFIED]

- 总行数 / 可解析 / 未结构化
- 理由分布与反复项（无则写「无记录」）

## 4. 健康度仪表盘 [MACHINE_VERIFIED]

| 维度（scorer） | 最近值 | 健康度 | 环比趋势 |
|----------------|--------|--------|----------|
| audit-violation-rate | … | 🟢/🟡/🔴 | ↑/→/↓ |
| constitution-violation-count | … | … | … |
| test-coverage | … | … | … |
| complexity | … | … | … |
| doc-sync | … | … | … |

分级与环比规则见 SKILL.md Step 3（🟢 ≥80 · 🟡 60–79 · 🔴 <60，0–100 分越高越好；环比 ±5 内算持平，单条记录写「—」）

## 5. 改进建议 [LLM_SELF_CHECK]

1. …
2. …
3. …（可选）

## 6. 后续

- 继续度量：对进行中 change 跑完 `verify` 阶段（worktree 场景需经 `ship` 阶段合回主仓）
- 新变更：从入口技能重新进入（`tweak` / `normal` / `strict`）

## 约束速查

| 陈述类型 | 标记 |
|----------|------|
| 从 JSON / log 直接聚合的数字与表格 | `[MACHINE_VERIFIED]` |
| 改进建议与因果解读 | `[LLM_SELF_CHECK]` |

- 度量计算不得「估一个差不多的数」  
- 改进建议不得脱离 Step 3–4 的证据