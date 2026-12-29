/**
 * `.polaris/workflow.yaml` 工作流游标读写。
 * 与 polaris-config（项目静态配置）分离：本文件描述五类任务列表游标。
 */
import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import { parse as parseYaml } from 'yaml';

import { fileExists } from '../../utils/file-system.js';
import { resolveMainRepo } from '../../utils/git-run.js';
import { writeYamlFile, writeYamlFromTemplate } from '../../utils/yaml-io.js';
import { getWorkflowTemplateYamlSrc } from '../assets/manifest.js';
import { getWorkflowConfigPath } from './polaris-paths.js';
import {
  WORKFLOW_TASK_KINDS,
  type WorkflowTaskKind,
  type WorkflowTaskListKey,
} from '../domain/types.js';

/**
 * 任务游标条目（多列表共用结构）。
 *
 * **刻意不含 `phase`**：阶段（"下一步该谁接手"）的唯一存放处是任务的
 * `.polaris/tasks/<id>/state.yaml`（字段 `phase`），读取位置由本条的 `worktree_path` 决定
 * —— 空 = 主仓；非空 = worktree 内副本。条目只回答「有哪些在途任务」+「任务在哪」
 * +「在哪个分支」。
 */
export type WorkflowTaskEntry = {
  task_id: string;
  /**
   * 任务占用的工作分支：主仓模式 = 当前分支；worktree 模式 = 该 worktree 检出的分支。
   * specify 5.4 经 `update-active --set branch` 落盘；此前（分支未定）为空串。
   * 供 branch-precheck 判定「分支上是否存在进行中的任务」（无需读各任务 state.yaml）。
   */
  branch: string;
  /** 任务工作树绝对路径；空表示任务仍在主仓（state.yaml 也就读主仓） */
  worktree_path: string;
  started_at: string;
  /** debug 族通道：bugfix | hotfix；其余 kind 省略或为空串 */
  channel?: string;
};

/** `.polaris/workflow.yaml` 根结构（列表键由 WORKFLOW_TASK_KINDS 派生） */
export type WorkflowState = { [K in WorkflowTaskListKey]: WorkflowTaskEntry[] };

/** kind 清单的单一真相在 domain/types.ts 的 WORKFLOW_TASK_KINDS；此处原样再导出 */
export { WORKFLOW_TASK_KINDS };

/** CLI / 报错用的 kind 合法值串 */
export const WORKFLOW_TASK_KIND_HELP = WORKFLOW_TASK_KINDS.join('|');

/** 缺少或非法 --kind 时的统一报错文案 */
export function workflowTaskKindErrorMessage(): string {
  return `缺少或非法 --kind（须为 ${WORKFLOW_TASK_KIND_HELP}）`;
}

/** 将 kind 映射为 YAML 列表键（统一规则 `${kind}_tasks`）；非法 kind 返回 null */
export function listKeyForKind(kind: string | undefined): WorkflowTaskListKey | null {
  const parsed = parseWorkflowTaskKind(kind);
  return parsed ? `${parsed}_tasks` : null;
}

/** 解析并校验 kind；非法则返回 null */
export function parseWorkflowTaskKind(raw: string | undefined): WorkflowTaskKind | null {
  return WORKFLOW_TASK_KINDS.find((kind) => kind === raw) ?? null;
}

/** 读取指定 kind 的任务列表副本 */
export function getTaskList(state: WorkflowState, kind: WorkflowTaskKind): WorkflowTaskEntry[] {
  const key = listKeyForKind(kind)!;
  return [...(state[key] ?? [])];
}

/** 写回指定 kind 的任务列表，返回新 state */
export function setTaskList(
  state: WorkflowState,
  kind: WorkflowTaskKind,
  list: WorkflowTaskEntry[],
): WorkflowState {
  const key = listKeyForKind(kind)!;
  return { ...state, [key]: list };
}

