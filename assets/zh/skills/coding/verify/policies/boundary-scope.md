# boundary-scope — 模块边界声明与越界检查 policy

> 由 `polaris{{SKN_SPR}}coding{{SKN_SPR}}verify` skill 的 Step 15.2 调用，**可选**：`openspec/changes/<task_id>/scope.yaml` 存在且非空时生效；不存在则跳过，无额外动作。

## 目的

防「改 A 模块顺手让 A 依赖了本该冻结的 B 模块」。本 change 声明 in_scope（可改动 / 引用）与 out_of_scope（冻结），verify 用「脚本粗筛 + LLM 复核」检查 in_scope 是否**新增**了对 out_of_scope 的跨模块引用，并对照 known_violations 防「已知违规扩大」。

## scope.yaml schema（可选文件）

落点：`openspec/changes/<task_id>/scope.yaml`

```yaml
# 本 change 的模块边界声明（可选）。in_scope / out_of_scope 都空 → 视同无本文件，跳过检查。
in_scope: []      # 允许改动 / 引用的模块路径前缀（相对项目根，如 src/module-a/）
out_of_scope: []  # 冻结、不应被 in_scope 引用的模块路径前缀（如 src/legacy/）

# 历史越界引用基线（可选）——首次引入边界检查时，把「已存在」的越界引用登记在这里，
# 让检查进入「防扩大」模式：同一对 (from, to) 的涉及文件只能减少、不能增加。
known_violations:
  - from: src/module-a/     # in_scope 模块路径前缀
    to: src/legacy/         # 被引用的 out_of_scope 模块路径前缀
    files:                  # 已登记的历史违规文件（只能减不能增）
      - src/module-a/old-ref.js
```

- 模块路径用**源码目录前缀**（`src/legacy/`），不用语言包名——polaris-flow 是语言无关平台，不绑定 Java 包 / Python 模块 / TS 别名
- 谁创建：项目方手动声明（有清晰模块边界的项目才配）；本 skill 不代生成
- `known_violations` 的语义：现实世界不能在引入检查的第一天把历史违规炸成一片红——历史违规登记后只做「防扩大」，不在本次清零

## 检查规则（Step 15.2 消费，两段式）

### 1. 脚本粗筛（机械）

```bash
node "$PLUGIN_ROOT/skills/coding/verify/scripts/boundary-scan.mjs" \
  --out-of-scope "<out_of_scope 目录名，逗号分隔>" \
  --files <变更文件列表>
```

脚本按语言无关正则提取 import / require / use / include，按 out_of_scope 的**目录名片段**做字面匹配，输出可疑引用清单（JSON）。**只做粗筛，不做语义判定**——相对路径、别名、同名目录可能漏报或误报。

### 2. LLM 复核 + known_violations 对照

对脚本输出的每条可疑项，逐项确认：

1. **是否真越界**（相对路径 `../` 落到 out_of_scope、同名目录误报 → 排除；别名需看项目配置）
2. **对照 known_violations** 分类：

| 分类 | 判据 | 处置 |
|------|------|------|
| **NEW**（新违规） | `(from, to)` 不在 known_violations | 记一条 **Major**，带 `文件:行` + 被引用的 out_of_scope 模块 |
| **KNOWN**（收敛） | `(from, to)` 在 known_violations 且文件在 `files` 里 | 记录不阻断 |
| **EXPANDED**（扩大） | `(from, to)` 在 known_violations 但文件**不在** `files` 里 | 记一条 **Major**，带新增文件；提示登记或解耦 |

- 无 scope.yaml / 脚本输出为空 → 跳过，无额外动作
- 脚本漏报（如纯动态加载、字符串拼接的 import）由 LLM 复核补查，但**命中才报、不保证穷尽**

## 边界（诚实声明）

- 机械扫描是**粗筛**（语言无关正则 + 字面片段匹配），不是 harness 的三轮依赖图扫描（模块级边 + 源引用 + 静态全限定）——可能漏报（相对路径 / 别名 / 动态加载），也可能误报（同名目录），故**必须 LLM 复核**，脚本结论不直接作判定
- 只查「本次 diff 新增」的引用，历史已有的不追溯（除非对照 known_violations 发现扩大）
