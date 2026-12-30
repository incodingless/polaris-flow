/**
 * task-state 的类型定义（强类型视图），RMW 实现在 task-state.ts。
 * 对齐 assets/shared/templates/state.example.yaml；本文件只放类型导出，不含运行时逻辑。
 */
import type { TaskPhase } from '../../config/project-config.js';

/** triage 子块 */
export type TaskTriageState = {
  tier?: string;
  t1_result?: string;
  t2_result?: string;
  timestamp?: string;
};

/** worktree 子块 */
export type TaskWorktreeState = {
  created_by_polaris_flow?: boolean;
  path?: string;
  origin_repo?: string;
  created_at?: string;
  status?: string;
};

/** 拆分待建子任务（父任务的 `pending_children`；建子任务的脚本消费后清空） */
export type PendingChild = {
  /** 子任务正式 id（拆分项 slug） */
  task_id: string;
  /**
   * 需求性质：business | technical（**必填**）。
   * 拆分项的性质决定子任务走哪套澄清 / 验收语义，缺失即阻断（`split-children` 校验），
   * 不得靠模板缺省 `none` 兜底 —— 技术项被静默做成业务任务，验收就等于没验。
   */
  requirement_type: string;
  /** 建议档位：tweak | normal | strict */
  mode?: string;
  /** 依赖的前置子任务 id（只允许同一批拆分项；`split-children` 校验存在性、自引用与成环） */
  depends_on?: string[];
  /** 目标（供子任务 specify 澄清） */
  goal?: string;
  /** 非目标 */
  non_goal?: string;
  /** 验收场景 */
  acceptance?: string;
};

/** runtime.specify（intention 路径合并到此；旧 clarify.path 兼容归一） */
export type TaskRuntimeSpecifyState = {
  intention_path?: string;
  status?: string;
  started_at?: string;
  finished_at?: string;
};

/** runtime.plan */
export type TaskRuntimePlanState = {
  status?: string;
  worktree_decision?: string;
  opsx_propose_status?: string;
  /** 批内生成执行方式：subagent-派发子代理生成 | inline-主代理生成；退化时同步改写，state 记的方式必须等于实际执行方式 */
  generate_mode?: string;
  /** 批次游标：proposal | specs | design | tasks | done；中断续跑与上下文压缩恢复按它定位 */
  next_batch?: string;
  review_round?: number;
  review_log_file?: string;
  review_mode?: string;
  review_report?: string;
  outside_voice?: string;
  outside_voice_report?: string;
  started_at?: string;
  finished_at?: string;
  /** 子块：审查执行态（per_batch 时落盘） */
  review?: {
    skipped?: boolean;
    round?: number;
    started_at?: string;
    finished_at?: string;
  };
};

/** runtime.design */
export type TaskRuntimeDesignState = {
  status?: string;
  path?: string;
  review_report?: string;
  outside_voice?: string;
  outside_voice_report?: string;
  started_at?: string;
  finished_at?: string;
};

/** runtime.tasks */
export type TaskRuntimeTasksState = {
  status?: string;
  tdd_policy?: string;
  /** tasks 阶段内 subagent 评审产出（从旧 runtime.review.plan_review_status 迁入） */
  plan_review_status?: string;
  tasks_path?: string;
  review_report?: string;
  /** tasks-review-agent 已派发次数（重派「最多 3 轮」的唯一计数；每次派发前 +1，首次 = 1） */
  review_rounds?: number;
  outside_voice?: string;
  outside_voice_report?: string;
  started_at?: string;
  finished_at?: string;
};

/** runtime.build */
export type TaskRuntimeBuildState = {
  status?: string;
  build_mode?: string;
  batch_dispatch?: boolean;
  current_batch?: string | number;
  pause_reason?: string;
  review_mode?: string;
  final_review?: string;
  /** 宪法例外：constitution.md 缺失/无效且用户批准继续时记录（<原因>_user_approved_skip） */
  constitution_exception?: string;
  /** 用户批准的风险接受（Step 5 审查 decision-point B；<被跳过项>_user_approved） */
  override?: string;
  current_task?: string;
  total_tasks?: number;
  completed_tasks?: number;
  started_at?: string;
  finished_at?: string;
};

/** runtime.verify */
export type TaskRuntimeVerifyState = {
  status?: string;
  verify_mode?: string;
  /** 子规则逐条合规（从旧 runtime.review.constitution_compliance 迁入） */
  constitution_compliance?: string;
  /** 聚合判定 */
  constitution_valid?: boolean | string;
  /** 风险升档原因（Step 9 复核上调时记命中的信号编号 / glob 片段；未上调留空） */
  risk_escalation_reason?: string;
  /** 代码评审回报状态：done | degraded_inline | skipped:off | skipped:no_independent_reviewer */
  codereview_status?: string;
  /** 代码评审报告路径 */
  codereview_report?: string;
  /** 本次实际执行的构建 / 测试命令 */
  build_command?: string;
  test_command?: string;
  /** 命令来源：config（读自配置，H16 执行期只读）| confirmed | corrected（本任务确认 / 修正，未固化到 config） */
  test_source?: string;
  /** 测试结果：passed | failed | no_verification */
  test_result?: string;
  /** 实际执行的测试槽位（逗号分隔，如 unit,contract,integration） */
  test_slots?: string;
  /** 业务语义确认：confirmed | skipped_by_user */
  semantics_review?: string;
  /** 语义确认跳过原因（semantics_review=skipped_by_user 时填写） */
  semantics_skip_reason?: string;
  overall_score?: number;
  score_level?: string;
  blocked?: boolean;
  verification_report?: string;
  scorer_results?: Record<string, unknown>;
  started_at?: string;
  finished_at?: string;
};

