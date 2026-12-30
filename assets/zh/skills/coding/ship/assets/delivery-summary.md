# 交付摘要输出模板（ship Step 7）

> 本模板随 `ship` 安装（落在 `coding/ship/assets/`）。消费方：`ship/SKILL.md` Step 7。
> 按本模板输出交付摘要；各行注释标明字段来源，输出时替换为实值、去掉注释。分支模式「后续」文案按 Step 3 判定的 `MODE`（flow / bare）二选一。

```
交付完成：

  task_id     : <task_id>
  tier          : <current_tier>（complexity=<complexity_level> / risk=<risk_level>）   # 读 state.yaml requirement 节点分级三字段
  功能分支      : <git.branch>   # 代码已提交在此分支；未合并基线分支
  提交          : <已代提交 <sha> | 用户自行提交 | 未提交（先放着）| 工作区已干净>   # 来自 Step 2.5
  worktree      : <已合回产物并移除 | 未创建（工作目录模式）>
  产物合回      : <已合回主仓 .polaris/archive/<task_id>/ | 部分失败：<失败项> | 无源可合回 | n/a>
  verify 总分   : <X>（来自 state.yaml 的 `runtime.verify.overall_score`）
  产物补齐      : <已补齐四件套（源：intention.md）| 无需补齐 | 补齐失败：<reason>>   # 仅 tweak 工作流显示
  archive       : <已归档于 <openspec_archive_path> | 已延迟（B）| 已跳过（C）| 未归档（失败：<openspec_archive_error>）>   # 来自 runtime.ship.openspec_archive_result
  工作区        : <干净 | 有 <N> 项未提交改动>   # 来自 Step 7.1 末尾的检查

后续：
---
当前分支已停在功能分支 <git.branch>。合并进基线分支由你执行（工作区须干净）：
  git-flow 项目：git flow feature finish <task_id>
  简单分支模式（未启用 git-flow）：自行合并（不指名具体命令，Polaris 不代跑）
下一个变更：从入口技能（`tweak` / `normal` / `strict`）重新进入；
度量回顾：`retro`（**可选** —— 由用户**直接**说「看度量 / 复盘」调用，不经调度层）

恢复：本技能是链路终点。若会话中断，先读 .polaris/tasks/<task_id>/state.yaml 的 runtime.ship.* 与 openspec/changes/<task_id>/verify-report.md 判断落点（Step 7.1 未执行时先补），再从本技能对应 Step 续跑。
```