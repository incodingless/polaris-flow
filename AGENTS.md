## 通用认知

- Do not preserve backward compatibility. Removeobsolete paths instead of adding compatibility layers, fallbacks, or migrations
- Choose the simplest implementation that fully meets the current requirements. Avoid speculative abstractions, configuration, and indirection.
- Grow the system in layers. Start from the smallest version that works eend to end, and add each new capability on topof a product that already works. Never trade a working product for unfinished complexity.
- Keep components modular and concerns clearly separated.
- Prefer established, well-maintained libraries when they reduce overall complexity or improve reliability. Do not reimplement common functionality without a clear reason.
- Lean on the dependencies already in the projedct before writing your own implementation or adding packages. Do not assume a library lacks a capability without checking its documentatiion and types.
- Make architectural decisions for the long term.Do not accept a stopgap that only works for now and is meant to be replaaced later


## 项目定位

Polaris Flow 是一站式工作流平台，不是单纯的 CLI 壳。本仓库同时承载：

- **安装**：`init` / `doctor` / `update` / `uninstall` 命令及平台检测逻辑
- **工作流 schema**：OpenSpec schema 模板与配置（`assets/` + `src/core/`）
- **Skills**：中英文 Skill 包与 `manifest.json` 安装清单
- **Dashboard**：本地工作台，单进程单端口。传输层在 `src/dashboard/`，前端子工程在 `dashboard/`，前端产物构建到 `dist/web/`

## 架构分层

### 仓库结构（单仓）：

```
polaris-flow/
├── src/            # CLI、命令编排、core、Dashboard API
├── dashboard/      # Dashboard 前端子工程（Vue + Vite，自带 package.json/lockfile，不参与 pnpm workspace）；由 devops/build.js 构建到 dist/web
├── assets/         # 发布到 npm 的 skills、hooks等资产，由 init 分发到用户项目
├── devops/         # 维护者构建/发布/打包脚本（build/publish/package 等）
└── dist/           # 构建产物：dist/*（后端 tsc）、dist/web（前端 vite）
```

#### backend 目录结构
| 目录 | 说明 |
| --- | --- |
| `src/` | 平台相关代码（可单独测试） |
| `src/cli/` |  Commander 入口，只做命令注册 |
| `src/commands/` | 命令编排（交互、选项解析、输出格式化） |
| `src/commands/runtime/` |  polaris-flow 运行时命令包装（hooks 更名而来，git-flow/config 并入） |
| `src/core/config/` |  配置与运行时状态读写：config.yaml / state.yaml / workflow.yaml / projects.json / 路径常量 |
| `src/core/assets/` |  发布资产解析：manifest 源路径、目标路径映射（resolveInstallDest）、资产过滤 |
| `src/core/platform/` | 平台 harness 全家桶：平台定义/探测/工具表 + skill/command/agent/rule/hook 安装实现 + mcp/subagent/rule 配置 |
| `src/core/install/` |  安装流水线：orchestrator、目录初始化动作、安装状态、init 汇总、root-guard |
| `src/core/hooks/` |  polaris-flow 各命令的核心实现（可单测 body） |
| `src/core/runtime/` |  任务运行时行为：排他锁、task-lifecycle、checkbox、phase 校验、worktree 容器 |
| `src/core/update/` |  更新域：指纹、prune、scope、dep-version |
| `src/core/deps/` |  依赖获取基础设施：registry、通道解析、npm/github 执行器、版本、自更新 |
| `src/core/integrations/` |  外部框架集成：git 域、superpowers、openspec、codegraph、bundled-skills |
| `src/core/domain/` |  共享叶类型 |
| `src/dashboard/` |  Dashboard 前端子工程，对接 frontend 静态资源 |
| `src/utils/` |  通用工具 |
| `test/` | 平台相关代码测试（可单独测试） |

依赖方向：`cli → commands → core → utils`，禁止反向依赖。

## 命名约定

- TypeScript 文件：kebab-case（如 `file-system.ts`）
- 命令模块：动词（如 `init.ts`、`status.ts`）
- 导出函数：camelCase + `Command` 后缀（如 `initCommand`）
- Skill 目录：kebab-case，入口固定为 `SKILL.md`

## 编码
- 必须为代码文件添加文件注释用于说明代码用途及定位
- 必须为函数或方法添加注释用于说明函数用途
- 遵守SOLD、DRY、kISS、YAGNI、LOD原则
- 必须使用 TypeScript 编写代码，遵守 TypeScript 最佳编程实践

## 测试

- 单元测试放在 `test/ts/`，文件命名 `*.test.ts`
- Shell 脚本测试放在 `test/shell/`，使用 Bats
- `src/cli/` 与 `src/commands/` 以 E2E 为主，单元测试覆盖 `src/core/`

## 文档

- 用户文档：README.md / README-zh.md
- 专题文档：docs/，按类别归入子目录，命名统一加日期前缀 `YYYY-MM-DD-<slug>.md`：
  - `docs/plans/`：计划 / 评审 / 审计 / 优化
  - `docs/specs/`：设计 / 规格
  - `docs/design/`：流程设计（长期）
  - 计划/评审/设计类文档不得散落在仓库根目录，必须归入上述子目录；`git mv` 后同步修正文档间互指与 `CHANGELOG.md` 的引用
- Skill 参考：assets/en/skills/reference/, assets/zh/skills/reference

## 测试

```bash
npx vitest run test/ts/cli.test.ts   # shell 脚本测试
npx vitest run                       # 全量测试
```

