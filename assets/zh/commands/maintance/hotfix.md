---
name: {{CMD_NS}}hotfix
command_prefix: psfl
triggers: ["/psfl{{CMD_SPR}}maintance{{CMD_SPR}}hotfix"]
description: 修复生产故障
---

用户从「生产故障」入口进入，**预期通道 = `hotfix`**（生产 / 线上 / 灰度真实流量，已影响真实用户或数据，
来自线上告警、监控或客服工单）。

使用 `polaris{{SKN_SPR}}debug{{SKN_SPR}}diagnose` 技能，并把「预期通道 = `hotfix`」作为上下文一并交接。

**通道的指定处只有 `diagnose` 的场景分流步**——本入口只是用户的第一意图：`diagnose` 分流步会**询问用户并由此人指定**通道，**不得**因本入口的预期而在分流前动手，也不得默认某一通道。

两通道的装配顺序相同，`channel` 只决定各阶段技能的加严分支；生产通道的版本号采集（`diagnose` 内询问，分支按经典 git-flow 以版本号命名 `hotfix/<版本号>`）、保全材料按单接收（运维前置保全，缺项向修复人索要）、
回退路径硬门禁、数据脚本 / 埋点 / 开关（作为发布物料交运维执行）、独立验证与修复收尾提交（`patch` 内，提交前经人确认修复）、
修复结果反馈确认（`closeout` 内）都由对应阶段技能承接（保全与发布 / 回滚执行均由运维前置或在隔离环境完成，不在技能范围内）：

```
diagnose（诊断与方案）→ patch（实现与自验）→ closeout（关闭Bug + 自有收尾归档；git-flow 启用时打 tag 并回合 develop·release·删分支）
```

阶段之间的衔接由**各阶段技能在自己的出口**判定（`polaris-flow state next` 读 `auto_transition`，见 `policies/auto-transition.md`）；
本命令**不代做判定**，也不得在同一会话硬续跑。
