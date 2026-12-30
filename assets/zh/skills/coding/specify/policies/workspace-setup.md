# 工作区准备协议 — 分支路由、占用护栏与执行细则（specify 私有）

> 本文随 `specify` 安装（落在 `coding/specify/policies/`），不注入其他技能。
> 消费方：`specify/SKILL.md` Step 5（5.2 路由与分支决策、5.4 失败处理、5.5 worktree 执行）。
> **决策点（5.3 工作位置）、state 写入命令、finalize / precheck / worktree-create 脚本调用在 SKILL.md**；本文承载判定表、护栏与失败规则。
> 🔴 全程口径：本技能**不代管别的任务的现场**——不代提交 / 不 stash / 不切走占用任务的主目录（与 ship「不做分支管理」同一口径）。

## 1. 分支幂等路由（5.2，按 `specify-branch-precheck.mjs` 返回的 `phase`）

| `phase` | 含义 | 动作 |
| --- | --- | --- |
| `recorded-exists` | 本任务分支已确定且已建成 | 输出 `[polaris-flow 开发]澄清需求 - 分支：<recorded_branch>（已就绪，沿用）`，跳到 **5.3**（工作位置幂等门） |
| `recorded-missing` | 上次停在「写状态之后、建分支之前」 | **不问用户**：按 `recommended_checkout` 补 **5.4** 的新建（true → 带 `--checkout`；false → 只建不切——worktree 模式或主目录被占用），随后走 **5.5** |
| `recorded-other` | state 记录了其它分支（采用了当前分支，**或** 4.4 改过名） | 把 `recorded_branch` 告知用户，按首次执行走 **a → 5.3 → 5.4 → 5.5**（结果覆盖写入）。改名前建的旧分支**不删**（本技能不做分支管理），由用户自行处理 |
| `first-run` | 首次到达 | 走 **a → 5.3 → 5.4 → 5.5** |

## 2. 占用护栏（`owner` 非空 ⇒ 主目录是在途任务 `<owner>` 的现场）

- `tweak` 档固定工作目录模式 ⇒ **按 H12 阻断**：告知用户「主目录当前被在途任务 `<owner>` 占用（分支 `<cur>`），tweak 档必须用工作目录模式、无法并行」，请用户**自行** `git switch <base>` 让出主目录，或等该任务收尾后重试。🔴 本技能不代用户切分支、不 stash、不代为提交 `owner` 的改动。
- `normal` / `strict` ⇒ **不发起 a 的分支清单**：采用任何既有分支都要动主目录（占用护栏禁止切走它），**不问**，默认**新建** `<prefix><task_id>`（只建分支、不切换），随后进 **5.3**（主目录被占用 ⇒ 固定 worktree）。
- 边界（不在本步管）：占用任务既无游标 `branch` 又读不到 state（该行在 `ambiguous` 里知情展示）时判据覆盖不到它——那种情况下主目录在 `<base>`，用户自己在主目录的未提交改动属用户自己的事，git 会在切换时自行拒绝或带走，Polaris 不代管。

## 3. 分支决策 a（判定 = 脚本 payload，按序命中；动作 = 用户决策，走 decision-point）

判定所需取值（`cur` / `owner` / `mode` / `base` / `prefix` / `adoptable_branches`）已在脚本 payload 一次给齐，本步不重复取值。
`adoptable_branches` = 全部本地分支 − 基线/生产分支 − 被占用分支（游标 coding 条目 `branch` 字段，缺失回落该任务 state 的 `git.branch`）− 已被链接 worktree 检出的分支；当前分支合格时在清单内。

| 判定（按序命中） | 动作 |
| ---- | ---- |
| `owner` 非空（占用护栏已生效） | **不问**：默认**新建** `<prefix><task_id>`（基于 `<base>`），只建分支不切换，直接进 **5.3** |
| `adoptable_branches` 非空 | 按 `./decision-point.md` **单选**：列出清单分支（`cur` 在清单内标注「当前分支」）+「**新建** `<prefix><task_id>`（建议）」。选清单分支 `<X>` ⇒ **采用** `<X>`（`X` = `cur` 不动 git；`X` ≠ `cur` 由 5.4 把主目录切到 `<X>`）；选「新建」⇒ 新建 |
| `adoptable_branches` 为空 | **不问**：默认**新建** `<prefix><task_id>`（基于 `<base>`），直接进 **5.3**（新建分支 · 主目录未被占用 ⇒ 5.3 照常问工作位置） |

## 4. 分支执行失败处理（5.4）

- `feature-branch-create` 非 0 退出（stderr 有原因）：
  - 「分支已存在」⇒ **回 4.1 重新选名**（同名分支已被占用；此刻目录已改名、游标已注册——见 5.1——改任务名需同步重跑目录改名与游标更新，成本可控但非零；若同名分支是本任务上次重跑的残留，可先确认归属后直接复用或删除重建，无需改任务名），**不得**改用其它分支名或起点。
  - 其它（找不到起点 `<base>` / 切换被拒）⇒ 按 H12 阻断，同样**不得**改用其它分支名或起点。
- `git-branch-checkout` 非 0 退出（工作区脏 / 切换被拒）⇒ 按 H12 阻断，**不得**改用其它分支；请用户先自行处理未提交改动（本技能不代 stash / 不代提交）后重试。

## 5. worktree 执行要点（5.5）

- **禁止**自行执行 `git worktree add`（不管路径写在哪），**禁止**自己拼 worktree 路径——一律走 `worktree-create.mjs`。
- **显式传 `--branch "$BRANCH"`**（值 = state 记录的 `git.branch`，即 5.4 落盘的分支名字面量），**不省略**让它按当前 git-flow 配置现算缺省名——任务启用 git-flow 前后前缀可能变化（如 `feature/` → `feat/`），缺省名会与已建分支对不上（报「分支不存在」）；显式传入保证存量任务总能对上自己的分支。
- `WT_EXIT != 0` → 按 H12 阻断。`WT_EXIT == 0` → 同步主仓游标（脚本内含锁 / 写后校验，见 H12）并更新 `$TASK_ROOT`（命令在 SKILL.md 5.5）。
- 分支模式（`git.isolation=branch`）：state 仍在主仓，`git.isolation` 已随 5.3 落盘，5.5 只写工作目录字段（命令在 SKILL.md）。