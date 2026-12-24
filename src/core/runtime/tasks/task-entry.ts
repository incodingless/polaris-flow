/**
 * `task-entry`：**`intake`（任务管理与调度层）专用的「进入任务」原语**。
 *
 * 把「选任务 → 判阶段 → 建任务」收敛成**一次调用**，返回一个 `action`；
 * `intake` 只按 `action` 分派动作，不复制任何判定表。
 *
 * **调用位置**：`intake` 的 Step 3。它是**写**操作 —— `create` 时**一步**建目录
 * + 写 `workflow.mode` + 注册游标（幂等）。
 * 只想**读**列表（`intake` 的 Step 1 恢复分发）请用只读的 `workflow-entry get-active-changes`。
 * 两条进入 `create` 的路径：**零个在途任务**（默认），或**显式 `--create`**（已有正式任务在途时并行新建）。
 *
 * 🔴 **不得由执行层（节点技能）调用** —— 执行层只有一个入口 = `intake`；
 * 节点技能的 Step 1 只「接收 `intake` 的交接」，不做任何任务判定。
 *
 * 出口语义（**非 `create` / `resolve-drafts` / `draft-in-flight` 的出口 = 状态在本调用之前变了**，
 * 应让调用方**回到 Step 1 重跑**，而不是当场处理）：
 *   - `create`           零个在途任务（或显式 `--create`）→ 已建目录、写 `workflow.mode`、注册游标（幂等）
 *   - `resolve-drafts`   磁盘上有**未注册的** draft 残留（游标里没有）→ 交出 `drafts` 列表，
 *                        由调用方按决策点协议裁决（见 `policies/task-entry.md` §5）
 *   - `draft-in-flight`  游标里有**已注册的 draft 态任务** → **禁止新建**，交出 `drafts` 列表
 *   - `select`           **多个**在途任务 → 只列出候选，**不替用户选**
 *   - `handover`         唯一任务，但该由别的技能接手（`skill` ≠ `--as`）
 *   - `resume`           唯一任务且 `skill == --as`（`intake` 永不命中：它不执行任何阶段）
 *   - `block`            读不到 state / `phase` 为空 / 无可路由技能（`skill == null`）→ 没有答案，停下
 *
 * **并行新建（`--create`）**：不带该开关时「游标非空 ⇒ 永不可能建任务」，这让「已有正式任务在途时
 * 再开一个任务」无路可走。带上 `--create` 后跳过按数量的恢复分发直接走 `create`，但 **`createTask`
 * 内部会先拦 draft 态在途**（见下）—— 开关只放宽「正式任务在途」，不放宽「draft 态在途」。
 *
 * 🔴 **draft 态的唯一判据 = 游标 `task_id` 以 `draft-` 开头**（`specify` finalize 之前）。
 * 刻意**不看** `phase` / `runtime.specify.status`：finalize 之后 `phase` 仍是 `specify`
 * （要等 specify 的 `complete-phase` 才推进），`runtime.specify.status` 在 finalize 之后、
 * 推进之前是 `completed` —— 两者都会把「已 finalize 的正式任务」误判成 draft。
 * 该判据与 `draft-create` 的单 draft 锁**同源**（它也只认 `draft-` 前缀），不引入第二套口径。
 *
 * 三点刻意的约定：
 *   1. **`--mode` 只在 `create` 时被写入**；判定阶段一律用任务**自己** `state.yaml` 里的 `mode`。
 *      这是「`mode` 由上游传入、技能不自证」的落点。
 *   2. **调用即表示要进入任务** —— 零候选时会发生写入（这正是 `intake` 的 Step 3 要的）。
 *   3. **本命令不删任何东西**。「丢弃并新建」「孤儿 draft 的 A/B/C/D」两组分支都是
 *      破坏性或需用户裁决的，刻意留在 `policies/task-entry.md` §5 里用既有原语表达。
 */
import { resolveTaskStatePath } from '../../config/polaris-paths.js';
import { localIso } from '../../../utils/time.js';
import { WORKFLOW_MODE_LABELS, modeLabel } from './task-kind-layout.js';
import { DRAFT_PREFIX, type WorkflowTaskKind } from '../../domain/types.js';
import {
  loadWorkflowState,
  parseWorkflowTaskKind,
  workflowTaskKindErrorMessage,
  type WorkflowTaskEntry,
} from '../../config/workflow-yaml-config.js';
import { resolveGitRoot } from '../../../utils/git-run.js';
import { runTaskStateEntry } from './task-state-entry.js';
import { GitFlow } from '../../integrations/git/git-flow.js';
import { init } from './task-init.js';
import {
  buildDispatchRow,
  listTasks,
  resolveRepoRoot,
  runWorkflowEntry,
  sortByUpdatedAt,
  type WorkflowDispatchRow,
} from '../../hooks/workflow-entry.js';