## 提交前检查

仓库已配置 Git pre-commit 钩子（husky + lint-staged），每次 `git commit` 会自动对 `src/` 下的暂存源文件运行 `prettier --write`（与 CI `format:check` 范围一致），编辑器无关，所有贡献者生效。

提交前建议手动确认（CI 会强制检查）：

```bash
pnpm format:check   # Prettier 格式检查
pnpm lint           # ESLint
pnpm build          # TypeScript 构建
pnpm test           # 单元测试
```
注：本地 Windows 若 `core.autocrlf=true`，未改动的旧文件可能因 CRLF 被 `prettier --check` 误报；钩子只处理暂存文件，不受影响，旧文件下次编辑时会自动转为 LF。

使用 Conventional Commits：`feat:`、`fix:`、`docs:`、`test:`、`chore:`、`ci:`、`refactor:`

## Shell 脚本规范

### Shell 边界（运行时已 node 化，勿再新增运行时 `.sh`）

`polaris init` 与技能运行时（hook 启动、技能内部脚本、scorers）已 100% node 化（`.mjs`），**运行时不再依赖 bash**。判定原则：**凡是运行时会执行的脚本一律写 `.mjs`，禁止新增运行时 `.sh`**。

保留 `.sh` 的边界（均为非运行时链，各自执行环境本就自带 shell）：

- `scripts/install.sh` / `scripts/install.ps1` = 用户分发入口（打包时由 package.sh 拷入离线包），保留
- `devops/*.sh` = 维护者构建 / 发布 / 打包，开发者本机有 shell，保留
- `test/shell/*.sh` = 测试脚本，保留

新增脚本先判「运行时 vs 非运行时」：运行时（hook / 技能 / scorer / 安装辅助）→ `.mjs`；仅落在 `scripts/`（分发入口）/ `devops/` / `test/shell/` 三类非运行时链才允许 `.sh`。

脚本必须跨平台兼容（macOS / Linux / Windows Git Bash）：

- **禁止** `sed -i`（GNU/BSD 不兼容），用 `awk` 做字段替换
- 必须兼容 `sha256sum`（GNU）和 `shasum -a 256`（BSD/macOS）
- 所有可选 grep 结果加 `|| true` 防止 `pipefail` 误杀
- 新增脚本必须加入 `beforeEach` 的拷贝列表和 manifest.json

脚本位置（按「面向谁」分类，不要混放）：

- **`scripts/`** = 用户分发入口与内部工具：`install.sh` / `install.ps1`（用户分发入口，package.sh 打包时拷入离线包根）、`check_state_yaml_three_way.py`（state 模板/TS 类型/技能引用三方一致性校验，已接入 CI）
- **`devops/`** = 维护者的构建·发布·打包脚本：`dev.sh`（入口：状态看板 + 命令菜单）、`build.js` / `build.sh`（构建）、`publish.sh`（发布到 Nexus）、`package.sh`（离线安装包打包，产物输出到 `releases/`；`--full-offline` 打纯离线包——构建 polaris 本体并用 `bundle-deps.mjs` 把三件 npm 包的依赖闭包打进 tgz，安装不依赖 Nexus）、`bundle-deps.mjs`（把 npm tgz 的运行时依赖闭包打成自包含 tgz）、`prepublish-check.js`（发布前密钥扫描）、`polaris-preseed.cjs`（bundle 预种）、`sync-bundled-skills.mjs`（附带技能版本检查与升级）
- **`devops/vendor/`** = **外部引入组件的本地后备副本**（`superpowers/`、`bundled-skills/`、`tgz/`）：优先从 GitHub / npm 拉取，本地副本只为网络慢或下载超时时保住一次安装成功率；**不提交 git**（`.gitignore: devops/vendor/*`）。`package.sh` 负责把它们打进 `release/components/` 随离线包分发。
- 判据：用户分发入口与内部工具放 `scripts/`；维护者构建/发布/打包放 `devops/`

## 脚本依赖关系

新增共享工具函数时（如 hash、yaml 解析），如果两个脚本都需要，允许在各自脚本中独立实现，不强制抽共享文件。

## 双语言 Skill

skill 优化时只写中文版本（`assets/zh/skills/`）；英文版（`assets/en/skills/`）**现阶段不存在维护义务**——待中文版本稳定之后再写英文版本，期间不与中文版同步。

## 中文术语翻译规范

中文文档不得把英文 “gate” 直译为“门”（如“压缩门”“调试门”“确认门”），这种译法在中文语境下不自然。应按实际含义翻译：

- `gate`（阶段性检查/阻塞点）→ 根据语境用“协议”“阶段”“检查”“阻塞点”等，如 `debug gate` → “异常调试协议”
- 修饰词性质的 `proactive/active` → “主动式”，如 `proactive context compression` → “主动式上下文压缩”，不写作“主动压缩门”
- 英文版保持原术语（如 Debug Gate），仅中文版需要遵循本规范

## 代码检索规则

本项目已建立 CodeGraph 代码知识图谱（.codegraph/）。

- 凡是涉及代码探索的任务（查找符号定义、调用链、影响面分析、理解模块结构、跨文件定位），必须优先调用 codegraph 的 MCP 工具（如 codegraph_explore），而不是先用 grep/glob/逐个读文件。
- 仅当 codegraph 返回为空、索引缺失或工具不可用时，才回退到常规文件检索，并提示我运行 codegraph sync 更新索引。
- 精确读取某个已知文件的具体内容时，可直接读文件，无需走图谱。
