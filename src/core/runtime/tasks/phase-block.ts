/**
 * task-state.yaml 阶段状态块的纯函数族：块风格判定、点路径前缀、enter/complete-phase
 * 的状态投影、身份字段读写。只做「对象 → 对象」变换，不做 IO（RMW 编排在 task-state-entry）。
 */
import type { WorkflowTaskKind } from '../../domain/types.js';
import { setByPath } from '../../../utils/dotted-path.js';
import { localIso } from '../../../utils/time.js';
import { TaskStateEntryParamError } from './parse-set-value.js';

/** 阶段块风格：runtime 走 `runtime.<phase>`，top-level 直接 `<phase>`；auto 由 kind/state 推断 */
export type BlockStyle = 'runtime' | 'top-level' | 'auto';

/**
 * 判定阶段块风格：显式 > kind > 是否存在 runtime。
 */
export function resolveBlockStyle(
  state: Record<string, unknown>,
  kind: WorkflowTaskKind | null,
  forced?: BlockStyle,
): 'runtime' | 'top-level' {
  if (forced === 'runtime' || forced === 'top-level') return forced;
  if (kind === 'coding' || kind === 'debug') return 'runtime';
  if (kind === 'requirement' || kind === 'prototype' || kind === 'testcase') {
    return 'top-level';
  }
  const runtime = state.runtime;
  if (runtime && typeof runtime === 'object' && !Array.isArray(runtime)) {
    return 'runtime';
  }
  return 'top-level';
}

/** 阶段状态块的点路径前缀 */
export function phaseBlockPrefix(style: 'runtime' | 'top-level', phase: string): string {
  return style === 'runtime' ? `runtime.${phase}` : phase;
}

/** 应用 enter-phase（纯函数） */
export function applyEnterPhase(
  state: Record<string, unknown>,
  phase: string,
  style: 'runtime' | 'top-level',
): Record<string, unknown> {
  const next = structuredClone(state);
  setByPath(next, 'workflow.phase', phase);
  const prefix = phaseBlockPrefix(style, phase);
  setByPath(next, `${prefix}.status`, 'in_progress');
  setByPath(next, `${prefix}.started_at`, localIso());
  return next;
}

/** 应用 complete-phase（纯函数） */
export function applyCompletePhase(
  state: Record<string, unknown>,
  phase: string,
  style: 'runtime' | 'top-level',
  nextPhase?: string,
): Record<string, unknown> {
  const next = structuredClone(state);
  const prefix = phaseBlockPrefix(style, phase);
  setByPath(next, `${prefix}.status`, 'completed');
  setByPath(next, `${prefix}.finished_at`, localIso());
  if (nextPhase) {
    setByPath(next, 'workflow.phase', nextPhase);
  }
  return next;
}

/** 应用 set-identity（只写传入字段） */
export function applyIdentity(
  state: Record<string, unknown>,
  fields: {
    reqName?: string;
    reqNameCn?: string;
    reqPrefix?: string;
    name?: string;
    pagePrefix?: string;
    workDir?: string;
    deliveredName?: string;
  },
): Record<string, unknown> {
  const next = structuredClone(state);
  const map: Array<[keyof typeof fields, string]> = [
    ['reqName', 'req_name'],
    ['reqNameCn', 'req_name_cn'],
    ['reqPrefix', 'req_prefix'],
    ['name', 'name'],
    ['pagePrefix', 'page_prefix'],
    ['workDir', 'work_dir'],
    ['deliveredName', 'delivered_name'],
  ];
  let any = false;
  for (const [argKey, yamlKey] of map) {
    const v = fields[argKey];
    if (v !== undefined) {
      next[yamlKey] = v;
      any = true;
    }
  }
  if (!any) {
    throw new TaskStateEntryParamError(
      'set-identity 至少需要一个身份字段（--req-name / --req-name-cn / --req-prefix / --name / --page-prefix / --work-dir / --delivered-name）',
    );
  }
  return next;
}

const IDENTITY_KEYS = [
  'task_id',
  'task_kind',
  'phase',
  'req_name',
  'req_name_cn',
  'req_prefix',
  'name',
  'page_prefix',
  'work_dir',
  'delivered_name',
] as const;

/** 导出身份字段（缺键为 null；phase 游标在 workflow 节点下） */
export function extractIdentity(state: Record<string, unknown>): Record<string, unknown> {
  const workflow = state.workflow as Record<string, unknown> | undefined;
  const out: Record<string, unknown> = {};
  for (const key of IDENTITY_KEYS) {
    if (key === 'phase') {
      out.phase = workflow && typeof workflow === 'object' ? (workflow.phase ?? null) : null;
      continue;
    }
    out[key] = key in state ? state[key] : null;
  }
  return out;
}
