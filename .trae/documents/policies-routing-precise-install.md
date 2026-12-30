# 方案：manifest 声明式 target + routes 通用分发机制（policies 精确分发首个落地）

> **执行结果（2026-12-30，v0.24.0）**：已按用户最新口径实现并通过全部验证（构建 / 976 测试 / format / lint）。
> 最终口径：routes 是对默认全量分发的**精确覆写**（列出的仅按 routes 发，未列出的按目录级 target 全量分发）；
> policies 仅 5 条 routes（constitution-audit / hard-stops / outside-voice / risk-signals / review-dispatch，
> 值 = 用户草稿目标 ∪ 引用必需超集），其余 4 个（ask-question-react / auto-transition / decision-point / response-posture）走全量分发；
> 注入总量 150（路由 14 + 全量 4×34，probe 硬排除）；下文「9 条 routes / 86 份」的表述为早期方案，以本注为准。
> 读取入口保持 `assets/manifest.json`，manifest2.json 草稿已删除。

## Summary

按用户提供的 `assets/manifest2.json` 草稿格式，把 `assets/manifest.json` 从「目录名字符串数组」升级为**声明式映射**：

- `langContentDirs` / `sharedDirs` 每项变为 `{source, target, routes?}`：source=源目录，target=抽象目标路径（支持占位符 `{$SKILL$}`、`$PROGRAM$`）；
- 目录条目可带 `routes`：每文件精确目标清单（`{source: <文件名>, target: ["skills/<族>/<技能>", ...]}`），**列出的文件仅按 routes 发，未列出的按目录级默认 target 全量分发**（用户确认，routes 是对默认全量分发的精确覆写）；
- `sharedFiles` 为 `{source, target}` 单文件声明（hooks.json → `$PROGRAM$`，修正现状死声明）；
- 安装器新增 **target 解析层**（抽象路径 → 平台实际落盘路径），policies 精确分发为首个落地场景：9 个 policy 文档按引用矩阵精确注入 86 份（现状约 320 份），配套三层安装期校验与 update 指纹纳入。

## 目标语义表（已与用户确认）

