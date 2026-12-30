# 子代理派发路径锚定规则统一（subagent-dispatch 单源）

## Summary

确立两条路径锚定原则并落为单一出处（subagent-dispatch 技能），同时修复各派发点已存在的锚定缺口：

1. **类 A —— 技能内文档**（SKILL.md 自身的 `policies/`、`templates/`、`references/`、`prompts/`、`assets/`）：**不论是否 worktree，一律锚定主仓根 `.<platform>/skills`**（worktree 内没有 `.<platform>/`）。
2. **类 B —— 项目产物**（`openspec/`、`.polaris/`）：worktree 模式读写均锚 worktree 根；非 worktree 锚主仓根。

## Current State（探索结论）

- 技能安装根在**主仓根** `.<platform>/skills/`：nested = `.<platform>/skills/polaris/<family>/<skill>/`，flat = `.<platform>/skills/polaris-<family>-<skill>/`（`src/core/install/skills.ts`、`src/core/platform/platforms.ts`）。SessionStart 注入 `$SKILLS_ROOT` / `$PLUGIN_ROOT`，**永远指向主仓**（`src/commands/hooks/session-start.ts`）。
- worktree 建在项目内 `.worktree/<task_id>/`（`assets/zh/skills/coding/specify/SKILL.md` 5.5.2），worktree 内**无** `.<platform>/`；worktree 模式下 `.polaris` 状态与 `openspec/` 产物都在 worktree 内（主仓任务目录被改名快照）。
- 正例：`tasks/SKILL.md` 7.1 已用 `skillRoot`（类 A）+ `worktreeDir`（类 B）双锚点构造 materials。
- 已确认的锚定缺口：

| 文件 | 位置 | 问题 |
|---|---|---|
| `assets/zh/skills/coding/plan/SKILL.md` | 5.1 task_description `TemplateDir`（行 264-265） | 「本技能 ./templates/ 的绝对路径」未声明主仓锚定，worktree 模式下可能被拼到 worktree |
| `assets/zh/skills/coding/plan/SKILL.md` | 行 179 | `log/review-log.md` typo，应为 `logs/`（与行 30 标识约定、policy §4.3 不一致） |
| `assets/zh/skills/coding/plan/policies/artifact-batch-generation.md` | §3.1 第 3 步 materials 第 3 项（行 85） | 模板路径只写「本 skill templates/ 的绝对路径」，未声明主仓锚定 |
| 同上 | §4.2 mkdir（行 182）、§4.2 sed 回读（行 223） | 用 `$REPO_ROOT/openspec/...`，worktree 模式下报告在 worktree 内，目录建错、回读错根 |
| 同上 | §4.3 tail（行 249） | 相对路径依赖 cwd，未锚定 |
| `assets/zh/skills/coding/tasks/SKILL.md` | 7.1.2 mkdir（行 356） | `$REPO_ROOT/openspec/...`，同上错根 |
| 同上 | 7.1.2 skillRoot 示例（行 352） | 示例漏 family：`$PLUGIN_ROOT/tasks` 应为 `$PLUGIN_ROOT/coding/tasks`；未声明 skillRoot 恒为主仓根 |
| `assets/zh/skills/coding/design/SKILL.md` | 5.1 mkdir（行 180） | `$REPO_ROOT/openspec/...`，同上错根（其派发 materials 已用 `<worktreeDir>`） |
| `assets/zh/skills/coding/verify/SKILL.md` | 15.4 表 materials / `output_path`（行 750-751）、15.5 第 3 条（行 780） | `openspec/changes/<task_id>/code-review-report.md` 等为相对/未锚定路径，worktree 模式下会落错位置 |
| `assets/zh/agents/openspec-artifact-generate-agent.md` | 行 48 | `./templates/design-template.md` 自引用相对路径——subagent 端会按自身 cwd 重解析；模板路径应由派发 materials 提供 |

## Proposed Changes

### 1. `assets/zh/skills/subagent-dispatch/SKILL.md` — 新增「路径锚定规则」节（单一出处）

在「调用方契约」节后新增小节，内容要点（措辞以实施时精炼为准）：

- **两类路径，两个锚点**：
  - **类 A 技能内文档**：锚定**主仓根**技能安装根，与 worktree 无关。nested = `$PLUGIN_ROOT/<family>/<skill>/...`（顶层技能省略 family）；flat = `${SKILLS_ROOT}/polaris-<family>-<skill>/...`。理由：技能只安装在主仓 `.<platform>/skills`，worktree 内没有这份文件。
  - **类 B 项目产物**（`openspec/`、`.polaris/`）：worktree 模式（state.yaml `isolation=worktree` / 交接 `worktree_path` 非空）→ 锚 worktree 根；否则锚主仓根。
