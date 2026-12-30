# src/ 全面重构方案（四阶段）

## Summary

四份并行审计（hooks 链路 / config-state 域 / install-deps-commands 层 / dashboard-utils-integrations）确认了用户判断并定位到 40+ 项具体问题，全部有文件+行号证据。重构按风险分四阶段执行：

1. **死代码清除**（纯删除，零行为变化）
2. **utils 收编 + 重复实现合并**（新增 utils 原语，收敛 9 类重复）
3. **分层违规下沉**（commands/dashboard 业务 → core，统一输出与错误处理，init 三 flag 接通贯穿）
4. **大文件拆分与改名**（task-state-entry / git-flow / hooks-rest 等）

每阶段结束跑全量验证（lint + format + build + vitest），通过后进下一阶段。

## Current State Analysis（关键结论）

- 总量 ~2.6 万行 TS，107 个测试文件，core 模块测试覆盖良好，重构有护航。
- **死代码族**：prototype/requirement/testcase-state.ts 三文件（6 导出零消费且根结构与真实落盘 `workflow.phase` 漂移）、polaris-global-config.ts 整文件、domain/types.ts、2 个死常量、10 个 @deprecated 出口、detect.ts 死分支——违反 AGENTS.md「不留兼容层」。
- **循环依赖**：`core/assets/polaris-paths.ts:11` ↔ `core/config/workflow-state.ts:13`（type-only import 目前靠 erase 侥幸运行）。
- **utils 荒诞局面**：yaml-io 的 `writeYamlFile` 零消费而 5 处手写同逻辑；yaml-io 缺「读 YAML」原语导致全仓 9 处手写 `readFile+parseYaml`；json-io 遭 3 处绕过。
- **重复造轮子**：git() helper 3 份逐字 + 4 处变体；仓库根解析 4 处；flattenLeafPaths 逐字两份；state.yaml 持久化两套并行；openspec/codegraph 三通道安装 ~80 行同构；命名空间归属判定 3 处平行。
- **分层违规**：commands/hooks/session-start.ts 混持久化；remove.ts buildRemovalPlan 藏归属判定；update.ts 藏 lock 合并；dashboard/scan/state.ts 第二套 state 解析；dashboard/api/tasks.ts 校验口径与 core 脱节；core/hooks 40 处 console 直写。
- **已知反例（不动）**：`cli/register-runtime-commands.ts`（纯声明式）、`core/doctor.ts`+`commands/doctor.ts`（分层典范）、`dashboard/static.ts`、`core/platform/*`、`core/deps/version.ts`。

**已定决策**（用户确认）：
- init 的 `--github-mirror/--npm-registry/--local-path` 三 flag 为有效逻辑，**保留并接通贯穿**（不得删除）。
- 四阶段全做。

---

## Phase 1：死代码清除（纯删除）

### 1.1 删除三个死 state 文件
- 删 `src/core/config/prototype-state.ts`、`requirement-state.ts`、`testcase-state.ts`。
- 依据：`createDefault*/save*ToFile` 6 个导出全仓零消费；真实初始化走 task-kind-layout 的 `stateTemplate` + `initPatches`；三文件的顶层 `phase` 结构与真实落盘 `workflow.phase`（task-kind-layout.ts:183/226/271）漂移。
- 同步检查 `test/ts/` 有无引用（预期无）。

### 1.2 删除 polaris-global-config.ts
- 删 `src/core/config/polaris-global-config.ts` 整文件。
- 依据：与 polaris-project-config.ts 注释逐字相同却互为镜像类型（PolarisGlobalConfig vs GlobalPolarisConfig，后者零消费）；用 JSON 解析器读 YAML；硬编码 `version: '0.1.0'`。
- 同步删 `test/ts/polaris-config.test.ts` 中针对该文件的用例（保留 project-config 部分用例）。