| target 写法 | 语义 | 安装器解析 |
| --- | --- | --- |
| `skills` | 技能树 | skills 步骤按 nested/flat 布局落盘（现有逻辑不变） |
| `skills/polaris/<rest>` | 插件根子路径 | `<ctx>/skills/polaris/<rest>`（两种布局一致，现状 adapters/hooks/scorers/templates/scripts 落点） |
| `skills/{$SKILL$}/<sub>` | 每叶技能注入 | `<技能实际根>/<sub>/<文件>`；`skills/` 锚定 `<.platform>/skills`，`{$SKILL$}` 由安装器按布局展开 |
| `agents` / `commands` | 专用步骤标记 | agents/commands 步骤自行按平台解析（模型槽位改写、命令 psfl 布局）；resolver 仅校验 token 合法 |
| `$PROGRAM$` | 程序指定 | 不走通用拷贝；程序化处理器直读源（hooks.json → hooks 注册；mcps/*.json → MCP 合并 `.trae/mcp.json`，现状已如此） |
| routes.target `skills/<key>` | 技能根习语 | `skills/` = 平台 skills 目录锚点；剥离前缀得叶技能 key，解析为实际根：nested → `<ctx>/skills/polaris/<key>`，flat → `<ctx>/skills/polaris-<key 连字符>`；文件落到「目录 target 中 `{$SKILL$}` 之后的后缀」+ 文件名 |

- 未知 target 模式 → 安装期报错（fail-fast，无兜底）。
- `{$SKILL$}` 目录条目：routes 列出的文件仅按 routes 发；**未列出的文件按默认 target 全量分发**（注入每个叶技能，保留 `subagent-probe`/`subagent-dispatch` 硬排除以维持现状）。引用覆盖校验兜底「技能引用了已路由 policy 但不在其目标中」的漏配。
- `routes` 仅允许出现在 target 含 `{$SKILL$}` 的条目上（否则校验报错）——非技能注入目录没有定义子路径后缀，不做扩展。

## Current State Analysis

### 现状机制

- [src/core/platform/skills.ts#L473-L499](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/platform/skills.ts#L473-L499) Step 3：`policies/` 全部文件注入每个叶技能，仅硬编码排除 `subagent-probe`/`subagent-dispatch`。约 36 技能 × 9 policies ≈ 320+ 份。
- 目标路径全部**硬编码在代码里**：skills.ts Step 0 过滤 `['hooks','scorers','templates','scripts']`、Step 1 过滤 `['adapters','templates']`、[layout.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/assets/layout.ts) `PACKAGE_COMMON_PREFIXES`/`resolveInstallDest`（后者无 src 调用方，死代码）。
- [src/core/assets/manifest.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/assets/manifest.ts) 是 manifest 唯一解析方；`langDirAssets` 的 `AssetFile.shortPath` 相对 contentDir。
- manifest 现有死声明：`langFiles: ["hooks.json","codegraph.json"]`（语言根下两文件不存在；真实源 `assets/shared/hooks.json` 由 hooks 注册直读、`assets/shared/mcps/codegraph.json` 由 [trae-mcp.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/platform/mcp/trae-mcp.ts) 直读合并）；`langContentDirs` 的 `templates`（zh/en 语言包均无该目录）。manifest2 草稿已修正这两点。
- [fingerprint.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/lifecycle/update/fingerprint.ts)：skills 指纹含 policy 文件内容但不含路由——路由变更必须入指纹，否则 update 永久跳过。
- en 语言包只有 commands + skills，无 adapters/agents/policies；`walkFilesSafe` 对缺目录安全（返回空）。校验须按「当前语言源目录为空则跳过该条目校验」兜底。
- 技能源文件对顶层 policy 全部显式点名（`./policies/x.md`），无泛泛引用（实测验证），引用矩阵即事实基线。

### 引用矩阵（policies routes 初始值依据）

| policy | 接收技能（family/skill） | 数 |
| --- | --- | --- |
| ask-question-react.md | coding/plan, coding/specify, debug/diagnose, maintance/codereview, prd/discovery, prd/refine, prd/ship, prototype/blueprint, prototype/build, prototype/review, prototype/ship, testing/discovery, testing/review, testing/ship | 14 |
| auto-transition.md | coding/build, coding/design, coding/intake, coding/plan, coding/ship, coding/specify, coding/tasks, coding/verify, debug/closeout, debug/diagnose, debug/patch, maintance/codereview, prd/discovery, prd/draft, prd/readiness, prd/refine, prd/review, prd/ship, prd/testability, prototype/blueprint, prototype/build, prototype/review, prototype/ship, testing/acceptance, testing/discovery, testing/draft, testing/refine, testing/review, testing/ship | 29 |
| constitution-audit.md | coding/verify, constitution | 2 |
| decision-point.md | coding/build, coding/design, coding/intake, coding/plan, coding/retro, coding/ship, coding/specify, coding/tasks, coding/verify, debug/closeout, debug/diagnose, debug/patch, maintance/codereview, prd/discovery, prd/draft, prd/refine, prd/review, prd/ship, prototype/blueprint, prototype/build, prototype/ship, testing/discovery, testing/draft, testing/refine, testing/review, testing/ship | 26 |
| hard-stops.md | coding/build, testing/discovery | 2 |
| outside-voice.md | coding/design, coding/plan, coding/tasks | 3 |
| response-posture.md | coding/build, coding/design, coding/intake, coding/specify, coding/verify | 5 |
| review-dispatch.md | coding/tasks | 1 |
| risk-signals.md | coding/intake, coding/plan, coding/specify, coding/verify | 4 |

合计 86 份。manifest2 草稿中的 routes 示例值（risk-signals → coding/build, coding/ship 等）仅示意格式，落地以本矩阵为准。`commands/maintance/*.md` 对 `policies/auto-transition.md` 的引用是散文描述（运行时落到被引用技能自身，其路由已覆盖），不产生额外路由。

## Proposed Changes

### 1. `assets/manifest.json`：改写为新 schema（manifest2 格式 + 真实初始值）

```json
{
  "version": "0.1.0",
  "languages": [
    { "id": "zh", "name": "中文", "artifactDir": "zh", "artifactLanguage": "zh-CN" },
    { "id": "en", "name": "English", "artifactDir": "en", "artifactLanguage": "en" }
  ],
  "langContentDirs": [
    { "source": "adapters", "target": "skills/polaris/adapters" },
    { "source": "agents", "target": "agents" },
    { "source": "commands", "target": "commands" },
    { "source": "policies", "target": "skills/{$SKILL$}/policies", "routes": [ /* 下述 9 条，值为引用矩阵 */ ] },
    { "source": "skills", "target": "skills" }
  ],
  "langFiles": [],
  "sharedDirs": [
    { "source": "hooks", "target": "skills/polaris/hooks" },
    { "source": "scorers", "target": "skills/polaris/scorers" },
    { "source": "templates", "target": "skills/polaris/templates" },
    { "source": "scripts", "target": "skills/polaris/scripts" },
    { "source": "mcps", "target": "$PROGRAM$" }
  ],
  "sharedFiles": [
    { "source": "hooks.json", "target": "$PROGRAM$" }
  ],
  "ignoredFiles": ["README.md", "PROVENANCE.md", ".DS_Store"]
}
```

policies 的 9 条 routes（target 值 = 引用矩阵）：

```json
{ "source": "ask-question-react.md", "target": ["skills/coding/plan", "skills/coding/specify", "skills/debug/diagnose", "skills/maintance/codereview", "skills/prd/discovery", "skills/prd/refine", "skills/prd/ship", "skills/prototype/blueprint", "skills/prototype/build", "skills/prototype/review", "skills/prototype/ship", "skills/testing/discovery", "skills/testing/review", "skills/testing/ship"] },
{ "source": "auto-transition.md", "target": ["skills/coding/build", "skills/coding/design", "skills/coding/intake", "skills/coding/plan", "skills/coding/ship", "skills/coding/specify", "skills/coding/tasks", "skills/coding/verify", "skills/debug/closeout", "skills/debug/diagnose", "skills/debug/patch", "skills/maintance/codereview", "skills/prd/discovery", "skills/prd/draft", "skills/prd/readiness", "skills/prd/refine", "skills/prd/review", "skills/prd/ship", "skills/prd/testability", "skills/prototype/blueprint", "skills/prototype/build", "skills/prototype/review", "skills/prototype/ship", "skills/testing/acceptance", "skills/testing/discovery", "skills/testing/draft", "skills/testing/refine", "skills/testing/review", "skills/testing/ship"] },
{ "source": "constitution-audit.md", "target": ["skills/coding/verify", "skills/constitution"] },
{ "source": "decision-point.md", "target": ["skills/coding/build", "skills/coding/design", "skills/coding/intake", "skills/coding/plan", "skills/coding/retro", "skills/coding/ship", "skills/coding/specify", "skills/coding/tasks", "skills/coding/verify", "skills/debug/closeout", "skills/debug/diagnose", "skills/debug/patch", "skills/maintance/codereview", "skills/prd/discovery", "skills/prd/draft", "skills/prd/refine", "skills/prd/review", "skills/prd/ship", "skills/prototype/blueprint", "skills/prototype/build", "skills/prototype/ship", "skills/testing/discovery", "skills/testing/draft", "skills/testing/refine", "skills/testing/review", "skills/testing/ship"] },
{ "source": "hard-stops.md", "target": ["skills/coding/build", "skills/testing/discovery"] },
{ "source": "outside-voice.md", "target": ["skills/coding/design", "skills/coding/plan", "skills/coding/tasks"] },
{ "source": "response-posture.md", "target": ["skills/coding/build", "skills/coding/design", "skills/coding/intake", "skills/coding/specify", "skills/coding/verify"] },
{ "source": "review-dispatch.md", "target": ["skills/coding/tasks"] },
{ "source": "risk-signals.md", "target": ["skills/coding/intake", "skills/coding/plan", "skills/coding/specify", "skills/coding/verify"] }
```

- `templates` 从 langContentDirs 移除（zh/en 语言包均无该目录，纯死声明；shared/templates 保留）。
- `langFiles` 保留空数组（按用户草稿）；原 `hooks.json`/`codegraph.json` 死声明删除，hooks.json 移入 `sharedFiles + $PROGRAM$`。
- policies 9 个文件**全部**列入 routes：任一未列出的 policy 都会走默认全量分发（注入所有叶技能），与精确分发目标相悖。
- 实施完成后删除 `assets/manifest2.json` 草稿（避免双 manifest 混淆）。

### 2. `src/core/assets/manifest.ts`：新 schema 解析与归一化

- 类型：
  - `ContentDirEntry { source: string; target: string; routes?: RouteEntry[] }`，`RouteEntry { source: string; target: string[] }`；
  - `sharedDirs: ContentDirEntry[]`、`sharedFiles: { source: string; target: string }[]`、`langFiles: string[]`（保留）；
  - `AssetDir` 增加条目元数据：`dir`（=source）、`target`、`routes`（归一化后）。
- 归一化：source/target/routes.source 做 posix 化 + trim；routes.target 去重排序（指纹确定性）；routes.target 统一保留 `skills/` 前缀写法。
- `readAssets`：按 source 目录收集（缺目录 → 空集），附加条目元数据；新增 `sharedFileAssets`（sharedFiles 的文件收集，供 hooks/指纹消费）。
- 新增导出 `parseDirTarget(target)`：把 target 解析为判别联合 `{kind: 'plugin-root', rest} | {kind: 'per-skill', sub} | {kind: 'skills-tree'} | {kind: 'dedicated', name: 'agents'|'commands'} | {kind: 'program'}`；未知模式抛错。解析纯函数，落盘映射在消费方按平台完成。

### 3. `src/core/platform/skills.ts`：按 target/routes 重写拷贝步骤

- **Step 0（shared）**：删除 `['hooks','scorers','templates','scripts']` 硬编码过滤 → 遍历 `sharedAssets`，`parseDirTarget` 为 `plugin-root` 的条目落 `pluginRoot/<rest>/<file>`；`program` 条目跳过（程序化处理器直读）。
- **Step 1（lang 插件根内容）**：删除 `['adapters','templates']` 硬编码过滤 → `langDirAssets` 中 target 为 `plugin-root` 的条目落 `pluginRoot/<rest>/<file>`（adapters；yaml 模板 keepComments 逻辑保留）。
- **Step 2（技能树）**：target 为 `skills-tree` 的条目走现有 `resolveSkillDestPath` 逻辑，不变。
- **Step 3（每技能注入）重写**：删除 `dir==='policies'` 硬编码 → 遍历 target 为 `per-skill` 的条目：对每个文件查 `routes`（按文件相对路径精确匹配）；命中 → 仅逐 target 剥 `skills/` 前缀解析叶技能根（复用 `collectSkillLeafRoots` + `resolveInstalledSkillRoot`），落 `<技能根>/<sub>/<文件路径>`；未命中 → 按默认 target 全量分发到全部叶技能（**保留** `subagent-probe`/`subagent-dispatch` 硬排除，维持现状；routes 显式目标不限，可为任意已存在叶技能）。
- **lint 范围**：`TOOL_LINT_LANG_DIRS` 硬编码 → 由条目推导（target 含 `{$SKILL$}` 的条目 + commands 条目）。

### 4. 安装期校验（fail-fast，与现有 `validateSkillAssetsNoCrossSkillParentRefs` 同风格）

- 新增导出 `validateManifestTargets(assets)`，在 `copyPolarisSkillsForPlatform` 开头并列调用：
  a) 所有 target 能被 `parseDirTarget` 解析（未知模式报错）；
  b) routes 仅出现在 `per-skill` 条目上；
  c) routes.source ⊆ 该条目 source 目录文件集（当前语言缺目录 → 跳过该校验）；
  d) routes.target 剥 `skills/` 前缀后 ⊆ `collectSkillLeafRoots` 的 key 集合；
  e) `program` 条目的 source 存在于资产树。
- 引用覆盖检查并入 `findSkillAssetRefViolations`（复用并发读文件架构，新增第 5 类违规）：技能 md 中 `policies/([A-Za-z0-9._-]+\.md)` 引用，引用名 ∈ 当前语言 policies 文件 basename 集、该 policy **存在 routes 条目** 且该技能 key 不在 routes.target 中 → 违规（无 routes 条目 = 默认全量分发，引用天然可解析，不算违规；技能本地 policies 如 `complexity-review.md` 不在顶层集合天然跳过；当前语言无 policies 目录时跳过）。`validateSkillAssetsNoCrossSkillParentRefs` 错误头文案补该类别。

### 5. `src/core/lifecycle/update/fingerprint.ts`：类别成员与指纹随 schema 更新

- 类别文件集改为按 target 推导：skills 类 = target 以 `skills` 开头的 lang/shared 条目文件 + 技能树文件；commands/agents 类 = 对应 token 条目；hooks 类 = sharedFiles 的 hooks.json（`getHooksJsonSrc` 兜底逻辑保留）。
- skills 指纹 extra 输入增加归一化 routes 全集，否则仅改路由不改内容时 update 跳过重装。

### 6. layout.ts 死代码清理与受影响消费方

- 删除 `resolveInstallDest`、`isPackageCommonAsset`、`PACKAGE_COMMON_PREFIXES`、`hard-stops.md` 特例映射（实施时先 grep 确认 `shouldSkipAsset` 等无其他调用方再决定去留）；`install-layout.test.ts` 对应改写为 `parseDirTarget`/resolver 测试。
- 其余消费方按新类型适配：[rules.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/platform/rules.ts)（`dir.startsWith('rules/')` 判断保留，rules 条目当前不存在）、[commands.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/platform/commands.ts)、[agents.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/platform/agents.ts)、[orchestrator.ts](file:///Users/weiliu/Documents/work/projects/polaris/polaris-flow/src/core/lifecycle/install/orchestrator.ts)（agentFileNames 取 agents 条目）。

### 7. 测试更新（`test/ts/`）

- `skills-install.test.ts`：L157-L174 注入断言按 routes 修正（decision-point 不进 `prototype/review` → rejects）；L330 `coding-verify` 收 `ask-question-react.md` → rejects；新增 routes 命中用例（hard-stops 仅 coding/build、testing/discovery；review-dispatch 仅 coding/tasks）；新增默认全量分发用例（fixture 中无 routes 条目的 policy 落入每个叶技能、probe 技能除外）；注入总数 = 86；`makeAssets` fixture 改为新条目结构（带 target/routes）；校验用例（未知 target 模式 / routes 键不存在 / routes 目标技能不存在 / 引用未路由 policy，各自抛错）。
- `commands-install.test.ts`：L444 `debug/diagnose` 收 decision-point 仍在 routes 中，预期不变；全文件跑通确认无其他受影响断言。
- `update-fingerprint.test.ts`：fixture 改新 schema；新增断言「仅改 routes（内容不变）→ skills 指纹变化」。
- `install-layout.test.ts`：删除 `resolveInstallDest`/`isPackageCommonAsset` 用例，新增 `parseDirTarget` 用例（五种 kind + 未知模式抛错）。

### 8. 版本与变更记录（项目既定约定）

- `package.json` 版本 `0.23.0` → `0.24.0`。
- `CHANGELOG.md` 补条目；「最后更新时间」用 `date "+%Y-%m-%d %H:%M"` 现取现写。

## Assumptions & Decisions

- **未列出的文件走全量复制**（用户最新确认，覆盖此前「routes 即权威」选项）：routes 是对默认全量分发的精确覆写；新增未路由 policy 会静默全量注入（默认偏向广分发），被技能引用的已路由 policy 漏配仍由引用覆盖校验拦截。
- **`skills/` 前缀 = 平台 skills 目录锚点**（用户确认）；技能根的实际展开（nested 加 `polaris` 段 / flat `polaris-` 连字符命名）由安装器按布局完成，与现状落盘一致。语义表见上，若有出入以用户复核为准。
- `agents`/`commands`/`skills` 为专用步骤消费的已知 token，不做自由路径展开（命令布局、agent 槽位改写等平台逻辑天然在代码侧）；新增 target 模式 = 扩展 `parseDirTarget`，属显式边界。
- `$PROGRAM$` 不建处理器注册表（YAGNI）：程序化消费者（hooks 注册、trae-mcp）维持直读源文件，manifest 声明仅作结构文档 + 存在性校验。
- routes 仅限 `per-skill` 条目；不做通配符（`family/*`），将来需要时是纯数据/纯增量扩展。
- en 无 policies/adapters/agents 目录 → 条目空转、校验按「源目录为空跳过」处理。
- manifest2.json 草稿在 manifest.json 迁移完成后删除。

## Verification

1. `pnpm build` 通过。
2. `npx vitest run test/ts/skills-install.test.ts test/ts/commands-install.test.ts test/ts/update-fingerprint.test.ts test/ts/install-layout.test.ts` 通过后 `npx vitest run` 全量。
3. `pnpm format:check && pnpm lint`。
4. 落盘证据：临时目录 zh 安装——注入文件数 = 86；`coding/tasks/policies/` 恰有 `review-dispatch.md`；`coding/retro/policies/` 恰有 `decision-point.md` 且无其他注入文件；`subagent-probe` 无 policies 注入；en 安装无注入且不报错。
5. 指纹证据：仅改 manifest routes 后重跑 `computeAssetFingerprints`，skills 指纹变化。
