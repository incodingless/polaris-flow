# 审查模式选择 — 信号表与选项措辞（plan 私有）

> 本文随 `plan` 安装（落在 `coding/plan/policies/`），不注入其他技能。
> 消费方：`plan/SKILL.md` Step 4.3（审查模式决策点）。
> **决策点本身、state 写入命令与字段语义在 SKILL.md**；本文只承载判定信号表与发问措辞。推荐仅作回显，不代选。

## 1. 判定信号（基于 intention / fallback prompt + `requirement` 分级三字段，只列实际命中项）

**推荐 A（`per_batch`）— 每批生成后立即审查**，命中任一即倾向 A：

| 信号 | 说明 |
|------|------|
| 范围大 / 多模块 | Scope 跨 2+ 模块或子系统；或涉及多 capability / 多份 spec 预期 |
| 需求与选型仍脆 | intention 中待决问题多、备选方案争议大、或结论依赖未验证假设 |
| 高返工成本 | 后续批次强依赖前序决策（specs/design 易被 proposal 边界牵动）；希望尽早冻结，避免四件套齐了再大面积回滚 |
| 复杂 / 关键变更 | `current_tier` 为 `critical`，或涉及权限、数据迁移、对外 API 契约、合规 |
| 作者经验不足该域 | 主代理或用户对该领域不熟，需要分批纠偏 |

**推荐 B（`after_all`）— 生成完成后再整体审查**，未命中上表强信号且同时满足多项时倾向 B：

| 信号 | 说明 |
|------|------|
| 变更小而清晰 | 单模块、目标与 Non-goals 清楚、待决问题少或已关闭 |
| 低耦合四件套 | proposal→specs→design→tasks 预期改动面窄，跨批矛盾概率低 |
| 速度优先且可接受一次齐套返工 | 用户明确要快推；或 trivial / 文档型 / 配置型变更 |
| `current_tier` 为 `trivial` 或明确的小改 | 与上列一致时加强 B |

信号无法判定或冲突 → 推荐 A（分批审查成本高于事后大返工时更可控）。

## 2. 发问措辞（按 `./decision-point.md` 暂停，须带推荐）

```markdown
即将按批次创建 OpenSpec 制品（顺序：proposal → specs → design → tasks）。
是否在每一批生成后立即审查该批内容？
建议: <A 或 B>（依据见上方）
A. 是 — 每批生成后立即审查并冻结，再生成下一批（per_batch）
B. 否 — 四件套全部生成完毕后，再在 Step 5.2 统一整体主审（after_all）
```

停止等待用户选择。用户未回复前，禁止写入 `workflow.artifact_review_mode`、禁止进入 Step 4.4。

| 选项 | 写入 `state.yaml` | 后续 |
|------|-------------------|------|
| A | `workflow.artifact_review_mode: per_batch` | Step 4.4 走 policy §3.1（逐批派发 `openspec-artifact-generate-agent`）+ §4 批内审查 → 4.5 → 5.1 机械终检 → **仍进** Step 5.2 齐套主审 |
| B | `workflow.artifact_review_mode: after_all` | Step 4.4 走 policy §3.2（主代理 inline 生成，**跳过 §4**）→ 4.5 → 5.1 机械终检 → Step 5.2 为**唯一**制品主审 |