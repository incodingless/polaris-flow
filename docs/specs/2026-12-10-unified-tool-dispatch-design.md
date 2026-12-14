# 统一工具与平台适配设计

> 状态：D1–D5 全部裁定（2026-12-10）。**批 1、批 2、批 3 已全部落码并通过全量测试（77 文件 / 778 例）**。落码顺序见 §13。日期：2026-12-10。
> 事实标注：`[COMPUTED]` = 读代码或实跑得出；`[KNOWN]` = 用户提供的资料；`[INFERRED]` = 推断，需实测。
> 宿主工具清单依据（用户实测后整理，**仅作参考、会更新**；映射表以 `src/core/platform/tools.ts` 内联数据为准）：`docs/references/Trae 工具清单表.md`、`docs/references/Cursor工具清单.md`、`docs/references/CodeBuddy工具表.md`、`docs/references/Workbuddy工具清单.md`。

## 1. 目标

1. 技能、命令、policy 源文件里**只写 Polaris 统一工具名和统一参数**，不出现宿主工具名。
2. 宿主工具名与使用方式**只在一张表里维护**，由安装器在落盘时展开成「本宿主怎么调」。
3. 未登记的名字在安装期 / 测试期**报错**，不再静默丢弃。

## 2. 现状（均已核对代码）

| #   | 事实                                                                                                                                                                                                                   | 证据                                                                                                             | 影响                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | `Platform` 同时装了安装布局、运行时能力（`supportsSubagent`、`compressionAction`）和工具名（`agentToolMap`）                                                                                                           | `src/core/domain/platforms.ts:66-113`                                                                            | 三类信息一个改动互相牵连                                               |
| 2   | 工具名有**四套词表**并存：agent frontmatter 用 Trae 风格名（`Read` / `SearchCodebase`）；技能正文用 `read_file`（108 行）；加载技能写 `use_skill(`（19 处 / 11 文件）；claude 的映射表写小写名（`glob` / `use_skill`） | `assets/zh/agents/*.md`、`assets/zh/skills/**`、`platforms.ts:150-165`                                           | 没有任何一处是「统一工具」                                             |
| 3   | 安装期翻译遇到未登记名直接丢弃。4 个评审 agent 的 `SearchCodebase`、`LS` 在**所有平台**都被丢 `[COMPUTED]`                                                                                                             | `src/core/install/agents.ts:90-92`                                                                               | 实跑：trae 上评审 agent 落盘为 `Glob, Grep, Read, Write`               |
| 4   | claude 落盘全小写名 `glob, grep, read`；`LSP` 映射为空串得 `", read"` `[COMPUTED]`                                                                                                                                     | `platforms.ts:150-165`                                                                                           | 小写名是否被 Claude Code 认，未验证 `[INFERRED, HIGH]`                 |
| 5   | qoder 落盘 `tools: ` 空白名单 `[COMPUTED]`                                                                                                                                                                             | `platforms.ts:428`                                                                                               | 空值语义未知                                                           |
| 6   | 派发步骤写「宿主原生 Task / AgentTool」，D-0 判定写死 `read_file` 或 `Read`                                                                                                                                            | `hard-stops.md` H13、`subagent-dispatch/SKILL.md:98,104`、`dispatch-execute.md:34`、`coding/verify/SKILL.md:767` | 技能自己猜宿主工具名                                                   |
| 7   | 询问工具名靠会话注入 `ASK_TOOL_NAME`，空串同时表示「宿主无此工具」「宿主未登记」「hook 没跑」                                                                                                                          | `src/commands/hooks/session-start.ts:53-57,90`、`assets/zh` 内 23 行                                             | 无 hook 的宿主一律被当成无工具                                         |
| 8   | Trae 运行时工具名是 `Shell` / `DeleteFile`，代码注释写的是 `Bash` / `Delete` `[KNOWN]`                                                                                                                                 | `platforms.ts:118-131`、`docs/references/Trae 工具清单表.md`                                                     | 现表的 Trae 行与运行时名不符                                           |
| 9   | **Cursor 现表三个名字是错的**：询问工具现表写 `AskUserQuestion`，实测是 `AskQuestion`；命令执行现表写 `Bash`，实测是 `Shell`；编辑现表写 `Edit`，实测是 `StrReplace` `[COMPUTED]`                                      | `platforms.ts:167-182,502-509` 对比 `docs/references/Cursor工具清单.md`                                          | Cursor 上 agents 白名单落盘了不存在的工具名；询问工具名注入也是错的    |
| 10  | Cursor 的 `Task`、`WebSearch`、`WebFetch` 是**延迟工具**（先 `GetDynamicTools` 查 schema，再 `CallDynamicTool` 调用），现表和技能都当直接调用 `[KNOWN]`                                                                | `docs/references/Cursor工具清单.md`、`platform-probe.md` builtin 回退表                                          | 技能写「宿主原生 Task 直接派发」在 Cursor 上不成立                     |
| 11  | Cursor 实测清单里**没有** `Skill` 工具，现表写 `Skill: 'Skill'` `[KNOWN]`                                                                                                                                              | `platforms.ts:176`                                                                                               | Cursor 上 `load_skill` 没有依据                                        |
| 12  | 延迟机制各宿主不同：Trae、CodeBuddy、WorkBuddy 是 `ToolSearch` → `DeferExecuteTool`；Cursor 是 `GetDynamicTools` → `CallDynamicTool` `[KNOWN]`                                                                         | 四份参考清单                                                                                                     | 「怎么调延迟工具」必须按宿主登记，不能写成通用文案                     |
| 13  | 四份清单里 Cursor 是唯一的异类：询问叫 `AskQuestion`、编辑叫 `StrReplace`、没有 `Skill`；Trae、CodeBuddy、WorkBuddy 三家的流程工具名完全一致（`AskUserQuestion` / `Skill` / `Agent`）`[COMPUTED]`                      | 四份参考清单对比                                                                                                 | 没有登记信息的宿主按多数派对应，大概率是对的；只有 Cursor 必须靠登记表 |

