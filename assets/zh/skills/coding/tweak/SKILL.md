---
name: polaris{{SKN_SPR}}coding{{SKN_SPR}}tweak
description: "简单需求/改动开发工作流的入口：只声明档位，然后交给任务管理与调度技能 intake。适用于单模块 / 单文件的轻量改动，如改文案、调参数、小步功能 / 技术微调。不要用于：缺陷修复（由 debug 族承接）、跨模块设计、多 delta spec、需专项设计的需求（走 normal / strict）。"
version: 0.1
---

# coding 工作流入口 - 简单需求（tweak）

<HARD-GATE>
本技能**只声明档位**，然后把控制权交给 `intake`（任务管理与调度）。

- **禁止**在本技能内做任何任务判定、建任务、或产出任何阶段产物
- **禁止**把下方序列快照用于任何路由判定（唯一源 = 代码表 `src/core/runtime/tasks/task-kind-layout.ts` 的 `phasesForMode`；快照仅作展示，可能与代码表不同步）
- **禁止**在本技能内判断档位升降 —— 升 / 降档只在 `specify` **出口**发生
- **H8**：Step 入口输出状态行
</HARD-GATE>

## 本档序列（快照展示；判定一律以代码表为准）

`specify → tasks → build → verify → ship`（跳过 `plan` / `design`）

## 流程

### Step 0：设置产物语言

**执行**：`LANG=$(node "$PLUGIN_ROOT/scripts/get-language-name.mjs")`（输出语言显示名，如 `中文` / `English`）；退出码 `≠ 0` 时回退到当前用户请求语言。

### Step 1：交给任务管理技能

同会话加载 `polaris{{SKN_SPR}}coding{{SKN_SPR}}intake`，并在交接中**声明本次工作流**：

> 本次工作流 = **`tweak`**（简单需求）。
> 它作为 `intake` 的 `--mode`：`intake` 将按信号表**复核**（不跳过入口判档），粗判更高时输出非阻塞预警，权威判档在 `specify` 出口。

本技能到此结束 —— **任务的建立、档位落盘、阶段转交全部由 `intake` 执行**（见其 Step 1–4）。