### 1.3 重建 domain/types.ts 为共享叶类型层（同时解循环依赖）
- `src/core/domain/types.ts` 重写为：
  - `InstallScope = 'global' | 'project'`（从 polaris-paths.ts:13-14 移入）；
  - `WorkflowTaskKind`（从 workflow-state.ts:32 移入）；
  - `TaskStorageSegment`（从 polaris-paths.ts 移入）；
  - 删除零消费的 `InstallMode`。
- `polaris-paths.ts`、`workflow-state.ts`、`task-state.ts`、`task-kind-layout.ts` 改为 import domain，消除 polaris-paths ↔ workflow-state 双向 import。

### 1.4 清理 polaris-constants.ts
- 删死常量 `POLARIS_FLOW_PLUGIN_NAME`、`POLARIS_PLUGIN_PREFIX`。
- 硬编码 `'polaris'` 的 2 处改用 `POLARIS_PLUGIN_NAME`：`core/config/polaris-project-config.ts:331`、`core/install/hooks.ts:52`。

### 1.5 删除全部 @deprecated 出口（10 个）
- workflow-state.ts 5 个 cursor 别名（:116/132/188/213/237）。
- utils/json-io.ts `readJsonFile`（:53）。
- core/hooks/task.ts 两个旧 Result 别名（:64-66）。
- core/assets/polaris-paths.ts `getChangeArchiveDir`（:330）——先改唯一调用点 `core/hooks/harness-sync.ts:8,56` 直接用底层函数，再删。
- core/assets/layout.ts `getTopLevelSkillName`（:117）。

### 1.6 detect.ts 死分支
- 删 `core/integrations/detect.ts:308-328` 第二个不可达 `isCmdAvailable('openspec')` 分支、:342-362 同路径双判、:461 重复文案。

### 1.7 小项
- 删 `core/hooks/task-state-entry.ts:310-312` `nowIso` 别名（内部改用 localIso）。
- 删 `core/config/task-kind-layout.ts:343-345` `parseTaskKind` 纯转发，调用方（commands/hooks/draft-create.ts、task-lifecycle.ts）直接用 `parseWorkflowTaskKind`。
- 删 `core/assets/layout.ts:49` `getPluginRootRel` 未用参数 `_projectPath`。

### 1.8 core/install.ts 并入目录
- `src/core/install.ts`（305 行）内容迁为 `src/core/install/orchestrator.ts`；保留目录内统一 barrel `src/core/install/index.ts`（收敛现有 8 组 re-export）；删除根级 install.ts。
- 修正混用导入：`commands/init.ts:55` 的深导入 `install/hooks.js` 统一走 barrel。

**Phase 1 验证**：`pnpm format:check && pnpm lint && pnpm build && npx vitest run` 全绿。

---

## Phase 2：utils 收编 + 重复实现合并

### 2.1 yaml-io 补原语
- 新增 `readYamlObjectOrEmpty(path, fallback)`：exists → readFile → parseYaml → catch → fallback。收编 9 处手写：workflow-state.ts:180、task-state.ts:579、dashboard/scan/state.ts:179、dashboard/scan/tasks.ts:112、polaris-project-config.ts、install/channels.ts:10、commands/i18n/index.ts:4、core/hooks/draft-create.ts:9、core/hooks/task-state-entry.ts:8（同步读点如 scan/state.ts 可加同步变体 `readYamlFileSync`）。
- 新增 `patchYamlFile(path, patch: (obj) => void)`：keepSourceTokens 读 Document → flattenLeafPaths → setIn → String(doc) 保注释写回。实现取自 task-state.ts:639-678，随后删除 task-state-entry.ts:261-307 的 `flattenLeafPaths`/`loadStateObject`/`saveStateObject` 三函数（与 task-state.ts 逐字重复的第二套持久化），task-state-entry 改走 task-state.ts 的读写 API。
- 2 处手写 YAML 写盘改用现有 `writeYamlFile`：task-state.ts:599-603、workflow-state.ts:221-235。

### 2.2 dotted-path 下沉 utils
- 新建 `src/utils/dotted-path.ts`：`getByPath`/`setByPath`（自 task-state-entry.ts:101-133）。`flattenLeafPaths` 由 2.1 收进 yaml-io 内部，不再导出。

