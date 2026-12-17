# 计划：polaris init 增强 — Trae MCP 合并 + AGENTS.md CodeGraph 规则

## Summary

`polaris init`（project 范围）新增两项 Trae/CodeGraph 使能行为：

1. **项目级 MCP 合并**：遍历 `assets/shared/mcps/*.json`（目前仅 `codegraph.json`），逐文件把 `mcpServers` 条目合并进项目根 `.trae/mcp.json`（新建或合并）。此变更同时修复现网 bug：`codegraphMcpSource()` 硬编码读不存在的 `mcps/mcp.json`，导致 MCP 写入静默失败。
2. **AGENTS.md CodeGraph 规则**：项目无 `AGENTS.md` → 不询问、直接创建（内容为 `assets/shared/context/CODE_GRAPH_RULE.md` 原文）；已存在 → 末尾追加该规则内容（幂等，已含规则则跳过）。

用户已确认的决策（提问被跳过，按推荐项执行）：
- 新建 AGENTS.md 内容 = **仅代码检索规则**；现有项目画像生成机制（detectProjectProfile / generateAgentsMd / `--agents` 询问流）按仓库规则整体移除。
- 两个步骤**不依赖** codegraph 安装结果（现状 gate `acquireOutcomes.codegraph?.status === 'installed'` 移除）；规则自带「工具不可用则回退」条款，无死引用风险，同时修复「已有 .codegraph 索引时状态为 skipped 导致不写入」的缺口。

## Current State Analysis

关键事实（均已实读验证）：

- [src/core/integrations/codegraph.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/integrations/codegraph.ts)：
  - `:205-207` `codegraphMcpSource()` 指向 `assets/shared/mcps/mcp.json` —— **该文件不存在**（目录里只有 `codegraph.json`），`:247` `fileExists` 为 false 时静默返回 null → `.trae/mcp.json` 从未被写入，[test/ts/codegraph-mcp.test.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/test/ts/codegraph-mcp.test.ts) 按当前代码应失败。
  - `:235-275` `installCodegraphMcpForTrae`：scope/platform 过滤、读源 `mcpServers`、逐条并入目标（同名覆盖、其余保留）、`writeJsonPretty` 落盘。合并语义正确，仅源文件定位与单文件假设需泛化。
  - `:202` `TRAE_MCP_PLATFORM_IDS = {'trae','trae-cn'}`，两平台 contextDir 同为 `.trae`，按路径去重写一次。
- [src/commands/init.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/commands/init.ts)：
  - `:471-472` step 0.1 `writeAgentsMdIfRequested`（`:305-344`）：`resolveAgentsMd` 决定是否生成（`--agents` / 交互询问 / `--yes` 跳过）→ 空项目跳过 → 已存在时 overwrite/skip/交互确认 → `generateAgentsMd` 生成画像文档（**不含** codegraph 规则）。
  - `:537-552` step 1.1：仅当 `acquireOutcomes.codegraph?.status === 'installed'` 才调 `installCodegraphMcpForTrae`。
  - `:726-728` 尾部 `hintCodegraphTraeMcp` 仅在 MCP 写入成功后提示。