第 9 条是 D1 的直接证据：昨天的会话注入表把 Cursor 的询问工具名也写成了 `AskUserQuestion`，注入通道和安装通道一样会写错，区别只在错在哪一层。

## 3. 一条硬约束：分发只能做成「说明」，不能做成「代理」

Polaris 的代码无法在当前会话里代调宿主工具。脚本由宿主的命令工具启动，拿不到「向用户提问」「派发子智能体」「加载技能」这些宿主内部接口；MCP 服务同样调不到宿主内置工具 `[INFERRED, HIGH]`。

所以「调用统一工具 → 分发到平台工具」分两类处理：

| 类别                   | 例子                                                        | 分发方式                                                                         | 本方案               |
| ---------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------- |
| Polaris 自己实现的工具 | `task-state-entry` 等 19 个脚本，约 190 处调用 `[COMPUTED]` | 程序化：`node "$PLUGIN_ROOT/scripts/x.mjs"`，各平台同一写法                      | 已经是统一工具，不动 |
| 宿主提供的工具         | 问用户、派子智能体、加载技能、联网、读写文件                | 说明化：源文件写统一工具名，安装器展开成「本宿主的名字 + 怎么调」，由 agent 执行 | **本方案对象**       |

真正执行分发的是 agent。代码的职责是保证 agent 看到的说明**按宿主算出来**，而不是人写死在技能里。

## 4. 结构

```
技能 / 命令 / policy 源文件              agents 源文件 frontmatter
  只写统一工具名 + {{TOOL:x}}               只写统一工具名
              │                                      │
              └───────────────┬──────────────────────┘
                      src/core/platform/tools.ts
                 统一工具清单 × 宿主适配表 × 解析函数
                              │
          ┌───────────────────┼────────────────────┐
     安装期展开           安装期翻译             安装期 lint
     {{TOOL:x}} →        tools: → 宿主白名单名    写死宿主工具名 → 阻断
     本宿主调用说明                              未登记统一工具名 → 阻断
```

平台相关知识统一放 `src/core/platform/`（用户 2026-12-10 指定）：

```
src/core/platform/
├── platforms.ts   # 从 src/core/domain/platforms.ts 迁入；只保留安装布局，运行时能力已并入注册表（见 D2）
└── tools.ts       # 新增：统一工具清单、宿主适配表、解析函数
```

- 迁移 `platforms.ts`：`git mv`，import 路径 `domain/platforms.js` → `platform/platforms.js`，共 42 个文件（`src` 26 个、`test` 16 个）`[COMPUTED]`。纯机械改动，与批 1 同批做。
- 依赖方向：`platform/tools.ts` 引用同目录 `platforms.ts` 的 `HostForm` 类型（仅类型）；批 3 之后 `platforms.ts` 反向引用 `tools.ts` 的 `resolveSupportsSubagent`（值），此时 `Platform.supportsSubagent` 降为注册表未登记时的兜底。
- 迁走后 `src/core/domain/` 只剩 `types.ts`。

## 5. 统一工具清单

命名沿用仓库里已有的那一列（`subagent-probe/references/task-type-mapping.md:60-69` 已用 `read_file` / `write_file` / `execute_command`），不另起一套。