### 2.3 git 执行与仓库根收敛
- 新建 `src/utils/git-run.ts`：`runGit(args, cwd)`（统一 execFileSync 封装）+ `resolveRepoRoot(cwd)`（rev-parse --show-toplevel）。
- 收敛 7 处：git-flow.ts:134-141、git-init.ts:28-35、worktree.ts:48-55（3 份逐字）；workflow-state.ts:243 tryGitArgs、workflow-entry.ts:139-151 resolveRepoRoot、install/root-gitignore.ts:207、install/layout.ts:97（4 变体）。
- `resolveGitRoot`（workflow-state.ts:252）与 `resolveRepoRoot` 合并为一，调用方（hooks/task-entry.ts:256、commands/update.ts:359）改 import utils。
- `findRepoRootFromState`（task-state-entry.ts:638，向上找 .polaris 的 worktree 语义）保留但改名 `resolveRepoRootFromStatePath` 以示区别。

### 2.4 workflow-state.ts 错层迁出
- `tryGitArgs`/`resolveGitRoot`/`resolveMainRepo`/`resolveLinkedWorktreeMainRepo`（workflow-state.ts:242-295）迁至 `src/utils/git-run.ts`（或并入 2.3 的新位置）——config 层不应含 execFileSync。

### 2.5 file-system 扩充
- 新增 `readDirSafe(dir)`：收编 remove.ts:105-112、update/prune.ts:64-71、deps/probe.ts:30-37 三份。
- 新增/导出 `toPosix(p)`：收编 23 处 `replace(/\\/g, '/')`（skills.ts×6、assets/layout.ts×6、manifest.ts×4、hooks.ts×2、self-update.ts×2、prune.ts、agents.ts 等；prune.ts:54-56 现有实现上提）。
- `walkFilesSafe` 增加 `filter` 可选参数：收编 dashboard/scan/files.ts:37-56、platform/subagent/scan-agents.ts:109-137 两份平行递归遍历。

### 2.6 time.ts 扩充
- 新增 `mtimeIso(statOrPath)`：收编 dashboard/api/configs.ts:38、scan/tasks.ts:97-103、scan/state.ts:171-175 三份同构 try/catch。
- 修正时区违例：core/runtime/phase-validation.ts:86 `new Date().toISOString()` → `localIso()`（与 workflow-lock.ts:52 对齐）。

### 2.7 json-io 收编
- `core/install/install-state.ts:75-79` 手写 JSON 写盘 → `writeJsonPretty`。
- `core/runtime/managed-projects.ts:58-78` 自实现读改写 → `updateJsonFile`（顺带修复其缺尾换行与 json-io 约定漂移的问题）。
- `commands/hooks/session-start.ts:169-171` probe 快照写入 → `writeJsonPretty`（若 Phase 3 未先下沉该函数则此处仅改调用，下沉后随迁）。

### 2.8 复制管线统一
- `utils/file-system.ts` 新增 `toCopyStats(result)`：收编 install/skills.ts:500-506、commands.ts:159-165、rules.ts:36-42 三份逐字映射。
- `install/agents.ts:56-84` 手写循环迁入 `runCopyJobs` CopyJob 体系。

### 2.9 杂项常量化
- `core/domain/types.ts` 增 `DEFAULT_LANGUAGE = 'zh'`（languages.ts 内），替换 13+ 处 `'zh'` 字面量（task-state.ts:407、polaris-project-config.ts:191、commands/config.ts:31,34,42、i18n/index.ts:133、update.ts:154、init.ts:379、dashboard/server.ts:66、dashboard/api/check.ts:46、install/source-installer.ts:38、commands/prompts.ts:201）。
- 新增 `DRAFT_PREFIX = 'draft-'` 常量（放 core/domain/types.ts），替换 draft-create.ts:76、task-entry.ts:187-189 两处硬编码。
- 新增 `utils/open-path.ts` `openPathInFileManager(p)`：收编 dashboard/server.ts:43-59 openBrowser 与 dashboard/api/filesystem.ts:111-117 revealPath 两份平台分支。
- `core/hooks/worktree.ts:229-234` 手写 dirty 判定改用 GitFlow.isWorkingTreeDirty；:80 内联正则改用 git-flow.ts:124 `TASK_ID_PATTERN`（从 git-flow 导出）。
- `core/update/dep-version.ts:23-25` `isConcreteVersion` 移入 `core/deps/version.ts`，doctor.ts:19 改 import。