/** runtime.ship（ship 阶段运行态：harness 合回 + openspec 归档两个维度，含产物补齐 backfill） */
export type TaskRuntimeShipState = {
  /** ship 阶段状态：in_progress-合回完成待归档 | completed-归档成功完结 | failed-归档失败 | skipped-归档跳过 */
  status?: string;
  /** harness 合回结果：synced | partial_failure | skipped_no_source | deferred_archive_conflict | none（工作目录模式缺省） */
  harness_sync_result?: string;
  /** harness 合回的运行态快照目录（`.polaris/archive/<task_id>`）；仅 harness_sync_result ∈ {synced, partial_failure} 时非空 */
  harness_archive_dir?: string;
  /** 产物补齐（P01 快速通道：intention → 四件套） */
  backfill?: string;
  /** openspec 归档结果：archived | deferred | skipped | failed（与 status 成对同值，明细挂 path/error） */
  openspec_archive_result?: string;
  /** openspec 归档落点（archive/ 后目录路径）；archived 时写入 */
  openspec_archive_path?: string;
  /** openspec 归档失败原因；failed 时写入 */
  openspec_archive_error?: string;
  started_at?: string;
  finished_at?: string;
};

/** runtime.deepread */
export type TaskRuntimeDeepreadState = {
  last_triggered?: string;
  pending_file?: string;
  action?: string;
};

/** runtime 容器：阶段状态统一收纳 */
export type TaskRuntimeState = {
  specify?: TaskRuntimeSpecifyState;
  plan?: TaskRuntimePlanState;
  design?: TaskRuntimeDesignState;
  tasks?: TaskRuntimeTasksState;
  build?: TaskRuntimeBuildState;
  verify?: TaskRuntimeVerifyState;
  ship?: TaskRuntimeShipState;
  deepread?: TaskRuntimeDeepreadState;
};

/** workflow.mode 取值：tweak-简单 | normal-常规 | strict-严格（端到端全走、门禁不跳步） */
export type WorkflowMode = 'tweak' | 'normal' | 'strict';

/** workflow.mode_change：档位变更留痕（升档/降档统一记最后一跳；未变更整块留空） */
export type WorkflowModeChange = {
  /** 变更前模式 */
  before?: string;
  /** 变更后模式 */
  after?: string;
  /** 变更原因（命中信号编号，如 "U1,U5" 或 "D2,D4"） */
  reason?: string;
};

/** requirement 子块：需求性质与分级两轴（requirement: 节点） */
export type TaskRequirementState = {
  /**
   * 需求性质：`business`（交付用户可见行为 / 能力）| `technical`（业务语义不变，改的是质量承诺
   * / 可复用技术实体 / 工程结构）。模板缺省 `none`（未落盘）；coding 建任务时由
   * task-entry `--requirement-type` 必带写入。
   *
   * `technical` 内部另有形态三分（NFR / 建设 / 结构），**不落本字段** —— 形态由 `specify` 从澄清
   * 摘要判定、`verify` 从产物复核，落 state 会造成两处真相。
   */
  requirement_type?: string;
  /** 复杂度轴：specify Step 5.4 初判（trivial | standard | critical）；做多深；模板缺省 none（未落盘） */
  complexity_level?: string;
  /** 风险轴：specify 初判、verify Step 8 用 diff 复核（只升不降）；做不做；模板缺省 none（未落盘） */
  risk_level?: string;
  /** 最终层级 = max(复杂度轴, 风险轴)（升档门优先）；deepread 徽章消费；模板缺省 none（未落盘） */
  current_tier?: string;
};

/** task_splitting 子块：任务拆分信息（父任务拆子任务的字段全部收编于此） */
export type TaskSplittingState = {
  /** 角色：child-子任务 | parent-父任务 | none-未指定；默认 none */
  task_type?: string;
  /**
   * 父任务 id（子任务反向指向父）。**空串 = 无父（独立任务）**（模板缺省）；
   * 拆分子任务的值为父任务 id。
   */
  parent_task_id?: string;
  /**
   * 拆分完成标记（父任务用）：`completed` = 已拆分为 N 个子任务、不再流转 plan，
   * 随后归档后清理。非拆分任务缺省无此字段。
   */
  split_status?: string;
  /** 待建子任务清单（父任务用）：`specify` 拆分裁决写入，建子任务的脚本消费后转为追踪清单 */
  pending_children?: PendingChild[];
  /**
   * 子任务的前置依赖（子任务用）：`split-children` 从父任务 `pending_children[].depends_on` 抄写。
   * **只允许引用同一批拆分的其他子任务 id**（跨任务依赖无完成判据，不在此字段表达）。
   *
   * 「依赖是否完成」的唯一判据 = 该依赖项**已不在父任务 `pending_children`**
   * （`finish-child` 是唯一收缩点：子任务 ship 时才移除自己）。
   */
  depends_on?: string[];
};