- [src/commands/prompts.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/commands/prompts.ts)：`:153-180` `promptGenerateAgentsMd` / `promptOverwriteAgentsMd` / `resolveAgentsMd`；`:40-41` `InitPromptOptions.agents`。仅 init.ts 消费。
- [src/cli/register-user-commands.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/cli/register-user-commands.ts)：`:40` `--agents` option。
- 资产：`assets/shared/mcps/` 仅 `codegraph.json`（顶层 `mcpServers`，codegraph server 声明）；`assets/shared/context/CODE_GRAPH_RULE.md` 存在（7 行，标题 `## 代码检索规则`）；`package.json` `files` 含 `assets`（发布包含 mcps/ 与 context/）；`getSharedDir()`（[manifest.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/assets/manifest.ts#L23)）在仓库与发布包下均解析正确。
- `detectProjectProfile` / `generateAgentsMd` 全仓库仅 init.ts 引用；测试仅 [test/ts/agents-md.test.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/test/ts/agents-md.test.ts)。
- 版本：main = 0.16.0，当前分支 package.json = 0.18.0 且 CHANGELOG 已有 0.18.0 条目 → 按 Changelog 规范**追加到现有 0.18.0 条目**，不新增版本号。
- 工具复用：`readJsonObjectOrEmpty` / `writeJsonPretty`（utils/json-io.ts）、`fileExists`（utils/file-system.ts）。

## Proposed Changes

### 1. 新建 `src/core/integrations/trae-mcp.ts` —— 泛化的 Trae MCP 合并

从 codegraph.ts 迁移并泛化（该合并已与 codegraph 单项解耦，独立成模块）：

- 迁入 `TRAE_MCP_PLATFORM_IDS`、结果类型改名 `SharedMcpTraeResult`（字段不变：platformNames/targetPath/created/merged）。
- 导出 `defaultSharedMcpsDir(): string` = `path.join(getSharedDir(), 'mcps')`（供测试注入替代源）。
- `installSharedMcpForTrae(projectPath, platforms, scope, sourceDir = defaultSharedMcpsDir())`：
  - 前置过滤同现状：scope ≠ 'project' → null；platforms 中无 trae/trae-cn → null；两平台落同一 `.trae/mcp.json` 去重。
  - **泛化点**：`fs.readdir(sourceDir)` 取 `*.json` 并**按文件名排序**（多文件合并顺序确定性），逐文件 `readJsonObjectOrEmpty` 取 `mcpServers`，依序并入目标；同名 server 源覆盖、其余条目保留；任一文件无 `mcpServers` 条目则跳过该文件。
  - 目录不存在 / 无有效 json → 返回 null（不报错，保持「失败不阻断 init」）；不再依赖 codegraph 安装结果。
  - 文件不存在则新建（`createdAt` 语义同现状）。
- 从 codegraph.ts 删除迁移走的代码与相关 import（`getSharedDir`/`readJsonObjectOrEmpty`/`writeJsonPretty` 若仍被其余逻辑使用则保留）。

### 2. 新建 `src/core/agents-md/rule.ts` + 删除画像生成机制

- 新建 `src/core/agents-md/rule.ts`：
  - 导出 `defaultCodegraphRulePath(): string` = `path.join(getSharedDir(), 'context', 'CODE_GRAPH_RULE.md')`。
  - `ensureAgentsMdCodegraphRule(projectPath, rulePath = defaultCodegraphRulePath())`，返回 `{ path, status: 'created' | 'appended' | 'already' | 'source-missing' }`：
    - 规则源不存在 → `source-missing`（不阻断，调用方提示）。
    - `AGENTS.md` 不存在 → 直接创建，内容 = `rule.trim() + '\n'`（不询问）。
    - 已存在且内容已含 `rule.trim()` → `already`（幂等，防止重跑 init 重复追加）。
    - 已存在但未含规则 → 末尾追加：`content.replace(/\s+$/, '') + '\n\n' + rule.trim() + '\n'`。
- 删除（唯一消费方是 init.ts，符合仓库「移除过时路径」规则）：
  - `src/core/agents-md/generate.ts`、`src/core/agents-md/detect-project.ts`
  - [test/ts/agents-md.test.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/test/ts/agents-md.test.ts)（由新测试取代）
- 不动 `assets/shared/context/AGENTS.tml.md`（无代码引用，但属本任务范围外的既有资产）。

### 3. 修改 `src/commands/init.ts` —— 编排接线

- 删除 `writeAgentsMdIfRequested`（:305-344）及 import：`detectProjectProfile`、`generateAgentsMd`、`resolveAgentsMd`、`promptOverwriteAgentsMd`；清理随之不再使用的 import（如 `writeFile`，以编译结果为准）。
- step 0.1 改为：

```ts
// --- 0.1 确保项目级 AGENTS.md 含 CodeGraph 代码检索规则（不询问）---
if (scope === 'project') {
  const ruleResult = await ensureAgentsMdCodegraphRule(projectPath);
  // 按 status 打日志：created/appended → green ✓；already → dim ○；source-missing → yellow !
}
```

- step 1.1 改为：移除 `acquireOutcomes.codegraph?.status === 'installed'` gate，直接调 `installSharedMcpForTrae(projectPath, plans.map((p) => p.platform), scope)`；返回 null（无 trae/非 project）不打日志；成功日志措辞由 `Codegraph MCP` 改为通用 `MCP`（i18n 复用 `mcpMergedCreated`/`mcpMergedInto`）。变量与类型改名 `sharedMcp: SharedMcpTraeResult | null`，尾部 `hintCodegraphTraeMcp` 触发条件同步改为 `sharedMcp` 非空。
- `hintCodegraphTraeMcp`（:288-294）与 `hintGitFlowInit` 不动；i18n key `codegraphTraeMcpHint` 文案保留（提示启用 codegraph server 仍准确）。

### 4. 修改 `src/commands/prompts.ts` 与 `src/cli/register-user-commands.ts`

- prompts.ts：删除 `promptGenerateAgentsMd`、`promptOverwriteAgentsMd`、`resolveAgentsMd`，以及 `InitPromptOptions.agents` 字段（:40-41）。
- register-user-commands.ts：删除 `:40` `.option('--agents', ...)` 与 `:67` `agents: options.agents` 传参。

### 5. i18n `src/commands/i18n/messages.yaml`

- 删除 key：`agentsMdPrompt`、`agentsMdOverwrite`、`agentsMdEmptyProject`、`optAgents`（:35-43、:550-552）。
- 新增 key（zh/en 双语）：
  - `agentsRuleCreated`：「已创建 AGENTS.md（含代码检索规则）」/ 'Created AGENTS.md with the code-graph retrieval rule'
  - `agentsRuleAppended`：「已在 AGENTS.md 末尾追加代码检索规则」/ 'Appended the code-graph retrieval rule to AGENTS.md'
  - `agentsRuleAlready`：「AGENTS.md 已含代码检索规则，跳过」/ 'AGENTS.md already contains the code-graph retrieval rule; skipped'
  - `agentsRuleSourceMissing`：「未找到代码检索规则模板，跳过 AGENTS.md 规则写入」/ 'Code-graph rule template not found; skipped AGENTS.md rule'

### 6. 测试

- [test/ts/codegraph-mcp.test.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/test/ts/codegraph-mcp.test.ts) → `git mv` 为 `test/ts/trae-mcp.test.ts`，改测 `installSharedMcpForTrae`：
  - 保留场景改写：非 project → null；无 trae 平台 → null；trae+trae-cn 去重。
  - 新场景（用 `sourceDir` 注入 `mkdtemp` 临时目录）：两个源 json（如 `codegraph.json` + `other.json`）→ 目标同时含两 server；同名 server 源覆盖目标；目标已有其它 server 原样保留。
  - 无需注入时省略 `sourceDir` 走真实 assets（可加一条冒烟：真实 `codegraph.json` 合并出 codegraph 条目）。
- 新建 `test/ts/agents-md-rule.test.ts`（`mkdtemp` 临时项目）：
  - 无 AGENTS.md → created，内容 == 规则源内容（trim + 尾换行）。
  - 已有 AGENTS.md（带尾换行的普通内容）→ appended，规则在文件末尾且与原文空行分隔。
  - 已含规则 → already，内容不变（幂等）。
  - 注入不存在的 rulePath → source-missing，不创建文件。

### 7. CHANGELOG

- 不新增版本号（main=0.16.0，分支已有 0.18.0 条目）。追加到 [CHANGELOG.md](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/CHANGELOG.md) 现有 `## What's Changed [0.18.0]` 条目下：
  - `### Added`：Trae 项目级 MCP 合并（mcps 目录全量合并）与 AGENTS.md 代码检索规则（无则建/有则追加、幂等）。
  - `### Fixed`：修复 `assets/shared/mcps/mcp.json` 文件名硬编码导致 `.trae/mcp.json` 从未写入的断链。
  - `### Removed`：AGENTS.md 项目画像生成与 `--agents` 交互流退役。

## Assumptions & Decisions

| 决策 | 取值 | 依据 |
|---|---|---|
| 新建 AGENTS.md 内容 | 仅 CODE_GRAPH_RULE.md 原文（不加额外标题/画像） | 用户跳过提问，按推荐项；仓库规则「最简实现」 |
| 触发条件 | 不看 codegraph 安装结果；project 范围必执行（MCP 另需选中 trae/trae-cn） | 规则自带回退条款；修复 skipped 缺口 |
| 幂等判定 | `AGENTS.md` 已包含规则全文（`includes(rule.trim())`） | 重跑 init 不产生重复段落，零额外标记机制 |
| 多文件合并顺序 | 文件名排序；同名 server 源覆盖目标 | 确定性；沿用现有合并语义 |
| 作用域 | global 范围两步均不执行 | global 无「项目根」概念，现状一致 |
| 范围外 | `polaris update` 不刷新 mcp.json / AGENTS.md 规则；uninstall 不回收规则；`AGENTS.tml.md` 不动 | 用户需求仅限 init；避免范围蔓延 |

## Verification

1. `pnpm build` —— tsc 无错（同时暴露未清理的死 import）。
2. `npx vitest run test/ts/trae-mcp.test.ts test/ts/agents-md-rule.test.ts` —— 新测试通过。
3. `npx vitest run` —— 全量测试通过（确认 agents-md.test.ts 删除、codegraph-mcp.test.ts 迁移后无残留引用）。
4. `pnpm lint && pnpm format:check`。
5. 手动冒烟（临时目录）：跑 `node <dist>/cli` init（或直接调 core 函数的小脚本）验证：无 AGENTS.md 项目 → 创建含规则文件；已有 AGENTS.md 项目（如本仓库）→ 末尾追加且重跑不重复；选中 trae → `.trae/mcp.json` 含 codegraph server。
