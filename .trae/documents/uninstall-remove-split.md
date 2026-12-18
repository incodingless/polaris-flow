# polaris uninstall / remove 命令拆分

## Context

当前 `polaris uninstall`（src/commands/uninstall.ts）是「项目级卸载」：对给定 path 卸 assets/deps/program 三层。需求将其拆分为两个职责单一的命令：

1. **`polaris uninstall` → 框架级卸载**：卸载 Polaris 全局程序本体（`~/.polaris` + npm 全局 polaris-flow/openspec/codegraph）。卸载前读取项目注册表 `~/.polaris/projects.json`，用 checkbox 多选（可不选）询问是否同步卸载已注册项目；选中的项目执行 **assets + deps** 卸载（连带 openspec/codegraph 项目内落盘）。**不提供 --yes，必须交互**；非 TTY 报错退出。
2. **新增 `polaris remove` → 项目退出 Polaris 支持**：承接现有项目级卸载，targets 仅 `assets`（默认）/`deps`/`all`（=assets+deps），`--keep-data`/`--yes`/`--dry-run`/`--json`/`[path]` 全保留。`program` target 从 remove 移除（归 uninstall）；现有「未 init 回退 program」逻辑删除（对应 CHANGELOG 0.18.0 既有条目须改写）。

用户已拍板：选中项目卸载范围 = 资产+第三方 deps；remove 仅项目级；uninstall 无 --yes 必须交互。

已确认事实：master（origin/main）= 0.16.0，本分支 package.json 已是 0.18.0 → CHANGELOG **追加/改写到现有 [0.18.0] 条目**，不升版本号。

## 实施步骤（按依赖序）

### 1. src/core/assets/polaris-paths.ts

`getPolarisHomeDir()`（L23-25）增加环境变量覆盖，仿 managed-projects.ts:49-54 的 `POLARIS_PROJECTS_FILE` 先例与注释：

```ts
export function getPolarisHomeDir(): string {
  // 单测用 POLARIS_HOME_DIR 隔离，否则框架卸载测试会删用户真实 ~/.polaris
  return process.env.POLARIS_HOME_DIR?.trim() || path.join(os.homedir(), '.polaris');
}
```

### 2. 新建 src/commands/remove.ts（现 uninstall.ts 整体搬入 + 收窄）

- 文件头注释：`polaris remove` 命令：项目退出 Polaris 支持（承接原 `polaris uninstall` 的项目级卸载）。
- 导出改名：`uninstallCommand`→`removeCommand`、`runUninstall`→`runRemove`、`resolveUninstallTargets`→`resolveRemoveTargets`、`UninstallTarget`→`RemoveTarget`（`'assets' | 'deps'`）、`UninstallOptions/UninstallResult`→`RemoveOptions/RemoveResult`。
- `resolveRemoveTargets`：`'all'` 展开为 assets+deps；`program` 不再是合法值（随非法值被忽略）；空 → `['assets']`。
- 删除（不留空壳，按仓库「不留兼容层」规则）：
  - `buildRemovalPlan` 的 program 分支（`~/.polaris` 条目 + link 清理 + npm 计划），`RemovalPlan.npmUninstalls` 字段
  - `buildGlobalUninstallInvocation` / `PROGRAM_PACKAGES` / `PROGRAM_BIN_NAMES` / `buildProgramUninstalls`
  - 执行段的 npm 卸载循环（L607-623）与残留 bin 检查（L626-638），`RemoveResult` 删 `npmUninstalled` / `residualBins` 字段
  - 未 init 回退 program 逻辑（L452-460）与 `uninstallNotInitFallback` 文案引用
  - 相应失效 import：`execFileSync`、`global-uninstall.js`、`self-update.js`、`npm.js`、`PACKAGE_NAME`、`OPENSPEC_PACKAGE`/`requireDependency`/`dependencyPackageName`、`CODEGRAPH_PACKAGE`、`getPolarisHomeDir`
- 保留：KEEP_DATA_SUBDIRS、plan 构建、executeRemovals（含 EACCES root 提示）、printPlan、confirm 交互、gitignore 托管块移除、JSON 输出与摘要。