/** 入口原语的出口动作 */
export type TaskEntryAction =
  'resume' | 'handover' | 'create' | 'select' | 'resolve-drafts' | 'draft-in-flight' | 'block';

export type TaskEntryArgs = {
  /** 任务类型（coding / requirement / testcase / prototype / debug） */
  kind?: string;
  /** 调用者名（族内相对名）—— 固定 `intake`；用于与判定出的 `skill` 比较 */
  as?: string;
  /** **仅 `create` 时写入** `state.yaml` 的 `workflow.mode` 取值 */
  mode?: string;
  /**
   * **仅 `create` 时写入** `state.yaml` 的 `requirement.requirement_type`（需求性质成分扫描结论）。
   * `kind=coding` 建任务时**必带**：缺省即静默落 `business`，会让 intake 判出的 technical
   * 丢失（2026-12-23）。取值 `business | technical`。
   */
  requirementType?: string;
  /** 多个候选时，用户选定后带此参数重跑 */
  taskId?: string;
  /**
   * 显式要求新建任务：**跳过按在途数量的恢复分发**，直接走 `create`。
   *
   * 用途：已有**正式任务**在途时并行开第二个任务。不带该开关时游标非空即永不可能建任务。
   * ⚠️ 它**不放宽 draft 态在途** —— `createTask` 内部仍会先拦 `draft-*` 任务并返回
   * `draft-in-flight`。与 `--task-id` 互斥（同一次调用不能既选任务又建任务）。
   */
  create?: boolean;
  /** `create` 落到游标条目的 `started_at`；缺省取当前时间 */
  startedAt?: string;
  repoRoot?: string;
};

/** 出口负载：`action` 必填，其余字段按动作给出 */
export type TaskEntryPayload = {
  action: TaskEntryAction;
  /** 选定 / 新建的任务 id */
  task_id?: string;
  /** 该任务 `state.yaml` 的绝对路径（排查「读不到」用） */
  state_path?: string;
  phase?: string;
  phase_label?: string;
  mode?: string;
  mode_label?: string;
  /** `action=create` 且 kind=coding：建任务时落盘的需求性质（成分扫描结论） */
  requirement_type?: string;
  /** 应执行技能（族内相对名）；`null` = 无可路由技能 */
  skill?: string | null;
  skill_label?: string;
  /** `action=select`：候选列表（形状与 `--format full` 的行一致） */
  candidates?: WorkflowDispatchRow[];
  /**
   * `action=resolve-drafts`：磁盘上存在、但游标里没有的 `draft-*` 目录名；
   * `action=draft-in-flight`：游标里**已注册**的 `draft-*` 任务 id（禁止新建的原因）
   */
  drafts?: string[];
  /** `action=block` / `resolve-drafts` / `draft-in-flight`：为什么需要裁决 */
  reason?: string;
};

export type TaskEntryResult = {
  exitCode: number;
  /** 参数 / 环境错误（stderr）；`action=block` **不走这里** —— 它是结论，不是错误 */
  message?: string;
  payload?: TaskEntryPayload;
};

/** 由行构造负载的公共字段 */
function fromRow(action: TaskEntryAction, row: WorkflowDispatchRow): TaskEntryPayload {
  return {
    action,
    task_id: row.task_id,
    state_path: row.state_path,
    phase: row.phase,
    phase_label: row.phase_label,
    mode: row.mode,
    mode_label: row.mode_label,
    skill: row.skill,
    skill_label: row.skill_label,
  };
}

/**
 * 判定单个任务该走哪个出口。
 *
 * **顺序固定**：先看「读得到吗」，再看「是不是本技能」——
 * `skill` 由 `phase + mode` 算得，`phase` 读不到时它是 `null`，顺序反了会把坏行当成
 * 「不是本技能」而转交到空技能。
 */
async function judgeTask(
  repoRoot: string,
  kind: WorkflowTaskKind,
  as: string,
  taskId: string,
  worktreePath: string,
): Promise<TaskEntryResult> {
  const row = await buildDispatchRow(repoRoot, kind, taskId, worktreePath);
  if (!row.state_readable || !row.phase) {
    return {
      exitCode: 0,
      payload: { ...fromRow('block', row), reason: 'state.yaml 读不到或 phase 为空' },
    };
  }
  if (row.skill === as) {
    return { exitCode: 0, payload: fromRow('resume', row) };
  }
  if (row.skill === null) {
    return {
      exitCode: 0,
      payload: { ...fromRow('block', row), reason: `无可路由技能（phase=${row.phase}）` },
    };
  }
  return { exitCode: 0, payload: fromRow('handover', row) };
}

