# CodeBuddy工具表
我能调用的工具分四类，调用方式都是你用自然语言描述任务，我按需自动选工具；你也可以点名要求（如“用浏览器打开 xxx"）或用斜杠命令触发对应 Skill。全部清单如下：

## 1. 原生工具（直接可用）

| 工具                              | 用途                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| `Read` / `Write` / `Edit`         | 读文件、写文件、精确字符串替换编辑                           |
| `Glob` / `Grep`                   | 按文件名模式找文件 / 按 ripgrep 正则搜内容                   |
| `Bash`                            | 执行 shell 命令（沙箱内；可后台运行）                        |
| `ViewImage`                       | 查看本地图片                                                 |
| `WebFetch` / `WebSearch`          | 抓取网页转 markdown / 联网搜索（支持公众号、视频号来源）     |
| `AskUserQuestion`                 | 向你弹出选项式提问                                           |
| `Skill`                           | 调用下方列出的技能包                                         |
| `Agent`                           | 派生子代理（`general-purpose` 可改代码、`Explore` 只读搜代码、`Bash` 专跑命令） |
| `SendMessage`                     | 给团队/子代理发消息                                          |
| `ToolSearch` / `DeferExecuteTool` | 查找并加载第 2 类延迟工具，然后执行                          |

## 2. 延迟工具（需先 `ToolSearch` 加载 schema 再执行）

- **浏览器自动化**：`BrowserNavigate`、`BrowserSnapshot`、`BrowserClick`、`BrowserFill`、`BrowserTakeScreenshot`、`BrowserConsole`、`BrowserNetwork` 等
- **代码智能**：`LspTool`（符号定义/引用/调用链）、`ReadLints`（读 lint 诊断）、`NotebookEdit`（Jupyter）
- **生成类**：`ImageGen`（图片生成/编辑）、`VideoGen`（短视频）、`generate_wiki_docs`（CodeWiki 文档）
- **记忆**：`SearchMemory` / `CreateMemory` / `UpdateMemory` / `DeleteMemory`
- **其他**：`PreviewUrl`、`PreviewMiniProgram`（小程序预览）、`RAGSearch`（知识库检索）、`CodeBuddySettings`、`mcp__Context7__*`（第三方库文档）、`TeamCreate` / `TeamDelete`（多代理协作）、后台终端查看工具

## 3. 可用 Skill（斜杠命令）

`/pdf`、`/docx`、`/xlsx`、`/pptx`（Office/PDF 处理）、`/preview`（预览前端项目）、`/sites`（部署网站）、`/tests`（生成单测）、`/cr`（代码评审）、`/init`（分析代码库）、`/explain`、`/fix`、`/mini-program-development`（微信小程序）、`/agent-browser`、`/playwright-cli`（浏览器测试）、`/learn`（沉淀经验为 Skill）、`/skill-creator`、`/rules`、`/find-skills`、`/codewiki`

## 4. 任务与团队管理

`TaskCreate` / `TaskUpdate` / `TaskGet` / `TaskList` — 任务看板，配合 `Agent` 可并行分工。

实际使用不需要记这些，直接说需求即可。比如“搜索 X 的最新进展”我会走 `WebSearch`，“重构这个函数”我会 `Read` → `Edit` → 跑测试。唯一受硬性限制的是沙箱：写工作区外文件、访问受限网络、提权操作会被拦截，需要你关闭沙箱或在自己终端执行。