### 3. 重写 src/commands/uninstall.ts（框架级卸载）

文件头注释：`polaris uninstall` 命令：卸载 Polaris 框架（全局程序本体），交互多选已注册项目后同步卸载其 Polaris 内容。

从 remove.ts 迁入并持有 program 层逻辑：`PROGRAM_PACKAGES`（polaris/polaris-flow、openspec、codegraph）、`buildGlobalUninstallInvocation`、`buildProgramUninstalls`；import `locateGlobalPackageRemovals` / `findResolvableBins`（core/deps/global-uninstall.js）、`detectPackageManager`、`getNodeToolExecutable`、`PACKAGE_NAME`、`CODEGRAPH_PACKAGE`。

流程（`uninstallCommand(options: { dryRun?: boolean })`，无 path 参数）：

1. TTY 检查：`!process.stdin.isTTY` → 报 `uninstallFrameworkNonInteractive` 错，`exitCode = 1`。
2. `lang = resolveProjectLanguage(process.cwd())`。
3. 读注册表：`listProjects(process.cwd()).projects`（managed-projects.ts，`_projectRoot` 参数本就忽略，不新增导出），过滤 `stale === false`；过滤后为空 → 打 `uninstallNoRegisteredProjects` 提示，跳过多选。
4. 打印框架标题 `uninstallFrameworkTitle` + program 计划（`~/.polaris` 目录、npm link 清理项 → `uninstallWillRemove`；npm 卸载命令 → `uninstallWillRun`）。
5. checkbox 多选（`required: false`，可不选）：`uninstallAskProjects`，choices = `{ name: `${name} (${path})`, value: path }`。复用 `@inquirer/prompts` 的 `checkbox`（参照 prompts.ts:113-117 用法）。
6. `--dry-run`：对每个选中项目调 `runRemove(projectPath, { targets: ['assets','deps'], dryRun: true })`（其内部打印计划不删除），打 `uninstallDryRunNote`，结束。
7. `confirm`（复用 `uninstallConfirm`，default false）→ 取消则打 `uninstallCancelled` 结束。
8. 执行：选中项目逐个 `runRemove(projectPath, { targets: ['assets','deps'], yes: true })`（选择即确认；失败不阻断后续项目）。
9. **顺序关键**：先跑 npm 全局卸载（execFileSync，失败逐个报 `uninstallNpmFailed` 不阻断），**后删 `~/.polaris`**——openspec/codegraph 可能装在 `~/.polaris/cli` prefix（global-uninstall.ts 候选 prefix 探测），先删目录会使 `--prefix ~/.polaris/cli` 的卸载扑空（现 runUninstall 的「先删后卸」顺序是既有隐患，框架卸载须调换）。
10. 残留复查 `findResolvableBins(PROGRAM_BIN_NAMES)`，残留打 `uninstallProgramResidual`。
11. 总结：`uninstallComplete` + 项目数 / npm 包数摘要。

### 4. src/cli/register-user-commands.ts + src/cli/index.ts

- import `removeCommand` from `../commands/remove.js`；`uninstallCommand` 仍来自 `../commands/uninstall.js`。
- `uninstall` 注册：删 `[path]` argument 与 `--targets`/`--keep-data`/`--yes`/`--json`，仅留 `--dry-run`；description 用新 `cmdUninstallDesc`；`addHelpText` 用重写的 `helpUninstallAfter`；action 加 ExitPromptError catch（仿 init 注册处 L74-79）。
- 新增 `remove` 注册：`[path]` + `--targets`/`--keep-data`/`--yes`/`--dry-run`/`--json`（现 uninstall 注册的完整搬迁），description `cmdRemoveDesc`、help `helpRemoveAfter`，action 同样加 ExitPromptError catch（现状 confirm 的 Esc 会裸抛堆栈，一并修复）。
- 两个文件头注释（cli/index.ts:3、register-user-commands.ts:29）的命令清单补 `remove`。

### 5. src/commands/i18n/messages.yaml