/**
 * 游标里**已注册**的 draft 态任务 id（`task_id` 以 `draft-` 开头）。
 *
 * 判据刻意只有这一个：与 `draft-create` 的单 draft 锁同源（它也只认 `draft-` 前缀）。
 * **不看** `phase` / `runtime.specify.status` —— finalize 之后 `phase` 仍是 `specify`，
 * `runtime.specify.status` 在 finalize 之后、推进之前是 `completed`，两者都会误判。
 */
function registeredDraftIds(entries: WorkflowTaskEntry[]): string[] {
  return entries.map((e) => e.task_id).filter((id) => id.startsWith(DRAFT_PREFIX));
}

/** `requirement.requirement_type` 的合法取值（coding 模板字段） */
const REQUIREMENT_TYPES = ['business', 'technical'] as const;

/**
 * 新建任务：建目录 + 写 `workflow.mode` / 需求性质 + 注册游标（`append-active` 幂等）。
 *
 * `entries` = 调用时游标里该 kind 的全部条目，用于 **draft 态在途守卫**：
 * 存在已注册的 `draft-*` 任务时**拒绝新建**（返回 `draft-in-flight`）。
 * 「正式任务在途」不阻断 —— 那正是 `--create` 要支持的并行场景。
 */
async function createTask(
  repoRoot: string,
  kind: WorkflowTaskKind,
  rawMode: string | undefined,
  rawRequirementType: string | undefined,
  startedAt: string | undefined,
  entries: WorkflowTaskEntry[],
): Promise<TaskEntryResult> {
  const mode = (rawMode ?? '').trim();
  if (!mode) {
    return { exitCode: 3, message: '新建任务时须用 --mode <tweak|normal|strict> 指定工作流' };
  }
  if (!Object.prototype.hasOwnProperty.call(WORKFLOW_MODE_LABELS, mode)) {
    return {
      exitCode: 3,
      message: `未知工作流：${mode}；合法取值 ${Object.keys(WORKFLOW_MODE_LABELS).join(' | ')}`,
    };
  }

  // 需求性质 = intake 准入成分扫描的结论，随建任务一次落盘（此前是 3.2.1 的独立 set 命令，
  // 会被漏跑 —— 判出 technical 却落成缺省 business）。coding 建任务**必带**，缺省不猜。
  const requirementType = (rawRequirementType ?? '').trim();
  if (kind === 'coding' && !requirementType) {
    return {
      exitCode: 3,
      message:
        'coding 建任务须用 --requirement-type <business|technical> 带上需求性质（intake 准入成分扫描的结论）',
    };
  }
  if (requirementType && !REQUIREMENT_TYPES.includes(requirementType as 'business' | 'technical')) {
    return {
      exitCode: 3,
      message: `未知需求性质：${requirementType}；合法取值 ${REQUIREMENT_TYPES.join(' | ')}`,
    };
  }

  // 🔴 draft 态在途 → 禁止新建。该任务的需求尚未澄清完、名字还没敲定，
  // 此时并行开第二个任务会让两个 draft 抢同一个「唯一 draft 槽位」（draft-create 的单 draft 锁），
  // 且 clarify 阶段的上下文也会互相污染。**先把它 finalize 掉，再开新任务。**
  const inFlightDrafts = registeredDraftIds(entries);
  if (inFlightDrafts.length > 0) {
    return {
      exitCode: 0,
      payload: {
        action: 'draft-in-flight',
        drafts: inFlightDrafts,
        reason:
          '存在已注册但尚未 finalize 的 draft 态任务（需求仍在澄清中），不允许并行新建；' +
          '请先让该任务走完 specify 的 finalize，再新建',
      },
    };
  }

  // 新建任务前确认项目已纳入 git 版本管理：`.polaris/tasks/<id>` 产物需随仓走，
  // 未纳入 git 时直接建任务会让后续 ship / 归档找不到版本边界。
  if (!resolveGitRoot(repoRoot)) {
    return {
      exitCode: 3,
      message: '项目未纳入 git 版本管理（未检测到 .git），请先执行 git init 完成初始化后再新建任务',
    };
  }

  const created = await init(repoRoot, kind, {});
  // 磁盘上有未注册的 draft 残留（目录建了、游标漏 append）—— 不替用户裁决，交出列表
  if (created.exitCode === 1 && created.payload?.status === 'existing') {
    const drafts = Array.isArray(created.payload.existing)
      ? created.payload.existing.map((d: unknown) => String(d))
      : [];
    return {
      exitCode: 0,
      payload: {
        action: 'resolve-drafts',
        drafts,
        reason: '存在未注册的 draft 残留（游标里没有），需要先裁决',
      },
    };
  }
  if (created.exitCode !== 0 || !created.payload) {
    return { exitCode: created.exitCode || 2, message: created.message ?? 'task-init 失败' };
  }
  const taskId = String(created.payload.draft_name ?? created.payload.task_id ?? '');
  if (!taskId) {
    return { exitCode: 2, message: 'task-init 未返回 task_id' };
  }

  // git 分支模型快照：任务创建时探测一次并落盘，**任务生命周期内冻结**（裁定 2026-12-22）——
  // flow = 已启用 git-flow（功能分支起点 develop、前缀读配置）；bare = 简单分支模式（起点为主干）。
  // 在途任务不随后续启用 / 失效 git-flow 切换；中途启用只对新建任务生效。
  const gitFlow = GitFlow.for(repoRoot);
  const flowConfig = gitFlow.readConfig();
  const branchMode = flowConfig ? 'flow' : 'bare';
  // 主干名：flow 模式取生产分支配置值；bare 模式探测主干（origin/HEAD → 本地 main → master），探测不到留空
  const mainBranch = flowConfig ? flowConfig.master : (gitFlow.resolveMainBranch() ?? '');

  const wroteMode = await runTaskStateEntry({
    op: 'set',
    repoRoot,
    taskId,
    kind,
    sets: [
      `workflow.mode=${mode}`,
      // 需求性质：coding 建任务必带（上面已校验）；非 coding kind 无此字段，不写
      ...(kind === 'coding' && requirementType
        ? [`requirement.requirement_type=${requirementType}`]
        : []),
      `git.branch_mode=${branchMode}`,
      `git.main_branch=${mainBranch}`,
    ],
    skill: 'intake',
  });
  if (wroteMode.exitCode !== 0) {
    return { exitCode: wroteMode.exitCode, message: wroteMode.message ?? '写 workflow.mode 失败' };
  }

  const registered = await runWorkflowEntry({
    op: 'append-active',
    skill: 'intake',
    kind,
    repoRoot,
    taskId,
    startedAt: startedAt ?? localIso(),
  });
  if (registered.exitCode !== 0) {
    return { exitCode: registered.exitCode, message: registered.message ?? 'append-active 失败' };
  }

  return {
    exitCode: 0,
    payload: {
      action: 'create',
      task_id: taskId,
      state_path: resolveTaskStatePath(repoRoot, kind, taskId, ''),
      mode,
      mode_label: modeLabel(mode),
      ...(kind === 'coding' && requirementType ? { requirement_type: requirementType } : {}),
    },
  };
}

