# Cursor工具清单

这些工具由我在对话里发起函数调用：我给出工具名和 JSON 参数，运行环境执行后把结果交回，我再决定下一步。你用自然语言说明目标即可；点名工具只是可选提示。以下清单来自本会话已加载的工具定义。[KNOWN]

## 你怎么让我用

直接说要做的事，例如「在仓库里搜 `SessionStore` 的调用方」「跑这个模块的测试」「打开页面把改过的流程点一遍」。多个互不依赖的查询我会并行发出。需要写代码、跑命令、查文档时，我自己选工具，不必记参数。

## 本会话直接可调用的工具

| 工具              | 作用                            | 典型触发                     |
| ----------------- | ------------------------------- | ---------------------------- |
| `Read`            | 读文件（含图片）                | 要看某文件内容               |
| `Grep`            | 按正则搜文件内容                | 找符号、字符串、调用点       |
| `Glob`            | 按文件名模式找路径              | 找某类文件在哪               |
| `StrReplace`      | 精确替换文件中的一段文本        | 改已有代码                   |
| `Write`           | 写整个文件                      | 新建或整文件重写             |
| `Shell`           | 在工作区执行命令                | 编译、测试、git 状态         |
| `AskQuestion`     | 弹出结构化选择题                | 有几个明确选项需要你拍板     |
| `SendToCall`      | 在进行中的语音通话里说一句短话  | 仅当本轮标明通话进行中       |
| `GetDynamicTools` | 查询扩展工具的名称和参数 schema | 要用下面命名空间里的工具之前 |
| `CallDynamicTool` | 按 schema 调用某个扩展工具      | schema 已经核对过之后        |

`Shell` 默认在沙箱里跑：工作区可写，常见包管理和 Git 托管站可联网。更宽的网络或关闭沙箱要单独申请权限。破坏性 git 操作（强制推送、硬重置等）只有你明确要求才会执行。

## 扩展工具（先查 schema，再调用）

这些不在上面的直接列表里。我先用 `GetDynamicTools` 拿到该工具的参数说明，再用 `CallDynamicTool` 调用。

**代码与仓库**

- `user-codegraph` / `codegraph_explore`：从已建索引的代码图谱取符号定义、调用路径和影响范围。问「这段怎么走到那里」时优先用它。

**文档**

- `plugin-context7-context7`：`resolve-library-id`、`query-docs`。写依赖某个库/框架/CLI 的代码之前，先查当前文档，避免凭过期记忆编 API。

**浏览器（`cursor-ide-browser`）**

- 导航、快照、点击、输入、滚动、截图、锁标签页、CDP 检查。改了网页上看得见的行为时，用来把受影响的流程实际点一遍。

**Cursor 命名空间（按需加载）**

- `Task`：派子任务（探索代码、跑评审类子代理等）
- `TodoWrite`：拆多步任务并跟踪进度
- `WebSearch` / `WebFetch` / `XSearch`：搜网页、抓取 URL、搜 X
- `AwaitShell`：等后台命令结束，而不是空转 `sleep`
- `ReadLints`：改完代码后看诊断
- `SwitchMode`：在 Agent / Plan 模式间切换
- `GenerateImage` / `GenerateVideo`：生成图片或视频
- `Delete`：删除文件
- `EditNotebook`：改 Jupyter notebook
- `CreateGoal` / `UpdateGoal`：目标跟踪
- `FetchMcpResource`：读取 MCP 资源

MCP 命名空间若处于未登录状态，要先走该命名空间的认证，再重新查询并调用。