| 分组     | 统一工具名                                                                               | 进不进展开                | 理由                                                          |
| -------- | ---------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------- |
| 流程工具 | `ask_user`                                                                               | 进                        | 流程依赖它；无工具时要降级                                    |
| 流程工具 | `load_skill`                                                                             | 进                        | 取代 `use_skill(`                                             |
| 流程工具 | `dispatch_subagent`                                                                      | 进                        | 各平台名字与调用方式差异最大（`Agent` 直接调；`Task` 延迟调） |
| 基础工具 | `read_file` `write_file` `edit` `glob` `grep` `execute_command` `web_search` `web_fetch` | 只在「延迟 / 不可用」时进 | 宿主已把工具的参数说明给了模型，Polaris 只需告诉它例外        |
| 仅白名单 | `search_codebase` `list_dir`                                                             | 不进                      | 只在 agent frontmatter 里有意义，供翻译白名单用               |

新增统一工具名的判据：**有技能或 agent 需要点名它**。四份清单里的 `TodoWrite`、`EnterPlanMode`、`NotifyUser`、`new_context`、`ViewImage`、`Delete` / `DeleteFile`、`automation_update`、`present_files` 等当前无人使用，不登记。

## 6. 「使用方法」拆成五项

| 项         | 含义                                                                                           | 数据形态                     |
| ---------- | ---------------------------------------------------------------------------------------------- | ---------------------------- |
| 调用名     | 宿主工具叫什么                                                                                 | `name`                       |
| 调用方式   | 四态：`direct` 直接调；`deferred` 先查再调；`unavailable` 宿主确实没有；`unknown` 没有登记信息 | `invocation` + `deferredVia` |
| 参数映射   | 统一参数落到宿主哪个入参；缺省 = 同名直传                                                      | `args`                       |
| 降级动作   | 不可用时怎么办；是 Polaris 自己的规则，不随宿主变                                              | 写在工具契约里               |
| 白名单写法 | agent frontmatter `tools:` 里的拼法；缺省 = 同调用名，可被「沿用值」覆盖（见 §7.1）            | `LEGACY_AGENT_ALLOWLIST`     |

- `deferredVia` 按宿主登记（现状第 12 条）：Trae / CodeBuddy / WorkBuddy 是 `ToolSearch` + `DeferExecuteTool`，Cursor 是 `GetDynamicTools` + `CallDynamicTool`。
- 四态里 `unknown` 是新增的。它修正现状第 7 条：没登记信息时不应直接降级，而应让 agent 按宿主自带工具清单对应，调用失败再降级。只有明确登记为 `unavailable` 才立即降级。

## 7. 数据定义

```ts
// src/core/platform/tools.ts（批 1 已实现）
import type { HostForm } from './platforms.js';

export const POLARIS_TOOLS = [
  'read_file',
  'write_file',
  'edit',
  'glob',
  'grep',
  'execute_command',
  'web_search',
  'web_fetch',
  'ask_user',
  'load_skill',
  'dispatch_subagent',
  'search_codebase',
  'list_dir',
] as const;
export type PolarisTool = (typeof POLARIS_TOOLS)[number];

export type HostContext = { platformId: string; hostForm?: HostForm | null };
export type Invocation = 'direct' | 'deferred' | 'unavailable' | 'unknown';

export type ToolBinding = {
  name: string; // unknown / unavailable 时为空串
  invocation: Invocation;
  deferredVia?: { lookup: string; exec: string }; // deferred 时必填
};

export function isPolarisTool(name: string): name is PolarisTool;
/** 调用名 + 调用方式；未登记 → unknown */
export function resolveToolBinding(ctx: HostContext, tool: PolarisTool): ToolBinding;
/** agent 白名单写法；沿用值 > 调用名；都没有 → null */
export function resolveAgentAllowlistName(platformId: string, tool: PolarisTool): string | null;
/** 源名不是统一工具名 → 抛错；宿主没登记 → 进 dropped */
export function mapAgentTools(
  ctx: HostContext,
  toolsCsv: string,
): { tools: string; dropped: PolarisTool[] };
/** 「统一工具 → 白名单写法」全量投影，供 update 的 agents 指纹 */
export function agentToolsFingerprintInput(platformId: string): Record<PolarisTool, string | null>;
/** 探测到的宿主名反查成统一工具名；认不出的原样保留 */
export function normalizeAgentToolNames(platformId: string, tools: string[]): string[];
```

`expandToolUsage`（占位符展开）与 `args`（参数映射）属于批 2，本批未实现。`HostContext.hostForm` 预留给「同一平台 IDE 与 CLI 工具清单不同」的场景，当前映射表不读它。