**Phase 2 验证**：同 Phase 1 全量命令 + `npx vitest run test/ts/yaml-io.test.ts` 等新增用例。

---

## Phase 3：分层违规下沉（commands/dashboard → core）

### 3.1 init 三 flag 接通贯穿（保留，使 flag 真正生效）
现状：三 flag 在 `cli/register-user-commands.ts:43-50` 注册、:54-71 解析传入 `initCommand`，但 `runInit` 从未读取；`InstallChannelOverrides`（channels.ts:189-205 的 overrides 参数）生产零调用，仅测试使用——参数被校验后静默丢弃。

贯穿改造：
1. `commands/init.ts` `runInit`：读取 `options.githubMirror/npmRegistry/localPaths`，构造 `InstallChannelOverrides`，`resolveInstallChannelConfig(overrides)` resolve **一次**得到 channel，作为参数贯穿传给所有依赖获取入口。
2. `core/deps/install-dependency.ts`：`acquireDependency` 与 `resolveDependencyVersion` 增加必填 `channel: InstallChannelConfig` 入参，删除内部 :105/:158/:197 的自行 `resolveInstallChannelConfig()`——同时修复「同一份 channel」不变量（latest-version.ts:8-11 声明的「探测与安装必须共用同一份 channel」由注释约定升级为签名约束，杜绝查版本与装版本来自不同仓库）。
3. `core/integrations/openspec.ts`（ensureOpenSpecCli，:295）、`codegraph.ts`（ensureCodegraphCli，:66）、`superpowers.ts`（:209）：签名增加必填 channel 入参并删除内部自行 resolve；调用链上层（init/update 编排方）统一 resolve 后贯穿传入。3.6 节的 `ensureCliTool` 收敛同样以 channel 为必填参数。
4. `commands/update.ts:522` 已 resolve 一次传给 `resolveLatestVersion`，改造后同一份 channel 继续传入安装路径。
5. 测试：`test/ts/channels.test.ts` overrides 用例保留；新增贯穿用例断言 init 传入的 overrides 到达 acquireDependency 且为同一份 channel 实例；`init.test.ts` 增 flag 生效用例。

### 3.2 commands/hooks 业务下沉 core
- `commands/hooks/session-start.ts`：`toSessionRuntimeEnv`（83-101）、`persistRuntimeEnv`（151-160）、`persistSubagentProbeCache`（165-178）、`appendClaudeEnvFile`（207-216）、`formatSessionPathContext`（106-146，含 137-144 死注释）全部迁入 `core/hooks/session-start.ts`；命令层只留「调 core → 组装结果」。三连 resolve 路径收敛为 1 次（分发器已 resolve）。
- `commands/hooks/handler/resolve-platform.ts` 整文件迁为 `core/hooks/resolve-platform.ts`（更新 host-hook-handler.ts 与测试 import）。
- `commands/hooks/workflow-entry.ts:28-43` `parseSets` 改为返回 `{ error?: string }`，删除 process.exitCode 控制流（:52-55 轮询删除）。
- 双重校验收敛：`usesDraft/taskId` 校验删 commands/hooks/task-lifecycle.ts:26-30 一份，保留 core/hooks/task.ts:187-197；kind 解析三层（draft-create.ts:13-18、task-lifecycle.ts:19-23、core/hooks/task-entry.ts:342-345）收敛为 core 一份。