/** 运行 task-entry */
export async function runTaskEntry(args: TaskEntryArgs): Promise<TaskEntryResult> {
  const kind = parseWorkflowTaskKind(args.kind);
  if (!kind) {
    return { exitCode: 3, message: `--kind 无效：${workflowTaskKindErrorMessage()}` };
  }
  const as = (args.as ?? '').trim();
  if (!as) {
    return { exitCode: 3, message: 'task-entry 需要 --as <本技能名（族内相对名，如 tweak）>' };
  }
  const repoRoot = resolveRepoRoot(args.repoRoot);
  if (!repoRoot) {
    return { exitCode: 3, message: '无法解析主仓根' };
  }

  const state = await loadWorkflowState(repoRoot);
  const entries = listTasks(state, kind).filter((e) => e.task_id.length > 0);

  // `--create` 与 `--task-id` 互斥：一次调用不能既「选一个已有任务」又「建一个新任务」。
  if (args.create && args.taskId) {
    return { exitCode: 3, message: '--create 与 --task-id 互斥：要么新建任务，要么判定指定任务' };
  }

  // 显式新建：跳过按在途数量的恢复分发，直接走 create。
  // draft 态在途的守卫在 `createTask` 内部（任何到达 create 的路径都绕不过去）。
  if (args.create) {
    return createTask(repoRoot, kind, args.mode, args.requirementType, args.startedAt, entries);
  }

  // 已指定任务 → 直接判定（多个候选时用户选完后的第二跳）
  if (args.taskId) {
    const hit = entries.find((e) => e.task_id === args.taskId);
    if (!hit) {
      return {
        exitCode: 3,
        message: `游标里没有 task_id=${args.taskId} 的条目（kind=${kind}）`,
      };
    }
    return judgeTask(repoRoot, kind, as, hit.task_id, hit.worktree_path);
  }

  const sorted = await sortByUpdatedAt(entries, repoRoot, kind);
  if (sorted.length === 0) {
    return createTask(repoRoot, kind, args.mode, args.requirementType, args.startedAt, entries);
  }
  if (sorted.length === 1) {
    const only = sorted[0];
    return judgeTask(repoRoot, kind, as, only.task_id, only.worktree_path);
  }

  // 多个 → 只读列候选；命令不替用户选
  const candidates: WorkflowDispatchRow[] = [];
  for (const entry of sorted) {
    candidates.push(await buildDispatchRow(repoRoot, kind, entry.task_id, entry.worktree_path));
  }
  return { exitCode: 0, payload: { action: 'select', candidates } };
}