/** 空骨架（多列表；键集与顺序由 WORKFLOW_TASK_KINDS 决定） */
export function emptyWorkflowState(): WorkflowState {
  const state = {} as WorkflowState;
  for (const kind of WORKFLOW_TASK_KINDS) {
    state[`${kind}_tasks` as WorkflowTaskListKey] = [];
  }
  return state;
}

/** 将原始 YAML 条目规范化为 WorkflowTaskEntry（忽略历史遗留的 `phase` 键） */
function normalizeTaskEntry(raw: Record<string, unknown>): WorkflowTaskEntry {
  return {
    task_id: String(raw.task_id ?? ''),
    branch: String(raw.branch ?? ''),
    worktree_path: String(raw.worktree_path ?? ''),
    started_at: String(raw.started_at ?? ''),
    channel: String(raw.channel ?? ''),
  };
}

/** 规范化某一列表字段 */
function normalizeTaskList(value: unknown): WorkflowTaskEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return (value as Record<string, unknown>[]).map(normalizeTaskEntry);
}

/**
 * 规范化解析结果为 WorkflowState。
 */
function normalizeWorkflowState(raw: unknown): WorkflowState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return emptyWorkflowState();
  }
  const obj = raw as Record<string, unknown>;
  const state = {} as WorkflowState;
  for (const kind of WORKFLOW_TASK_KINDS) {
    state[`${kind}_tasks` as WorkflowTaskListKey] = normalizeTaskList(obj[`${kind}_tasks`]);
  }
  return state;
}

/**
 * 读取 workflow.yaml；不存在则返回空骨架（不写盘）。
 */
export async function loadWorkflowState(repoRoot: string): Promise<WorkflowState> {
  const filePath = getWorkflowConfigPath(repoRoot);
  if (!(await fileExists(filePath))) {
    return emptyWorkflowState();
  }
  const text = await readFile(filePath, 'utf-8');
  try {
    return normalizeWorkflowState(parseYaml(text));
  } catch (err) {
    throw new Error(`无法解析 ${filePath}: ${(err as Error).message}`, { cause: err });
  }
}

/**
 * 若缺失则物化 workflow.yaml：有模板则写出无注释数据，否则写五空列表骨架。
 */
export async function ensureWorkflowStateFile(repoRoot: string): Promise<string> {
  const filePath = getWorkflowConfigPath(repoRoot);
  if (await fileExists(filePath)) {
    return filePath;
  }
  await mkdir(path.dirname(filePath), { recursive: true });
  const templateSrc = getWorkflowTemplateYamlSrc();
  if (await fileExists(templateSrc)) {
    await writeYamlFromTemplate(templateSrc, filePath, { keepComments: false });
    return filePath;
  }
  const skeleton = `${WORKFLOW_TASK_KINDS.map((kind) => `${kind}_tasks: []`).join('\n')}\n`;
  await writeFile(filePath, skeleton, 'utf-8');
  return filePath;
}

/**
 * 写回 workflow.yaml（稳定字段顺序 = WORKFLOW_TASK_KINDS 数组序）。
 */
export async function saveWorkflowState(repoRoot: string, state: WorkflowState): Promise<void> {
  const filePath = getWorkflowConfigPath(repoRoot);

  const ordered: Record<string, unknown> = {};
  for (const kind of WORKFLOW_TASK_KINDS) {
    const key = `${kind}_tasks` as WorkflowTaskListKey;
    ordered[key] = state[key].length === 0 ? [] : state[key];
  }

  await writeYamlFile(filePath, ordered);
}

/** 从任意 cwd 加载工作流状态（含主仓解析） */
export async function loadWorkflowFromCwd(cwd: string): Promise<{
  mainRepo: string | null;
  state: WorkflowState | null;
}> {
  const mainRepo = resolveMainRepo(cwd);
  if (!mainRepo) {
    return { mainRepo: null, state: null };
  }

  const filePath = getWorkflowConfigPath(mainRepo);
  if (!(await fileExists(filePath))) {
    return { mainRepo, state: null };
  }

  const state = await loadWorkflowState(mainRepo);
  return { mainRepo, state };
}
