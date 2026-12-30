# 命令探测回路 — 探测→展示→确认→落盘（verify 私有）

> 本文随 `verify` 安装（落在 `coding/verify/policies/`），不注入其他技能。
> 消费方：`verify/SKILL.md` Step 3（build/unit 槽）与 Step 10（contract/integration/smoke 槽）——两槽组共用本回路。
> 探测脚本 `detect-test-command.mjs` 是判定表的唯一可执行实现；本文规定回路、确认去向与收敛，不内联判定表副本。
> 🔴 执行根 = `$WORK_DIR`；config 执行期只读（H16），唯一例外口是用户批准「固化到 config」。

## 1. 回路

```
读 config → [有 confirmed 值? 直接用，不再问]
         → 无 → 调用 detect-test-command.mjs 探测 → 展示（含判定依据）→ 人工确认点
              → [确认 | 修正 → 按反馈类型分流] → 落盘 config → 可执行确认
```

**命令来源优先级（先读后探）**：`test.commands.<slot>` 有值 → 直接用（记 `runtime.verify.test_source=config`，不探测、不问）；为空 → 才进探测回路。

## 2. 探测脚本退出码

| 退出码 | 含义 | 动作 |
|--------|------|----------|
| `0` | 探测到可用命令 | 展示给用户确认 |
| `1` | 项目无此层验证 | `build` → 记 `No-Verification: 无构建入口`（不阻断）；`unit` → 按 `./test-execution.md` 三级分叉第 1 级处置 |
| `2` | 探测到但不可执行 | 按 `./test-execution.md` 三级分叉第 2 级处置（**不得当作代码缺陷**） |

stdout 为 `key: value` 行：`framework` / `command` / `evidence`（含 `文件:行`）/ `confidence` / `excluded`（失败时另有 `reason`）。

**槽位边界（写死）**：`unit` 只跑单测命令（`mvn -B test` / `./gradlew test`），不跑需外部环境的集成（`mvn verify` / `*IT.java`）；`build` 只跑编译/打包（`mvn -B package -DskipTests` / `./gradlew assemble` / `npm run build`），不跑连带测试的 `gradlew build` / `npm test`。脚本输出的 `excluded` 即该槽排除项。

## 3. 展示与人工确认

两槽（或多槽）**一次展示、一次确认**，不逐个问。展示样例：

```
槽位   : build
框架   : Node (npm)
命令   : npm run build
依据   : package.json:31 命中 scripts.build
置信度 : 高
排除   : test 脚本（编译闸门不跑测试）
```

按 `./decision-point.md` 暂停，确认时同时让用户选去向（H16 唯一例外口）：

| 去向 | 动作 | 语义 |
|------|------|------|
| **固化到 config** | 写 `.polaris/config.yaml` 的 `test:` 段：`test.commands.<slot>` + `test.source=confirmed\|corrected` + `test.confirmed_at`；**worktree 模式写主仓** config.yaml（路径取 state `git.worktree.origin_repo`），本 worktree 不落副本——coding 链路唯一的跨仓写 | 用户批准把本次命令固化为项目配置，后续任务直接复用 |
| **仅本任务生效** | 只写 state：`runtime.verify.build_command` / `test_command` + `runtime.verify.test_source=confirmed\|corrected`，config 不变 | 本次验证用完即弃，项目配置不动 |

## 4. 修正分流与收敛

| 人工反馈 | 例 | 处置 |
|----------|-----|------|
| **明确命令** | 「就跑 `npm run test:unit`」 | **不再探测** → 校验后采用（再探测会让系统猜测覆盖人的明确指令） |
| **线索 / 纠错** | 「这是 monorepo」「包管理器用 pnpm」 | **必须重探**（人给的是不完整信息，系统负责落实到命令） |

重探 ≤ **2 轮**；超限请人工直接给命令，或记 `No-Verification`。不得伪造选项。

## 5. 落盘与可执行确认

落盘按 §3 去向二选一；两条路都**必须**写 `runtime.verify.build_command` / `test_command`（本次实际执行的命令）。

**可执行确认 4 项**：① 命令在 PATH（脚本已判，不通过即退出码 2）；② 脚本/target 存在（`npm pkg get scripts.test` 非 null、`make -n test` 不报错）；③ 不是 watch 模式（执行统一加 `CI=true` 前缀，见 `./test-execution.md`）；④ 环境依赖探测不出来，只能首跑暴露 → 按三级分叉第 2 级处置。