### 3.3 core/hooks 输出通道统一
- core/hooks 各命令入口（runWorkflowEntry/runTaskStateEntry/runTaskInit/runTaskFinalize/runDraftCreate/runIntentionValidate/runTasksLint/runHarnessSync/runDeliveryCleanup 等）统一返回 `{ payload?, lines?, message?, exitCode }` 结构化结果，删除 core 内 ~40 处 console 直写（task-state-entry 21 处、workflow-entry 11 处、harness-sync 8 处、phase-validation 1 处）。
- 新建 `commands/hooks/emit-result.ts`：`emitHookResult(prefix, result, { payloadMode: 'json' | 'lines' })`——payload 走 stdout，message 走 stderr `[prefix] 阻断：`，exitCode 写 process.exitCode。收编 hooks-rest.ts 13 处 + task-lifecycle/task-entry/intention-validate/draft-create/state/task-state-entry 各处，约 20+ 份样板。
- 既有 HookIo（session-start 用）保留不动。
- 测试护航：hooks-rest.test.ts、workflow-entry.test.ts、task-state-entry.test.ts、state-next.test.ts 同步断言输出。

### 3.4 commands 生命周期命令业务下沉
- init.ts：`generatePolarisGlobalConfig` + `DEPRECATED_GLOBAL_CONFIG_KEYS`（702-753）迁 `core/install/`（如 `core/install/global-config.ts`）；`classifyInitSummary`（121-155）迁 core（测试改指 core）；`evaluateRootGuard`/`assertNotRunningAsRoot` 与 uninstall.ts `isRunningAsRoot` 合并为 core 单点。
- remove.ts：`buildRemovalPlan`（151-260）归属判定与 `core/update/prune.ts:144-198`、`core/install/root-gitignore.ts:60-75` 三处平行合并为 `core/update/ownership.ts`（单一命名空间归属模块，prune/remove/root-gitignore 三方消费）；`executeRemovals`（271-298）留 commands 编排。
- update.ts：install-state 回写合并（536-573）迁 `core/install/install-state.ts`；`findInstalledPlatforms`（167-186）与 remove.ts:138-148、doctor.ts:377-385 三处收敛到 `core/platform/platforms.ts` 或 detect 下沉点。
- uninstall.ts：`executeFrameworkUninstall`（136-227，卸载顺序不变量）迁 `core/deps/global-uninstall.ts`；pm 分派三处（uninstall.ts:71-86、self-update.ts:93-114、global-uninstall.ts:246-267）收敛为单一 `buildPackageManagerCommand`。
- init.ts:485-493 硬编码中文文案改走 i18n 或 core 消息表。

### 3.5 dashboard 业务下沉 core
- `dashboard/scan/state.ts:148-205` `readTaskRuntime` 改用 core `loadTaskStateFromFile`（接受任意 statePath，归档亦可用），保留 title 兜底/phaseStatuses 纯 UI 派生；`scan/tasks.ts:106-119` `readKindFromArchive` 同理。
- `dashboard/api/tasks.ts`：
  - 阶段校验（426-452）下沉 core：core 新增「目标阶段合法性 + 只推进不回退」校验（统一走 `phasesForMode` mode 子序列口径，修复 dashboard 全序列口径分裂），dashboard 只传参收错；
  - 四份「定位任务守卫」（351-356/414-424/541-551/641-651）收敛为单点 `resolveActiveTaskOr400`；
  - `buildPhaseGroups`（148-195）与 workflow.ts:76-101 分组投影合并为 core 单函数（core/config/task-kind-layout.ts 旁）；
  - 三个写端点的 rawBody JSON.parse 上移 router.ts（错误文案 `'无效的 JSON 请求体'` 4 处收敛）。
- `dashboard/router.ts:200-217` reveal 白名单组装下沉 api/filesystem.ts。
- `dashboard/server.ts:76-82` 双语硬编码改走 `t()`。