**硬规则（2026-12-10 用户纠正）**：各宿主的工具映射表**内联在 `tools.ts` 里，是唯一真相**。`docs/references/` 下的清单只是参考资料、内容会更新，`src/` 下的代码不得引用或指向它们；核实出的结论直接改进表。`ToolBinding` 不带来源字段（原设计的 `verified: { source, date, ref }` 已删）。`tool-registry` 测试里有一条防回归：`src/**/*.ts` 出现 `docs/references` 即失败。

### 7.1 白名单沿用表（批 1 的临时态）

`LEGACY_AGENT_ALLOWLIST` 整体沿用原 `Platform.agentToolMap`，**未经实测**：四份宿主工具清单都是运行时工具名，没有一份说明 frontmatter `tools:` 字段的合法取值。所以同一家宿主上，白名单写法和运行时调用名现在是两套值：

| 宿主           | 用途                   | 运行时调用名                           | 白名单沿用值                        |
| -------------- | ---------------------- | -------------------------------------- | ----------------------------------- |
| cursor         | 执行命令 / 编辑 / 询问 | `Shell` / `StrReplace` / `AskQuestion` | `Bash` / `Edit` / `AskUserQuestion` |
| trae / trae-cn | 执行命令               | `Shell`                                | `Bash`                              |
| claude         | 全部                   | 未登记                                 | 小写名（`read` / `glob`…）          |

这样做的目的只有一个：批 1 不改变任何平台的落盘结果。核实后逐条删除沿用值，删除即回落到「同调用名」。

原表注释里留着一段 Trae 线索（疑似 Trae 自定义 agent `tools` 字段文档的取值）：`Read` / `Edit` / `Write` / `Delete` / `Glob` / `Grep` / `Bash` / `SearchCodebase` / `Skill` / `TodoWrite` / `WebFetch` / `WebSearch` / `LSP` / `MCP`。按此线索：

- Trae 白名单写 `Bash` 是对的，运行时的 `Shell` 反而不是白名单词表的值——两套词表的判断成立。
- `SearchCodebase` 是合法值。原表从未登记它，所以 4 个评审 agent 的 `SearchCodebase` 一直被丢。
- `LS` 不在词表里，`list_dir` 在 Trae 上没有对应写法。

这段线索未经真机核实，所以批 1 没有据此改行为。

## 8. 登记表初稿

### 8.1 宿主 × 统一工具

取自四份参考清单（实测，2026-12-10）。没有依据的格子不填，留 `unknown`。

| 统一工具            | trae / trae-cn           | cursor               | codebuddy              | workbuddy                | claude                      | qoder  |
| ------------------- | ------------------------ | -------------------- | ---------------------- | ------------------------ | --------------------------- | ------ |
| `read_file`         | `Read` 直接              | `Read` 直接          | `Read` 直接            | `Read` 直接              | 未填                        | 未登记 |
| `write_file`        | `Write` 直接             | `Write` 直接         | `Write` 直接           | `Write` 直接             | 未填                        | 未登记 |
| `edit`              | `Edit` 直接              | `StrReplace` 直接    | `Edit` 直接            | `Edit` 直接              | 未填                        | 未登记 |
| `glob`              | `Glob` 直接              | `Glob` 直接          | `Glob` 直接            | `Glob` 直接              | 未填                        | 未登记 |
| `grep`              | `Grep` 直接              | `Grep` 直接          | `Grep` 直接            | `Grep` 直接              | 未填                        | 未登记 |
| `execute_command`   | `Shell` 直接             | `Shell` 直接         | `Bash` 直接            | `Bash` 直接              | 未填                        | 未登记 |
| `web_search`        | `WebSearch` 延迟         | `WebSearch` 延迟     | `WebSearch` 直接       | `WebSearch` 直接         | 未填                        | 未登记 |
| `web_fetch`         | `WebFetch` 延迟          | `WebFetch` 延迟      | `WebFetch` 直接        | `WebFetch` 直接          | 未填                        | 未登记 |
| `ask_user`          | `AskUserQuestion` 直接   | `AskQuestion` 直接   | `AskUserQuestion` 直接 | `AskUserQuestion` 直接   | `AskUserQuestion`（仅现表） | 不可用 |
| `load_skill`        | `Skill` 直接             | 清单未列 → `unknown` | `Skill` 直接           | `Skill` 直接             | 未登记                      | 未登记 |
| `dispatch_subagent` | `Agent` 直接，入参待实测 | `Task` 延迟          | `Agent` 直接           | `Agent` 直接，入参待实测 | `Task`（推断）              | 不可用 |