- 改写：`cliDescription`(508) 命令清单加 remove；`cmdUninstallDesc`(622) → 框架卸载描述；`optTargets`(625) → `'assets' (default) | 'deps' | 'all'`；`helpUninstallAfter`(637) → 框架卸载说明（读注册表多选项目 + 卸全局程序）。
- 删除：`uninstallNotInitFallback`(436)。
- 新增：`cmdRemoveDesc`（项目退出 Polaris 支持）、`helpRemoveAfter`（targets 说明，无 program）、`uninstallFrameworkTitle`（Polaris 框架卸载）、`uninstallAskProjects`（是否同步卸载已注册项目的 Polaris 内容？空格选择、可不选）、`uninstallNoRegisteredProjects`（未发现已注册项目，将只卸载全局程序）、`uninstallFrameworkNonInteractive`（框架卸载需要交互终端）。
- 沿用不新增：`uninstallConfirm`/`uninstallCancelled`/`uninstallDryRunNote`/`uninstallNpmFailed`/`uninstallProgramResidual`/`uninstallComplete`/`uninstallRemoveFailed`/`uninstallRootOwnerHint` 等（remove 与框架流程共用）。

### 6. 测试

- **删除** `test/ts/uninstall-not-init.test.ts`：3 个用例全部测回退语义，回退删除后无存在意义。
- **更新** `test/ts/uninstall-partial-failure.test.ts`：import 改 `runRemove`（remove.js），断言不变。
- **更新** `test/ts/cli.test.ts:30`：命令列表断言加 `'remove'`。
- **新增** `test/ts/uninstall-framework.test.ts`：
  - 隔离：`POLARIS_PROJECTS_FILE` + `POLARIS_HOME_DIR` 指向 mkdtemp 临时目录（注册表写两个已 init 项目 A/B）；`vi.mock('node:child_process')` 令 execFileSync 抛错 → global-uninstall 探测全落空回落 npm 命令、执行被 mock 吃掉（参照 global-uninstall.test.ts 的 mock 方式）。
  - `vi.mock('@inquirer/prompts')`：checkbox 返回 `[A路径]`、confirm 返回 true；stub `process.stdin.isTTY = true`（Object.defineProperty，非 TTY 环境必过）。
  - 断言：A 的 `.polaris/` 与 `openspec/` 被删、hooks 无残留；B 完整不动；`POLARIS_HOME_DIR/.polaris` 被删；dry-run 场景全部不删。

### 7. 文档与 CHANGELOG

- `README.md`（L13/L47/L73/L87）与 `README-zh.md`（L13/L40/L66/L80）：命令表加 remove、uninstall 小节重写为两命令说明（uninstall=框架卸载+可选同步卸载注册项目；remove=项目退出）。
- `CHANGELOG.md` 追加/改写到现有 `[0.18.0]` 条目（不升版本号）：
  - **改写/删除** Changed 里「`polaris uninstall` 在未 init 的项目上可用」条目（L13）——该行为本版本即删，未发布版本不能自相矛盾。
  - **新增** Changed 条目：uninstall 拆分为框架级卸载（读注册表多选项目同步清理 + 全局程序，npm 卸载先于 `~/.polaris` 删除修正顺序）、新增 `polaris remove` 承接项目级卸载（targets 收窄为 assets/deps/all）。
  - L18（EACCES 部分失败）与 L20（program 层全局命令卸不掉）两条 Fixed 描述仍成立（前者随 remove 保留、后者随框架卸载保留），微调措辞指向新命令归属。

## 验证

```bash
pnpm build                              # tsc 通过
npx vitest run test/ts/uninstall-framework.test.ts test/ts/uninstall-partial-failure.test.ts test/ts/cli.test.ts
npx vitest run                          # 全量
pnpm format:check && pnpm lint
```

手工冒烟（临时 HOME 隔离）：

```bash
POLARIS_HOME_DIR=/tmp/ph POLARIS_PROJECTS_FILE=/tmp/ph/projects.json node bin/polaris.js uninstall --dry-run
POLARIS_HOME_DIR=/tmp/ph POLARIS_PROJECTS_FILE=/tmp/ph/projects.json node bin/polaris.js remove --dry-run
node bin/polaris.js --help   # 含 uninstall 与 remove
```
