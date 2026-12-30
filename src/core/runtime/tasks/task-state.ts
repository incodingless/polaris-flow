/**
 * 单 coding 任务运行态（`.polaris/tasks/<id>/state.yaml`）读写。
 * 对齐 assets/shared/templates/state.example.yaml。
 *
 * 顶层：
 *   language / create_time / main_repo_root / worktree_dir / work_dir
 *   change_id / task_id / task_kind / task_mode
 *   requirement: { requirement_type, complexity_level, risk_level, current_tier }
 *   task_splitting: { task_type, parent_task_id, split_status, pending_children, depends_on }
 *   workflow: { mode, phase, status, tdd_mode, build_mode, signals, mode_change,
 *     enable_deep_design, auto_transition, artifact_review_mode, artifact_max_round,
 *     verify_mode, started_at, finished_at }（扁平；mode 是唯一通道开关）
 *   triage / git（分支模型快照 + 隔离模式 + worktree 信息）
 *
 * 阶段状态统一收纳在 `runtime` 容器下：
 *   runtime.specify / plan / design / tasks / build / verify / ship / deepread
 *
 * 模板顶层键已统一 snake_case，读取不做键名归一、不做旧结构迁移——
 * 存量旧结构 / 旧键名按未知键忽略，由技能层按现行路径重写。
 *
 * 类型定义（TaskState 及 runtime 子块等强类型视图）在 ./task-state-types.ts，
 * 本文件为 RMW 实现主体，并经下方 `export type` 原样转发：
 * 消费者继续从本模块 import 类型即可，新增类型只改 task-state-types.ts。
 */
import type { Document } from 'yaml';

import { fileExists, ensureDir } from '../../../utils/file-system.js';
import { deepMerge } from '../../../utils/object-merge.js';
import { DEFAULT_LANGUAGE } from '../../domain/languages.js';
import {
  flattenLeafPaths,
  patchYamlFile,
  writeYamlFile,
  readYamlObjectOrEmpty,
} from '../../../utils/yaml-io.js';
import { getTaskDir, getTaskStatePath } from '../../config/polaris-paths.js';
import type { CreateDefaultTaskStateOptions, TaskState, WorkflowMode } from './task-state-types.js';

export type {
  CreateDefaultTaskStateOptions,
  PendingChild,
  TaskGitState,
  TaskRequirementState,
  TaskRuntimeBuildState,
  TaskRuntimeDeepreadState,
  TaskRuntimeDesignState,
  TaskRuntimePlanState,
  TaskRuntimeSpecifyState,
  TaskRuntimeShipState,
  TaskRuntimeState,
  TaskRuntimeTasksState,
  TaskRuntimeVerifyState,
  TaskSplittingState,
  TaskState,
  TaskTriageState,
  TaskWorkflowState,
  TaskWorktreeState,
  WorkflowMode,
  WorkflowModeChange,
} from './task-state-types.js';

/** 生成对齐 state.example 的默认任务状态（缺省值与模板逐键对齐：none = 未落盘） */
export function createDefaultTaskState(options: CreateDefaultTaskStateOptions = {}): TaskState {
  const workflowMode = (options.workflow as WorkflowMode | undefined) ?? 'none';
  const task_id = options.task_id ?? '';
  return {
    language: options.language ?? DEFAULT_LANGUAGE,
    create_time: '',
    main_repo_root: '',
    worktree_dir: '',
    work_dir: '',
    change_id: options.change_id ?? '',
    task_id: task_id,
    task_kind: options.kind ?? 'none',
    task_mode: 'none',
    requirement: {
      requirement_type: 'none',
      complexity_level: 'none',
      risk_level: 'none',
      current_tier: 'none',
    },
    task_splitting: {
      task_type: 'none',
      parent_task_id: '',
      split_status: '',
      pending_children: [],
      depends_on: [],
    },
    workflow: {
      mode: workflowMode,
      phase: options.phase ?? 'idle',
      status: 'none',
      tdd_mode: 'auto_by_task_type',
      build_mode: 'none',
      signals: [],
      mode_change: {
        before: '',
        after: '',
        reason: '',
      },
      enable_deep_design: false,
      auto_transition: false,
      // 制品审查模式：plan Step 4.3 用户选定后写入（per_batch / after_all）；
      // 未写入前保持空串 —— 预填缺省值会把「漏跑 4.3」伪装成已选模式
      artifact_review_mode: '',
      artifact_max_round: 5,
      verify_mode: 'none',
      started_at: '',
      finished_at: '',
    },
    triage: {
      tier: '',
      t1_result: '',
      t2_result: '',
      timestamp: '',
    },
    git: {
      isolation: 'worktree',
      branch_mode: '',
      main_branch: '',
      branch: '',
      worktree: {
        created_by_polaris_flow: false,
        path: '',
        origin_repo: '',
        created_at: '',
        status: '',
      },
    },
    runtime: {
      specify: {
        intention_path: '',
        status: '',
        started_at: '',
        finished_at: '',
      },
      plan: {
        status: '',
        worktree_decision: '',
        opsx_propose_status: '',
        review_round: 0,
        review_log_file: '',
        review_mode: '',
        review_report: '',
        outside_voice: '',
        outside_voice_report: '',
        started_at: '',
        finished_at: '',
        review: {
          skipped: true,
          round: 0,
          started_at: '',
          finished_at: '',
        },
      },
      design: {
        status: 'none',
        path: '',
        review_report: '',
        outside_voice: 'none',
        outside_voice_report: '',
        started_at: '',
        finished_at: '',
      },
      tasks: {
        status: 'none',
        tdd_policy: 'none',
        plan_review_status: 'none',
        tasks_path: '',
        review_report: '',
        outside_voice: '',
        outside_voice_report: '',
        started_at: '',
        finished_at: '',
      },
      build: {
        status: 'none',
        build_mode: 'none',
        batch_dispatch: false,
        current_batch: '',
        pause_reason: '',
        review_mode: 'none',
        final_review: 'none',
        current_task: '',
        total_tasks: 0,
        completed_tasks: 0,
        started_at: '',
        finished_at: '',
      },
      verify: {
        status: 'none',
        verify_mode: 'none',
        risk_escalation_reason: '',
        constitution_compliance: '',
        constitution_valid: 'none',
        build_command: '',
        test_command: '',
        test_source: '',
        codereview_status: '',
        codereview_report: '',
        test_result: 'none',
        test_slots: '',
        semantics_review: 'none',
        semantics_skip_reason: '',
        overall_score: 0,
        score_level: 'none',
        blocked: false,
        verification_report: '',
        scorer_results: {},
        started_at: '',
        finished_at: '',
      },
      ship: {
        status: 'none',
        harness_sync_result: 'none',
        harness_archive_dir: '',
        backfill: '',
        openspec_archive_result: 'none',
        openspec_archive_path: '',
        openspec_archive_error: '',
        started_at: '',
        finished_at: '',
      },
      deepread: {
        last_triggered: '',
        pending_file: '',
        action: 'halt_and_wait',
      },
    },
  };
}