- claude 列：没有参考清单。现表写的是小写名，与另外四家的惯例冲突，**不填**，等实测。
- qoder 的两个「不可用」来自现表与 2026-12-09 裁定，其余未登记。
- workbuddy、codebuddy：D5 已裁定暂不纳入。本表列出它们的值只作依据留档，**不进代码**。注册表只含 `PLATFORMS` 里的五个宿主 id，这两家的解析结果是 `unknown`；将来纳入时按本表加列。
- 其他宿主：全 `unknown`。

### 8.2 延迟机制

| 宿主           | 先查              | 再执行             |
| -------------- | ----------------- | ------------------ |
| trae / trae-cn | `ToolSearch`      | `DeferExecuteTool` |
| codebuddy      | `ToolSearch`      | `DeferExecuteTool` |
| workbuddy      | `ToolSearch`      | `DeferExecuteTool` |
| cursor         | `GetDynamicTools` | `CallDynamicTool`  |

### 8.3 四份清单的已知缺口

| 缺口                                                                                                                                                                                  | 依据                                                                               | 影响                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 四份清单都是宿主**自述**，可能不全。Cursor 清单没有 `Skill`，也没有任何加载技能的入口                                                                                                 | `docs/references/Cursor工具清单.md`                                                | Cursor 上 `load_skill` 只能留 `unknown`                                                       |
| Trae 清单列的 8 个 Polaris 子智能体里，4 个不在 `assets/zh/agents/`（`plan-review-agent`、`design-review-agent`、`openspec-review-agent`、`plan-mechanical-check-agent`）`[COMPUTED]` | `docs/references/Trae 工具清单表.md:30`                                            | 该清单取自的环境装的 agent 与当前资产不一致；不影响工具名，影响「可派发子智能体类型」的可信度 |
| CodeBuddy 的 `Agent` 只列了 `general-purpose` / `Explore` / `Bash` 三种子类型；WorkBuddy 的 `Agent` 没列子类型                                                                        | `docs/references/CodeBuddy工具表.md:15`、`docs/references/Workbuddy工具清单.md:21` | 这两家能否派发自定义 agent，未知                                                              |
| 四份清单都是运行时工具名，**没有一份说明 agent frontmatter `tools:` 字段的合法取值**。唯一的线索是原映射表注释里摘录的 Trae 词表（见 §7.1），未经真机核实                             | —                                                                                  | 现状第 8 条的冲突仍未解，批 0 保留                                                            |

## 9. 分发：安装期展开

### 9.1 做法

源文件写 `调用统一工具 ask_user（{{TOOL:ask_user}}）`，安装器按宿主把占位符换成一句话：

| 调用方式      | 展开结果                                                                                |
| ------------- | --------------------------------------------------------------------------------------- |
| `direct`      | `` `AskQuestion`，直接调用 ``                                                           |
| `deferred`    | `` `WebSearch`，延迟工具：先用 `GetDynamicTools` 查到它，再用 `CallDynamicTool` 调用 `` |
| `unavailable` | `本宿主不提供，按 <该工具的降级动作> 处理`                                              |
| `unknown`     | `宿主未登记：按宿主自带工具清单对应，调用失败再降级`                                    |

延迟那句里的两个工具名来自该宿主的 `deferredVia`，同一份源文件在 Trae 上会展开成 `ToolSearch` / `DeferExecuteTool`。

`ask-question-react.md` 里现有的参数说明（`questions` 数组、`multiSelect`、选项上限）保持不变，那是 Polaris 自己的规则。

### 9.2 落点

