# 意图调研结果

> **使用约定**：本模板由 `polaris{{SKN_SPR}}coding{{SKN_SPR}}tweak` 在升档转交时引用（`upgrade-check.md` §3.1 / `artifact-backfill.md` §2.1），用于把 `change-brief.md` 改写为 `intention.md`。主代理读取本模板后，按节顺序填充（各节内容按 `artifact-backfill.md` §1 映射表搬运，简报没有的节填「无」）；下方行内注释为节结构说明。

---

# 意图调研结果: <task_id>

## Reframe 历程
<!-- 来自 specify Step 3.1，一行 -->
- 原始诉求 X → 用户接受 Reframe 为 Y（或："用户拒绝 Reframe，保留原始 framing X"）

## 宪法对齐
<!-- 来自 specify Step 2，逐条对齐 Core Principle -->
- Principle 1: <如何对齐>
- Principle 2: <如何对齐>
- ...

## 前提
<!-- 来自 specify Step 3.3，用户已逐条确认的前提 -->
1. <前提原文>
2. <前提原文>

## 前提历史
<!-- 来自 specify Step 3.3，被拒绝/修改过的前提及其历史 -->
- <历史前提> → <修正后的前提>，原因：<...>

## 目标
<!-- 任务的需要达成的目标概述 -->

## 结论（架构 + 技术选型）
<!-- 来自 specify Step 3.2 用户选定方案 -->

### 架构
<...>

### 技术选型
<...>

## 备选方案
<!-- 来自 specify Step 3.2 未选方案 -->

### 方案 B（未选）
- 优点：…
- 缺点：…
- 拒绝理由：…

### 方案 C（未选）
- ...

## 任务范围（Scope）
- 包含：<...>
- 不包含：<...>

## 验收场景及标准
<!-- 来自 change-brief 的验收场景及标准节（映射见 artifact-backfill.md §1） -->

## 待决问题
<!-- openspec-explore 中悬而未决、留给 design 阶段消化的问题 -->
- <...>

## 下游约束
- <...>