/** 从文件路径加载；不存在或解析失败返回 null */
export async function loadTaskStateFromFile(statePath: string): Promise<TaskState | null> {
  return readYamlObjectOrEmpty<TaskState | null>(statePath, null);
}

/** 按项目根 + taskId 加载 state.yaml */
export async function loadTaskState(
  projectPath: string,
  taskId: string,
): Promise<TaskState | null> {
  return loadTaskStateFromFile(getTaskStatePath(projectPath, taskId));
}

/** 将 state 写到指定文件路径 */
export async function saveTaskStateToFile(statePath: string, state: TaskState): Promise<void> {
  await writeYamlFile(statePath, state);
}

/** 按项目根 + taskId 写回 state.yaml */
export async function saveTaskState(
  projectPath: string,
  taskId: string,
  state: TaskState,
): Promise<void> {
  await ensureDir(getTaskDir(projectPath, taskId));
  await saveTaskStateToFile(getTaskStatePath(projectPath, taskId), state);
}

/**
 * 把嵌套 partial 摊平成「叶子路径 → 值」列表的工具已上收 utils/yaml-io（flattenLeafPaths）。
 */

/**
 * 在保留注释的前提下，把 partial 合并进 state.yaml。
 * 文件已存在时走 patchYamlFile（keepSourceTokens 就地 setIn），注释与未涉及的字段原样保留；
 * 文件不存在时沿用 createDefault + deepMerge（兜底，无模板注释可保留）。
 */
async function patchStatePreservingComments(
  statePath: string,
  partial: Partial<TaskState>,
  defaults?: CreateDefaultTaskStateOptions,
): Promise<TaskState> {
  if (!(await fileExists(statePath))) {
    const merged = deepMerge(
      createDefaultTaskState(defaults) as Record<string, unknown>,
      partial as Record<string, unknown>,
    ) as TaskState;
    await saveTaskStateToFile(statePath, merged);
    return merged;
  }

  const patched = await patchYamlFile(statePath, (doc: Document) => {
    for (const { path: p, value } of flattenLeafPaths(partial)) {
      if (p.length > 0) doc.setIn(p, value);
    }
  });
  if (!patched) {
    // 损坏文件交给 loadTaskState 的检测逻辑，这里退回「对象合并」路径，不掩盖错误
    const existing = createDefaultTaskState(defaults);
    const merged = deepMerge(
      existing as Record<string, unknown>,
      partial as Record<string, unknown>,
    ) as TaskState;
    await saveTaskStateToFile(statePath, merged);
    return merged;
  }

  // 返回归一化后的对象（与旧行为一致：调用方拿到的仍是深层合并结果）
  return (await loadTaskStateFromFile(statePath)) as TaskState;
}

/** 对指定文件做读-合并-写；文件存在时保留注释，不存在时以 createDefault + partial 新建 */
export async function patchTaskStateFile(
  statePath: string,
  partial: Partial<TaskState>,
  defaults?: CreateDefaultTaskStateOptions,
): Promise<TaskState> {
  return patchStatePreservingComments(statePath, partial, defaults);
}

/** 按项目根 + taskId patch */
export async function patchTaskState(
  projectPath: string,
  taskId: string,
  partial: Partial<TaskState>,
  defaults?: CreateDefaultTaskStateOptions,
): Promise<TaskState> {
  return patchTaskStateFile(getTaskStatePath(projectPath, taskId), partial, {
    task_id: taskId,
    ...defaults,
  });
}