- **主代理职责**：构造 `materials` / `constraints.output_path` / `task_description` 内出现的一切路径时，把 `<worktreeDir>`、`<skillRoot>`、`./` 等占位与相对引用**代入实值**，产出每项可直接读取的最终绝对路径；**禁止**把占位符或相对路径原样传给 subagent 让其自行拼接。
- **subagent 职责**：`materials` 给什么读什么、`output_path` 原样写入；**禁止**自行拼接、重解析或改写路径；读不到 → 返回 `NEEDS_CONTEXT` 并列出路径，不得猜路径。

### 2. `assets/zh/skills/subagent-dispatch/references/dispatch-execute.md` — 通用约定补 1 条

「通用约定」追加第 9 条：materials 与 output_path 中的路径必须是主代理按 SKILL.md「路径锚定规则」锚定后的最终绝对路径；subagent 端禁止拼接或重解析（违例按 `NEEDS_CONTEXT` 处理，不得猜路径）。

### 3. 点状修复（含读写锚定，用户已选 B）

| 文件 | 修复 |
|---|---|
| `plan/SKILL.md` 5.1 | `TemplateDir` 改为「主仓根技能安装根下本技能 `templates/` 目录绝对路径（类 A，不随 worktree）」；materials 的 `<TemplateDir>/design-template.md` 同步措辞 |
| `plan/SKILL.md` 行 179 | `log/review-log.md` → `logs/review-log.md` |
| `artifact-batch-generation.md` §3.1 | materials 第 3 项注明「主仓根技能安装根下本技能 templates 目录（类 A）」；`./assets/generator-prompt.md` 注明为主代理读取（类 A），非派发入参 |
| `artifact-batch-generation.md` §4.2 / §4.3 | mkdir、sed 回读、tail 三处 `$REPO_ROOT/openspec` 或相对路径 → 与派发入参 `worktreeDir` 同根（worktree 模式 = worktree 根，否则主仓根），并注明锚定依据 |
| `tasks/SKILL.md` 7.1.2 | mkdir → 与 `worktreeDir` 同根；skillRoot 示例补 family（`$PLUGIN_ROOT/coding/tasks`），并注明「skillRoot 恒为主仓根（类 A）；worktreeDir 取自 state.yaml `isolation` / `worktree.path`，空 = 主仓根」 |
| `design/SKILL.md` 5.1 | mkdir `$REPO_ROOT` → 与该技能派发段 `worktreeDir` 同根 |
| `verify/SKILL.md` 15.4 / 15.5 | 定义工作区根（交接 `worktree_path` 非空 = worktree 根，否则主仓根）；materials 与 `output_path` 全部锚定为该根下的最终绝对路径 |
| `agents/openspec-artifact-generate-agent.md` 行 48 | 去掉 `./templates/...` 自引用 → 「模板以派发 materials 中提供的路径为准」 |

### 4. Assumptions & Decisions

- 只改 `assets/zh/`（英文版无维护义务）。
- 规则单一出处 = subagent-dispatch（用户已选 A）；不新建 policy 文件。
- **不碰** state 命令 `--repo-root "$REPO_ROOT"` 的系统性 worktree 问题（用户已选 B 范围；C 类全量排查不在本次）。
- 不改 `dispatch_subagent` / install 代码——纯技能文档变更，无 TS 代码改动。
- 修改不引入 `../` 跨技能引用（安装器 lint `findSkillAssetRefViolations` 会阻断）。

### 5. Verification

1. `grep` 复查：`assets/zh/skills` 派发段（subagent-dispatch 调用点附近）不再有传给 subagent 的 `./templates` / `./policies` 相对引用；`$REPO_ROOT/openspec` 在 art-batch §4.2/§4.3、tasks 7.1.2、design 5.1 已消失（state 命令中的 `$REPO_ROOT` 属系统性问题，保留不动）。
2. `npx vitest run`（本变更不涉代码，跑全量确认无回归）。
3. 人工核对 plan/tasks/design/verify 四处派发 task_description 与 materials 的锚定措辞互相一致（同一套 类 A/类 B 术语）。

### 6. Changelog

- 追加 `CHANGELOG.md` 条目（skill 内容变更必写）；核对 `package.json` version 与 master 版本：仅大一个小版本，若已有更大版本条目则追加到该版本下，条目按 `### Changed` 分组。
