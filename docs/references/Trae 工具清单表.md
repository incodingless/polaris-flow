

# Trae 工具清单表

完整工具清单：

**一、直接工具（可立即调用）**

| 类别   | 工具                                                         |
| ------ | ------------------------------------------------------------ |
| 文件   | `Read`（含图片）、`Write`、`Edit`、`DeleteFile`、`Glob`（文件名搜索）、`Grep`（内容搜索） |
| 执行   | `Shell`（命令执行，带沙箱）、`StopCommand`（终止命令）       |
| 任务   | `TodoWrite`（任务清单）、`AgentStop`（终止后台子智能体）、`SendMessage`（向子智能体发消息） |
| 交互   | `AskUserQuestion`（结构化询问，单次多 question + multiSelect）、`NotifyUser`（请求用户审阅文档）、`EnterPlanMode`（进入计划模式）、`browser_waiting_for_user_interaction`（浏览器控制权交接） |
| 上下文 | `new_context`（开新上下文窗口带交接备忘）、`ToolSearch`（检索延迟工具）、`DeferExecuteTool`（调用延迟工具） |
| 调度   | `Agent`（派发子智能体）、`Skill`（加载技能）                 |

**二、延迟工具（须经 ToolSearch 加载后经 DeferExecuteTool 调用）**

- `WebSearch` / `WebFetch`（网络搜索与网页读取）
- `Exec`（code_mode，V8 隔离环境跑 JS 编排工具调用）
- `Schedule`（cron 定时任务）
- `get_goal` / `create_goal` / `update_goal`（目标管理）
- `mcp_context7_resolve-library-id` / `mcp_context7_query-docs`（Context7 文档查询）
- `mcp_plugin_trae-capabilities_trae-capabilities_search_plugins` / `suggest_plugins`（插件推荐）

**三、`Agent` 可派发的子智能体类型 [KNOWN]**

- 通用/探索：`Explore`（代码库探索）、`general-purpose`、`Plan`（实现规划）
- Polaris 评审/生成：`plan-review-agent`、`design-review-agent`、`detailed-design-review-agent`、`tasks-review-agent`、`openspec-review-agent`、`openspec-artifact-generate-agent`、`openspec-artifact-mechanical-check-agent`、`plan-mechanical-check-agent`
- 浏览器：`browser_use`（网页自动化验证）
