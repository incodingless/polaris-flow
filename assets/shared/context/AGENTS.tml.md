# Agent 上下文

## 项目介绍

{{project_name}} {{project_description}}

完整的产品说明可在 `docs/context/PROJECT_FEATURE_OVERVIEW.md` 查看。

## Coding Standards

### File Size

- 限制文件大小不超过 **1000 行**，过大时拆分为小文件

### Linter

运行命令：`mvn checkstyle:check pmd:check stopbugs:check sonar:sonar`

- 修复所有警告后再提交
- 不要在没有正当理由的情况下禁用规则

### 提交规则 (Baby-Step Commits)

- 每个提交只做**一件事**（一个功能、一个 bug 修复或一个重构）
- 每个提交不超过 10 个文件，不超过 1000 行代码
- 使用 Conventional Commits 格式
- 包含相关的 **issue ID**

## 必做

- **Always** Add comments to the code to explain the purpose of the code.
- The code comments indicate the intention of the prompt words to facilitate understanding of the function.

## 禁止

- **Never** Write code without comments.

## 项目特定编码规范

读取 `docs/context/SPECIAL_CODING_CONVENTIONS.md` 了解详情。

## Navigation Guide

当处理特定模块时，请先阅读该模块的 AGENTS.md：

<!-- 这里生成子AGENTS.md导航地图 -->

## 代码检索规则

本项目已建立 CodeGraph 代码知识图谱（.codegraph/）。

- 凡是涉及代码探索的任务（查找符号定义、调用链、影响面分析、理解模块结构、跨文件定位），必须优先调用 codegraph 的 MCP 工具（如 codegraph_explore），而不是先用 grep/glob/逐个读文件。
- 仅当 codegraph 返回为空、索引缺失或工具不可用时，才回退到常规文件检索，并提示我运行 codegraph sync 更新索引。
- 精确读取某个已知文件的具体内容时，可直接读文件，无需走图谱。

## 每个会话开始时，做任何事之前先做以下内容：

1. 阅读 `SOUL.md` — 说明你的定位
2. 阅读 `USER.md` — 介绍你的合作伙伴