| 位置                                                       | 改动                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/core/install/skills.ts` `writePrefixedTextJob`        | 在 `applySkillNamePrefix` 之后追加 `expandToolUsage`。技能、注入的 policy、顶层 policies / adapters 都走这一个函数 |
| `src/core/install/commands.ts` `writeCommandFile`          | 同上，命令文件（`flow.md`）                                                                                        |
| `src/core/update/fingerprint.ts`                           | skills、commands 两类指纹的改写输入加宿主工具适配值（文本现在依赖它）                                              |
| `src/core/install/skills.ts` `findSkillAssetRefViolations` | 加两条 lint，命中即阻断安装（与幽灵占位符同一条路径）                                                              |

`{{TOOL:x}}` 与 `{{SKN_SPR}}` 同域：只在 `skills.ts`、`commands.ts` 这两个安装函数里展开，别的安装环节一律不认。这沿用既有裁定「占位符仅 skills / commands 域展开」。

### 9.3 为什么询问工具名保留一条会话注入通道

批 2 最终裁定（用户 2026-12-10 补充）：询问是**高频动作**，工具名**优先读会话注入的 `ASK_TOOL_NAME`**，取不到或为空时再读安装期展开进正文的 `{{TOOL:ask_user}}`。两条通道的数据出自**同一张工具映射表**（`resolveAskToolName` 与 `expandToolUsage` 都读 `HOST_TOOL_TABLES`），所以不会各写各的；Cursor 上注入值也因此是 `AskQuestion` 而非旧的 `AskUserQuestion`。

保留注入通道，只是**高优先级读它**，其它三个工具（`load_skill` / `dispatch_subagent` / 联网）仍只走安装期展开——它们不在每个决策点都调用。

`ASK_TOOL_NAME_BY_HOST` 从 `platforms.ts` 删除，`resolveAskToolName` 迁到 `tools.ts`、改读映射表；不再有第二份平台清单。实际效果对 D1 的「安装期为主」结论不冲突：无 hook 的宿主（qoder）注入取不到，正好回落到展开结果。

## 10. 安装期白名单翻译与探测归一

- agent 源文件 frontmatter 改写统一工具名，例如 `tools: read_file, write_file, search_codebase, glob, grep, list_dir`。
- `mapAgentTools`：源名不在 `POLARIS_TOOLS` → 抛错；宿主该工具 `unavailable` → 丢弃并打印「agent X 丢弃 N 个本宿主不支持的统一工具」；`unknown` → 按 `allowlist` 缺省值（同名）落盘。
- `scan-agents.ts` 读到的是落盘后的宿主名，解析时反查回归一工具名再写进 `tools` 字段。于是 `dispatch-execute.md` D-0 只判 `read_file`，不再写 `read_file` 或 `Read`。

## 11. 技能写法：改前 / 改后

| 现有写法                                        | 处数            | 改成                                                                                        |
| ----------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------- |
| `use_skill("polaris{{SKN_SPR}}subagent-probe")` | 19 处 / 11 文件 | 调用统一工具 `load_skill`（{{TOOL:load_skill}}），技能名 `polaris{{SKN_SPR}}subagent-probe` |
| `ASK_TOOL_NAME` 非空时用它发问                  | 23 行 / 3 文件  | 优先读会话注入的 `ASK_TOOL_NAME`，取不到再读 `{{TOOL:ask_user}}`                            |
| 主代理用宿主原生 Task / AgentTool 直接派发      | 4 行            | 调用统一工具 `dispatch_subagent`（{{TOOL:dispatch_subagent}}）                              |
| D-0：数组含 `read_file` 或 `Read`               | 1 处            | 只判 `read_file`                                                                            |
| `read_file ./policies/x.md`                     | 108 行          | **不动**，已是统一工具名                                                                    |

## 12. 改动清单

| 文件                                                                             | 动作                                                                                                                                     |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/platform/platforms.ts`                                                 | ✅ 批 1：从 `src/core/domain/platforms.ts` `git mv` 迁入，删 `agentToolMap` 与三张 `*_AGENT_TOOL_MAP`。批 2 再删 `ASK_TOOL_NAME_BY_HOST` |
| `src/**`、`test/**` 共 42 个文件                                                 | ✅ 批 1：import 路径 `domain/platforms.js` → `platform/platforms.js`                                                                     |
| `src/core/platform/tools.ts`                                                     | ✅ 批 1：新增统一工具清单、宿主适配表、白名单沿用表、五个解析函数。批 2 加 `expandToolUsage`                                             |
| `assets/zh/agents/*.md`（6 个）                                                  | ✅ 批 1：`tools:` 行改写统一工具名                                                                                                       |
| `src/core/install/agents.ts`                                                     | ✅ 批 1：改调注册表；源名不是统一工具名抛错；宿主没登记的工具丢弃并告警                                                                  |
| `src/core/install/skills.ts`                                                     | `writePrefixedTextJob` 加展开；lint 加两条；注释里的 `use_skill` 改名                                                                    |
| `src/core/install/commands.ts`                                                   | `writeCommandFile` 加展开                                                                                                                |
| `src/core/update/fingerprint.ts`                                                 | ✅ 批 1：agents 指纹改取工具适配表投影。批 2 再给 skills / commands 指纹加                                                               |
| `src/core/subagent/scan-agents.ts`                                               | ✅ 批 1：缓存里的 `tools` 归一为统一工具名                                                                                               |
| `src/commands/hooks/session-start.ts`                                            | 保留 `ASK_TOOL_NAME` 注入，但改从 `tools.ts` 的 `resolveAskToolName` 取值                                                                |
| `assets/zh/policies/ask-question-react.md`、`decision-point.md`、`hard-stops.md` | 改写第 11 节的写法                                                                                                                       |
| `assets/zh/policies/auto-transition.md`、`ask-question-react.md`                 | ✅ 批 1：`platforms.ts` 路径改指新位置。后者的写法改写留批 2                                                                             |
| `assets/zh/commands/flow.md`                                                     | 改写第 11 节的写法                                                                                                                       |
| `assets/zh/skills/**`（11 个文件）                                               | 同上                                                                                                                                     |
| `assets/zh/skills/subagent-dispatch/**`                                          | D-0 改写                                                                                                                                 |
| `assets/zh/skills/subagent-probe/references/platform-probe.md`                   | ✅ 批 1：`platforms.ts` 路径改指新位置；补「`tools` 取值形态」说明（缓存已归一、技能扫盘是原值）                                         |
| `assets/zh/adapters/README.md`、`hook-registration.md`                           | ✅ 批 1：权威源路径改指 `src/core/platform/`。批 2 在 `README.md` 加 `tool-registration.md` 一行                                         |
| `assets/zh/adapters/tool-registration.md`                                        | 新增，按现有 adapter 文档体例：占位符 `{{TOOL:x}}`、四态展开规则、登记表权威源                                                           |
| `CONTRIBUTING.md`、`CONTRIBUTING-zh.md`                                          | ✅ 批 1：「在 `PLATFORMS` 添加平台定义」的路径改指新位置                                                                                 |