### 3.6 错误处理与探测收敛
- `core/deps/npm.ts:229-254` `describeNpmFailure` 并入 `core/command-error.ts`；`install-dependency.ts:123-127`、`cli-installer.ts:58-59,103-105` 失败报告统一走 `printCommandErrorDetails`（与 openspec.ts:311-314 对齐）。
- `core/integrations/detect.ts` 平台探测三函数（detectPlatforms/hasSkills/getBaseDir）+ `getInstallHints`（415-465）迁 `core/platform/detect.ts`；detect.ts 只留 superpowers/openspec 插件探测；`getBaseDir` 与 platforms.ts `getPlatformContextDir` 口径合一。
- openspec.ts `ensureOpenSpecCli` 与 codegraph.ts `ensureCodegraphCli` 同构 ~80 行收敛为 `core/deps/cli-installer.ts` 新增 `ensureCliTool(name, spec, channel, { upgrade })`；两文件变薄为参数配置（升级语义纯函数、降级提示、npm/git/local 三通道、失败保旧版逻辑全部复用）。

### 3.7 hooks ↔ runtime 双向依赖解环
- 现状：hooks → runtime（task.ts:38、task-state-entry.ts:20/22-26、workflow-entry.ts:41）且 runtime → hooks（runtime/tasks/task-lifecycle.ts:19-22）。
- runtime/ 保留纯机制：workflow-lock、tasks/tasks-checkbox、phase-validation、managed-projects。
- 领域流程收敛：runtime/tasks/task-lifecycle.ts 的 `validateChildren`（纯领域校验）与 split/finish 流程在 Phase 4 与 hooks/task.ts 合并时一并归位（见 4.1），消除 runtime→hooks 反向边。
- `runtime/tasks/task-lifecycle.ts:221-229` 手拼路径改用 polaris-paths.ts 的 `getTaskIntentionPath`/`getChangeArchiveDir`（后者 Phase 1 已处理 deprecated，改用其底层函数）。

**Phase 3 验证**：全量命令 + hooks-rest/workflow-entry/task-state-entry/dashboard-write/dashboard-scan 等相关测试。

---

## Phase 4：大文件拆分与改名

### 4.1 任务生命周期收敛（消除 hooks/runtime 同域两目录）
- `core/hooks/task.ts`（init/finalize）改名 `core/hooks/task-init.ts`（文件头注释自称「任务生命周期」与名错位）；若 Phase 3.7 已把 runtime/tasks/task-lifecycle.ts 的 split/finish 与之合并为 `core/tasks/lifecycle.ts` 则以合并为准——执行时按依赖可达性取最小改动路径，二选一，不两套并存。
- `commands/hooks/task-lifecycle.ts`（聚合入口）保持，更新 import。

### 4.2 task-state-entry.ts（929 行）拆分
前置：Phase 2.1/2.2 已收走持久化与 dotted-path。剩余拆分：
- `parseSetValue`/`parseSetAssignment`（:138-172，CLI 值语法）→ `commands/hooks/parse-set-value.ts`；
- 阶段块纯函数 `resolveBlockStyle`/`phaseBlockPrefix`/`applyEnterPhase`/`applyCompletePhase`/`applyIdentity`/`extractIdentity`（:177-409）→ `core/hooks/phase-block.ts`；
- `PHASE_EXIT_RULES`/`checkPhaseExitFields`（:427-489）并入 `core/runtime/phase-validation.ts`（同族校验归位），同步修正 workflow-entry.ts:503-504 与 phase-validation.ts:10-11 两处互相矛盾的注释；
- `runSetCheckbox`（:826-929）迁 `core/runtime/tasks/checkbox-entry.ts`；
- `resolveStateFilePath`（:203-239）与 polaris-paths.ts `resolveTaskStatePath` 双口径收敛为一（polaris-paths 为主，worktree 指针跳转逻辑并入）；
- 主入口 `runTaskStateEntry`（:494-635）内两段近似 checkPhaseWrite 循环（551-572 / 577-601）合一。

### 4.3 git-flow.ts（897 行）拆分
- `core/integrations/git/git-branch-model.ts`：配置/查询/createFeatureBranch/snapshot + isAncestor/tagCommit/commitOf 私有；
- `core/integrations/git/git-hotfix.ts`：createHotfixBranch/hotfixFinish/suggestHotfixVersion + 版本段比较纯函数；新增 `mergeNoFFWithAbort` helper 消灭 4 份 checkout→merge→catch abort 样板（615-630/659-673/694-709/513-526）；
- `core/integrations/git/git-workspace.ts`：switchTo/stashPush/commitAll；
- `GitFlow` 类名保留为 branch-model 门面（改名牵连大、测试 git-branch/git-flow/git-init 已覆盖，文件头注释修正「非 git-flow 工具封装」表述）。

