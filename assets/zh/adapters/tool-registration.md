# Tool Registration — 统一工具与宿主映射

## 概述

技能、命令、policy 的源文件里**只写 Polaris 统一工具名**，不写宿主工具名。宿主工具叫什么、怎么调，只在一张表里维护，由**安装器**在落盘时展开成「本宿主怎么调」。源文件不改写。

**权威源**（本文件与它冲突时以代码为准）：

| 内容 | 唯一来源 |
|------|----------|
| 统一工具清单、各宿主工具映射表、展开文案 | `src/core/platform/tools.ts` |
| 展开与 lint 的执行位置 | `src/core/install/skills.ts`（技能 / policy）、`src/core/install/commands.ts`（命令） |

宿主工具清单文档只是参考资料、内容会更新；`src/` 下的代码不得引用它们，核实出的结论直接改进映射表。

## 统一工具

| 分组 | 统一工具名 | 用途 |
| --- | --- | --- |
| 流程工具 | `ask_user` | 向用户发结构化询问 |
| 流程工具 | `load_skill` | 加载另一个技能 |
| 流程工具 | `dispatch_subagent` | 派发子智能体 |
| 基础工具 | `read_file` `write_file` `edit` `glob` `grep` `execute_command` `web_search` `web_fetch` | 读写文件、执行命令、联网 |
| 仅白名单 | `search_codebase` `list_dir` | 只在 agent frontmatter `tools:` 里有意义 |

新增统一工具名的判据：**有技能、命令或 agent 需要点名它**。

## 两个占位符

与 `{{SKN_SPR}}` 同域：只在 `skills.ts`、`commands.ts` 两个安装函数里展开，别的安装环节不认。

| 占位符 | 写在哪 | 展开成 |
| --- | --- | --- |
| `{{TOOL:<统一工具名>}}` | 紧跟在统一工具名后的括号里 | 「本宿主怎么调」的一句话，见下表 |
| `{{TOOL_MAP}}` | 需要把宿主工具名换回统一工具名的地方 | 本宿主的「宿主工具名 → 统一工具名」归一表，一行文本 |

## 四种展开结果

| 该宿主的登记 | `{{TOOL:ask_user}}` 展开成 | 调用方应做 |
| --- | --- | --- |
| 直接调用 | `` `AskUserQuestion`，直接调用 `` | 直接调用 |
| 延迟工具 | `` `WebSearch`，延迟工具：先用 `ToolSearch` 查到它，再用 `DeferExecuteTool` 调用 `` | 先查再调；两个工具名按宿主登记 |
| 宿主没有 | `本宿主不提供，走文本降级模式` | 立即按降级动作处理，不发出调用 |
| 没有登记信息 | `宿主未登记：按宿主自带工具清单对应，调用失败再降级` | 先对应到同类工具再调用；对应不到或调用失败才降级 |

「没有登记信息」不等于「宿主没有」：只有明确登记为宿主没有，才允许不调用就降级。

## 源文件写法

```text
调用统一工具 `load_skill`（{{TOOL:load_skill}}）加载 `polaris{{SKN_SPR}}subagent-probe`
用统一工具 `ask_user` 发问（{{TOOL:ask_user}}）
```

agent 源文件的 frontmatter `tools:` 行同样只写统一工具名，安装时翻译成该宿主的白名单写法。

## 安装期 lint

与跨技能 `../` 引用、幽灵占位符走同一条路径，命中即阻断安装。覆盖技能目录、顶层 `policies/`、`commands/` 下的 Markdown：

| 违规 | 例子 |
| --- | --- |
| 写死宿主工具写法 | `use_skill(`、`ASK_TOOL_NAME`、`AskUserQuestion`、`ToolSearch`、`AgentTool`、「宿主原生 Task」 |
| 占位符用了没登记的名字 | `{{TOOL:nope}}` |

通用英文词（`Read`、`Task`）不在检查范围内，所以写正文时也不要拿它们当工具名用，一律写统一工具名。

## 已知缺口

- Claude Code 尚未登记工具映射：该宿主上全部展开成「宿主未登记」，agent 白名单沿用旧映射表的写法。
- Cursor 的加载技能入口未确认：`load_skill` 在 Cursor 上展开成「宿主未登记」。
- agent frontmatter `tools:` 字段在各宿主上的合法取值尚未实测：白名单写法暂沿用旧映射表，与运行时调用名是两套值，核实后逐条删除，删除即回落到与调用名一致。