历史设计文档里的旧路径（`docs/specs/2026-09-15-*`、`2026-09-22-*`、`docs/plans/2026-10-09-*`、`docs/superpowers/*`）记录的是当时事实，不改。

## 13. 批次

| 批  | 内容                                                                                                                       | 出口判据                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 0   | 补实测（见 13.1）                                                                                                          | 能填的格子填上并标 `实测`；填不上的留 `unknown`，不猜                                                       |
| 1   | `git mv` 迁 `platforms.ts` + 改 42 处 import；建 `tools.ts`；搬 `agentToolMap`；`mapAgentTools` 未登记名改抛错；probe 归一 | agents 落盘无静默丢弃；全量测试通过                                                                         |
| 2   | 占位符展开 + lint + 指纹；`ASK_TOOL_NAME` 改为「注入优先 + 展开兜底」；技能写法替换                                        | `skills-install` / `commands-install` / `session-start-paths` / `ask-question-policy` 测试通过；lint 零违规 |
| 3   | `supportsSubagent` 并入注册表（D2）                                                                                        | ✅ 批 3：`platform-probe.md` 能力列改指 `tools.ts`                                                          |

### 13.1 批 0 还缺什么

四份参考清单已覆盖 Trae、Cursor、CodeBuddy、WorkBuddy 的运行时工具名。还缺：

| 项                                                                  | 为什么还缺                                              |
| ------------------------------------------------------------------- | ------------------------------------------------------- |
| Claude Code 的工具清单                                              | 没有参考文件。建议按同样方式补一份到 `docs/references/` |
| agent frontmatter `tools:` 字段的合法取值（各宿主）                 | 四份清单都是运行时工具名，不是白名单词表                |
| Trae、CodeBuddy、WorkBuddy `Agent` 的入参，以及怎么指定自定义 agent | 清单只列了「能派子代理」，没列入参                      |
| Cursor 上技能怎么加载                                               | 清单没有 `Skill`                                        |

批 1 已于 2026-12-10 落码。实现与设计稿的三处差异：

1. 白名单写法放在独立的沿用表 `LEGACY_AGENT_ALLOWLIST`（§7.1），不是 `ToolBinding` 上的一个字段。原因是它的来源（沿用旧表、未实测）和调用名（实测清单）不同。
2. `args`（统一参数 → 宿主入参的映射）没有提前建，留后续；`expandToolUsage` 已在批 2 落地。
3. 探测缓存已归一，`dispatch-execute.md` D-0 只认 `read_file`，技能扫盘得到的宿主名按安装时展开的 `{{TOOL_MAP}}` 归一表换回统一名。

批 2 已于 2026-12-10 落码：`{{TOOL:x}}` / `{{TOOL_MAP}}` 展开、两条安装期 lint、skills/commands 指纹、19 处 `use_skill` 替换、`ASK_TOOL_NAME` 改为「注入优先 + 展开兜底」。批 3（`supportsSubagent` 并入注册表）也已于 2026-12-10 落码。全量测试 77 文件 / 778 例通过。

## 14. 测试