### 4.4 commands/hooks/hooks-rest.ts 按域拆分
- git 系列命令（branch create/merge/list/checkout/status/stash/commit/hotfix×3）→ `commands/git-flow.ts`；
- tasks-lint / constitution-validity / harness-sync / ship-cleanup / worktree 各自成文件（与 core 模块一一对应）；
- 删除 re-export 层，`cli/register-runtime-commands.ts:13-34` 直接 import 各文件；`hooks-rest.test.ts` 同步拆分。

### 4.5 task-state.ts（700 行）瘦身
- 类型块（:30-362，330 行）独立 `core/config/task-state-types.ts`；
- `createDefaultTaskState`（:403-571，170 行人工复写模板默认值）瘦身为兜底必需的 partial 合成（patch 场景不重建全量默认值）；
- `deepMerge`（:378-400）移入 `src/utils/object-merge.ts`。

### 4.6 workflow-state.ts 5-kind 单一真相
- 9 处 kind 清单重复（:32/35-36/39-45/47-53/64-79/82-93/122-130/158-170/225-231）由 `WORKFLOW_TASK_KINDS` 单一数组派生（listKey = `${kind}_tasks` 规则统一），新增 kind 只改 1 处。

### 4.7 改名与双轨收敛
- `commands/hooks/state.ts` → `commands/hooks/state-next.ts`（与 core 对齐）；
- tasks 路径 API 双轨收敛：`getTasksDir/getTaskDir/getTaskStatePath`（polaris-paths.ts:226-243）实现改为调用 kind 版（:265-285），5 个消费文件不动 API；
- `getWorkflowStatePath`/`getWorkflowConfigPath` 双名合一（保留 getWorkflowConfigPath，转发删除）；
- `commands/hooks/session-start.ts` 等命名复核（4.1 执行时一并处理）。

**Phase 4 验证**：全量命令 + 受影响测试（task-state-entry/git-*/hooks-rest/dashboard）逐个跑。

---

## Assumptions & Decisions

1. init 三 flag **保留并接通贯穿**（用户明确：有效逻辑，不得删除）；channel 改为必填参数以固化「同一份 channel」不变量。
2. core/hooks 输出统一为「结构化结果 + 命令层 emitHookResult」，HookIo 仅保留 session-start 现有用法，不扩散。
3. `register-runtime-commands.ts` 不动（审计确认纯声明式）；`core/doctor.ts` 分层模式不动。
4. dashboard JSON 错误响应恒 200 的隐式契约保留（本地工具，不在本次范围）。
5. `tasks.ts`（dashboard）722 行不在 Phase 4 单列拆文件——Phase 3.5 下沉后自然瘦身，剩余若超 ~450 行再拆。
6. 行为变化原则：Phase 1-2 无行为变化；Phase 3 的行为面变化仅两处——3.1（三 flag 接通后生效，属修复静默丢弃缺陷）与 3.3（输出通道统一，stdout/stderr 契约由测试断言锁定）；Phase 4 为纯移动/改名。
7. 遵守仓库规则：不新增运行时 .sh；单测放 test/ts/；core 单测覆盖；提交走 Conventional Commits（feat/refactor/chore 按阶段）。

## Verification

每阶段结束执行：

```bash
pnpm format:check && pnpm lint && pnpm build && npx vitest run
node scripts/check_state_yaml_three_way.py   # state 模板/TS/技能引用三方一致
```

- Phase 3.3 输出通道改造后，额外人工抽查一条 hook 命令的 stdout/stderr 契约（`polaris-flow workflow-entry --change <x>` 等）。
- 最终全绿后按阶段分批提交（refactor: …），pre-commit 钩子自动 prettier。