/** workflow 容器：通道与档位变更留痕（扁平，mode 是唯一通道开关；phase 也收编于此） */
export type TaskWorkflowState = {
  /** mode 取值见 WorkflowMode；模板缺省 `none`（未落盘），建任务时由 task-entry `--mode` 写入 */
  mode?: WorkflowMode | 'none';
  /** 阶段游标：idle | specify | plan | design | tasks | build | verify | ship（原顶层 phase 迁入） */
  phase?: TaskPhase;
  /** in_progress | completed | downgraded | upgraded */
  status?: string;
  tdd_mode?: string;
  build_mode?: string;
  signals?: string[];
  /** 档位变更留痕：before/after/reason 成组写入 */
  mode_change?: WorkflowModeChange;
  /** 是否选择深化设计（plan Step 6.1 决策点：A→true / B→false；默认 false） */
  enable_deep_design?: boolean;
  /** 自动过渡（跨阶段衔接判定；与项目 config.yaml 的 auto_transition 联合判定） */
  auto_transition?: boolean;
  /**
   * 制品审查模式：after_all / per_batch。plan Step 4.3 用户选定后写入；
   * 未写入前保持空串（缺省值会把「漏跑 4.3」伪装成已选 per_batch，complete-phase 据此阻断）
   */
  artifact_review_mode?: string;
  /** 制品审查最大轮次 */
  artifact_max_round?: number;
  /**
   * 验证模式全局快照（与 runtime.verify.verify_mode 成对写入）；**唯一读取来源是
   * runtime.verify.verify_mode**，本字段仅供存档对照，不是死值回退源。
   */
  verify_mode?: string;
  /** 开始时间（init 写入） */
  started_at?: string;
  finished_at?: string;
};

/**
 * git 分支模型快照（任务创建时由 task-entry 探测落盘，**任务生命周期内冻结**）：
 * 任务中途启用 / 失效 git-flow 均不改变在途任务的分支模型（裁定 2026-12-22）。
 */
export type TaskGitState = {
  /** 隔离模式：worktree（工作树）| branch（分支）；worktree 模式由 worktree-create 落盘，工作目录模式由 specify 5.3/5.5 落盘 */
  isolation?: 'worktree' | 'branch';
  /** 分支模型：`flow` = 已启用 git-flow（功能分支起点 develop）；`bare` = 简单分支模式（起点为主干）；'' = 未探测 */
  branch_mode?: 'flow' | 'bare' | '';
  /** 主干分支名（flow = `gitflow.branch.master` 配置值；bare = 探测到的 main / master）；未探测到为空串 */
  main_branch?: string;
  /** 工作分支（本任务的功能分支名，4.2 / worktree-create 落盘）；未确定为空串 */
  branch?: string;
  /** 工作树信息（worktree-create 落盘） */
  worktree?: TaskWorktreeState;
};

/** 任务 state.yaml 根结构 */
export interface TaskState {
  language?: string;
  /** 创建时间（模板 create-time） */
  create_time?: string;
  main_repo_root?: string;
  worktree_dir?: string;
  /**
   * 工作目录（供技能使用）：worktree 模式 = `<worktree-dir>/<task_id>`（worktree-create 写入）；
   * 工作目录模式 = `<main-repo-root>`（specify 5.5 写入）。
   */
  work_dir?: string;

  change_id?: string;
  /** 任务ID（与 change_id 对齐；draft 阶段为 draft 目录名） */
  task_id?: string;
  /** 任务类型：模板缺省 none（未落盘），task-init 按 kind 落盘（coding 等） */
  task_kind?: string;
  /** 任务模式：single-单任务 | multiple-多任务 | none-未指定；默认 none */
  task_mode?: string;

  /** 需求性质与分级（requirement: 节点） */
  requirement?: TaskRequirementState;
  /** 拆分信息（task_splitting: 节点） */
  task_splitting?: TaskSplittingState;

  /** 通道与升档/降档决策 + 阶段游标（扁平对象） */
  workflow?: TaskWorkflowState;

  triage?: TaskTriageState;

  /** git 快照：分支模型 + 隔离模式 + worktree 信息（任务创建时探测写入，任务内冻结；存量任务可能缺省——消费方回落实时探测） */
  git?: TaskGitState;

  /** 阶段状态统一容器 */
  runtime?: TaskRuntimeState;
}

/** createDefaultTaskState 可选覆盖 */
export type CreateDefaultTaskStateOptions = {
  task_id?: string;
  /** 与父目录名对齐；缺省空串 */
  change_id?: string;
  language?: string;
  phase?: TaskPhase;
  kind?: string;
  workflow?: WorkflowMode;
};