| 测试文件                                                     | 内容                                                                                                                                                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/ts/tool-registry.test.ts`（新）                        | 四态解析；未登记宿主全 `unknown`；`mapAgentTools` 对未登记源名抛错；`expandToolUsage` 四态输出；`{{TOOL:x}}` 的 x 未登记时抛错；同一源文件在 Trae 与 Cursor 展开出不同的延迟工具名 |
| `agents-install.test.ts`                                     | 断言改为按宿主适配值（Cursor 的 `AskQuestion` / `Shell` / `StrReplace`）；补 `SearchCodebase` 在不支持平台被显式丢弃的用例                                                         |
| `update-fingerprint.test.ts`                                 | 补「适配值变 → skills / commands 指纹变」                                                                                                                                          |
| `session-start-paths.test.ts`、`ask-question-policy.test.ts` | 断言改为「注入优先，展开兜底，两条通道同源」                                                                                                                                       |
| `coding-review-output-contract.test.ts`                      | 3 处 `use_skill` 顺序断言改为 `load_skill`                                                                                                                                         |
| `skills-install.test.ts`                                     | 补 lint 两条规则的正反用例                                                                                                                                                         |

资产子集按 `NODE_OPTIONS=` 前置跑；全量跑时 `skills-install` / `commands-install` 单独跑（已知并行超时假失败）。

§14 的用例已在批 1、批 2 全部落地：`tool-registry.test.ts`（含 `expandToolUsage`）、`agents-install.test.ts`、`scan-agents.test.ts`、`skills-install.test.ts`、`update-fingerprint.test.ts`、`session-start-paths.test.ts`、`ask-question-policy.test.ts`、`coding-review-output-contract.test.ts`。表里「Cursor 的 `AskQuestion` / `Shell` / `StrReplace`」断言要等白名单沿用值核实删除后才成立，仍属批 0。

## 15. 决策点

| #            | 问题                                    | 建议                                                                                                                                                                                                                                              | 不采纳的后果                                                                                                                |
| ------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| D1 ✅ 已裁定 | 分发走安装期展开，还是会话注入          | **安装期为主**（用户 2026-12-10 裁定）：技能、命令、policy 里的 `{{TOOL:x}}` 在落盘时展开；agent 里声明的各个工具按平台做工具名转换替换（§10）。**唯一例外**：询问工具名因高频，保留 `ASK_TOOL_NAME` 会话注入作优先通道，展开字符串作兜底（§9.3） | —                                                                                                                           |
| D2 ✅ 已裁定 | `supportsSubagent` 是否并入注册表       | **并入**（用户 2026-12-10 裁定），由 `dispatch_subagent` 推导，批 3 已落码                                                                                                                                                                        | —                                                                                                                           |
| D3 ✅ 已裁定 | 统一工具命名                            | **按建议**（用户 2026-12-10 裁定）：沿用 `read_file` 一列，新增 `ask_user` / `load_skill` / `dispatch_subagent`                                                                                                                                   | —                                                                                                                           |
| D4 ✅ 已裁定 | 批 0 是先补测再动代码，还是批 1 先行    | **按建议**（用户 2026-12-10 裁定）：批 1 先行，批 0 补测并行                                                                                                                                                                                      | —                                                                                                                           |
| D5 ✅ 已裁定 | WorkBuddy、CodeBuddy 要不要成为安装目标 | **暂不纳入**（用户 2026-12-10 裁定）。注册表只含 `PLATFORMS` 的五个宿主；两家的值留在 §8.1 与 `docs/references/` 作依据，不进代码                                                                                                                 | 纳入则要为两家补齐一套无法确认的安装布局（上下文目录、技能布局、hook 配置），这正是 12-09 把它们排除在 `PLATFORMS` 外的原因 |

## 16. 未解问题

- CodeBuddy、WorkBuddy 不在 `PLATFORMS` 里，`shouldSkipSkillShortPath` 还会跳过 `.workbuddy/` 路径（`skills.ts:55`）；`detect.ts:266,423` 里还留着 `codebuddy` 的分支，但 `PLATFORMS` 没有这个 id，分支永远走不到 `[COMPUTED]`。Polaris 技能在这两个宿主上从哪条路径加载，我没查到。按 D5 它们不纳入，解析结果为 `unknown`，由 agent 按宿主自带工具清单自行对应；加载路径的问题等将来纳入时再查。
- 同一平台 IDE 与 CLI 的工具清单是否不同，未知。Trae 清单含 `EnterPlanMode`、`browser_waiting_for_user_interaction` 这类 IDE 专属项 `[INFERRED]`。

## 17. 不做

- 不把 `.mjs` 脚本改造成 MCP 工具。现有约 190 处调用在各平台行为一致，没有需要解决的问题。
- 不给 `ask_user` 建按宿主的能力上限表（选项数、多选）。现有保守上限各平台通用，等出现差异再加。
- 不登记当前无技能、无 agent 使用的宿主工具。
