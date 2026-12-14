/**
 * `.polaris/workflow.yaml` 工作流游标读写。
 * 与 polaris-config（项目静态配置）分离：本文件描述四类任务列表游标。
 */
import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import { execFileSync } from 'child_process';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

import { fileExists } from '../../utils/file-system.js';
import { writeYamlFromTemplate } from '../../utils/yaml-io.js';
import { getWorkflowTemplateYamlSrc } from '../assets/manifest.js';
import { getWorkflowConfigPath } from '../assets/polaris-paths.js';

/**
 * 任务游标条目（多列表共用结构）。
 *
 * **刻意不含 `phase`**：阶段（"下一步该谁接手"）的唯一存放处是任务的
 * `.polaris/tasks/<id>/state.yaml`（字段 `phase`），读取位置由本条的 `worktree_path` 决定
 * —— 空 = 主仓；非空 = worktree 内副本。条目只回答「有哪些在途任务」+「任务在哪」。
 */
export type WorkflowTaskEntry = {
  task_id: string;
  /** 任务工作树绝对路径；空表示任务仍在主仓（state.yaml 也就读主仓） */
  worktree_path: string;
  started_at: string;
  /** debug 族通道：bugfix | hotfix；其余 kind 省略或为空串 */
  channel?: string;
};

/** 任务类型 → YAML 列表键 */
export type WorkflowTaskKind = 'coding' | 'requirement' | 'testcase' | 'prototype' | 'debug';

/** kind 对应的 YAML 顶层键名 */
export type WorkflowTaskListKey =
  'coding_tasks' | 'requirement_tasks' | 'testcase_tasks' | 'prototype_tasks' | 'debug_tasks';

/** `.polaris/workflow.yaml` 根结构 */
export type WorkflowState = {
  coding_tasks: WorkflowTaskEntry[];
  requirement_tasks: WorkflowTaskEntry[];
  testcase_tasks: WorkflowTaskEntry[];
  prototype_tasks: WorkflowTaskEntry[];
  debug_tasks: WorkflowTaskEntry[];
};

export const WORKFLOW_TASK_KINDS: readonly WorkflowTaskKind[] = [
  'coding',
  'requirement',
  'testcase',
  'prototype',
  'debug',
] as const;

/** CLI / 报错用的 kind 合法值串 */
export const WORKFLOW_TASK_KIND_HELP = WORKFLOW_TASK_KINDS.join('|');

/** 缺少或非法 --kind 时的统一报错文案 */
export function workflowTaskKindErrorMessage(): string {
  return `缺少或非法 --kind（须为 ${WORKFLOW_TASK_KIND_HELP}）`;
}

/** 将 kind 映射为 YAML 列表键；非法 kind 返回 null */
export function listKeyForKind(kind: string | undefined): WorkflowTaskListKey | null {
  switch (kind) {
    case 'coding':
      return 'coding_tasks';
    case 'requirement':
      return 'requirement_tasks';
    case 'testcase':
      return 'testcase_tasks';
    case 'prototype':
      return 'prototype_tasks';
    case 'debug':
      return 'debug_tasks';
    default:
      return null;
  }
}

/** 解析并校验 kind；非法则返回 null */
export function parseWorkflowTaskKind(raw: string | undefined): WorkflowTaskKind | null {
  if (
    raw === 'coding' ||
    raw === 'requirement' ||
    raw === 'testcase' ||
    raw === 'prototype' ||
    raw === 'debug'
  ) {
    return raw;
  }
  return null;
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

/** 返回 workflow.yaml 路径 */
export function getWorkflowStatePath(repoRoot: string): string {
  return getWorkflowConfigPath(repoRoot);
}

/** @deprecated 使用 getWorkflowStatePath */
export function getWorkflowCursorPath(repoRoot: string): string {
  return getWorkflowStatePath(repoRoot);
}

/** 空骨架（多列表） */
export function emptyWorkflowState(): WorkflowState {
  return {
    coding_tasks: [],
    requirement_tasks: [],
    testcase_tasks: [],
    prototype_tasks: [],
    debug_tasks: [],
  };
}

/** @deprecated 使用 emptyWorkflowState */
export function emptyWorkflowCursor(): WorkflowState {
  return emptyWorkflowState();
}

/** 将原始 YAML 条目规范化为 WorkflowTaskEntry（忽略历史遗留的 `phase` 键） */
function normalizeTaskEntry(raw: Record<string, unknown>): WorkflowTaskEntry {
  return {
    task_id: String(raw.task_id ?? ''),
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
  return {
    coding_tasks: normalizeTaskList(obj.coding_tasks),
    requirement_tasks: normalizeTaskList(obj.requirement_tasks),
    testcase_tasks: normalizeTaskList(obj.testcase_tasks),
    prototype_tasks: normalizeTaskList(obj.prototype_tasks),
    debug_tasks: normalizeTaskList(obj.debug_tasks),
  };
}

/**
 * 读取 workflow.yaml；不存在则返回空骨架（不写盘）。
 */
export async function loadWorkflowState(repoRoot: string): Promise<WorkflowState> {
  const filePath = getWorkflowStatePath(repoRoot);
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

/** @deprecated 使用 loadWorkflowState */
export async function loadWorkflowCursor(repoRoot: string): Promise<WorkflowState> {
  return loadWorkflowState(repoRoot);
}

/**
 * 若缺失则物化 workflow.yaml：有模板则写出无注释数据，否则写五空列表骨架。
 */
export async function ensureWorkflowStateFile(repoRoot: string): Promise<string> {
  const filePath = getWorkflowStatePath(repoRoot);
  if (await fileExists(filePath)) {
    return filePath;
  }
  await mkdir(path.dirname(filePath), { recursive: true });
  const templateSrc = getWorkflowTemplateYamlSrc();
  if (await fileExists(templateSrc)) {
    await writeYamlFromTemplate(templateSrc, filePath, { keepComments: false });
    return filePath;
  }
  const skeleton =
    'coding_tasks: []\nrequirement_tasks: []\ntestcase_tasks: []\nprototype_tasks: []\ndebug_tasks: []\n';
  await writeFile(filePath, skeleton, 'utf-8');
  return filePath;
}

/** @deprecated 使用 ensureWorkflowStateFile */
export async function ensureWorkflowCursorFile(repoRoot: string): Promise<string> {
  return ensureWorkflowStateFile(repoRoot);
}

/**
 * 写回 workflow.yaml（稳定字段顺序：coding → requirement → testcase → prototype → debug）。
 */
export async function saveWorkflowState(repoRoot: string, state: WorkflowState): Promise<void> {
  const filePath = getWorkflowStatePath(repoRoot);
  await mkdir(path.dirname(filePath), { recursive: true });

  const ordered: Record<string, unknown> = {
    coding_tasks: state.coding_tasks.length === 0 ? [] : state.coding_tasks,
    requirement_tasks: state.requirement_tasks.length === 0 ? [] : state.requirement_tasks,
    testcase_tasks: state.testcase_tasks.length === 0 ? [] : state.testcase_tasks,
    prototype_tasks: state.prototype_tasks.length === 0 ? [] : state.prototype_tasks,
    debug_tasks: state.debug_tasks.length === 0 ? [] : state.debug_tasks,
  };

  const text = stringifyYaml(ordered, { lineWidth: 0 });
  await writeFile(filePath, text.endsWith('\n') ? text : `${text}\n`, 'utf-8');
}

/** @deprecated 使用 saveWorkflowState */
export async function saveWorkflowCursor(repoRoot: string, cursor: WorkflowState): Promise<void> {
  return saveWorkflowState(repoRoot, cursor);
}

/** 失败时返回 null 的 git argv 调用 */
function tryGitArgs(args: string[], cwd: string): string | null {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf-8' }).trim();
  } catch {
    return null;
  }
}

/** 解析当前目录所属 git 仓库根路径 */
export function resolveGitRoot(cwd: string): string | null {
  const root = tryGitArgs(['rev-parse', '--show-toplevel'], cwd);
  return root || null;
}

/**
 * 解析主仓路径（worktree 场景下取第一个 worktree 或当前根）。
 */
export function resolveMainRepo(cwd: string): string | null {
  const gitRoot = resolveGitRoot(cwd);
  if (!gitRoot) {
    return null;
  }

  const worktreeList = tryGitArgs(['worktree', 'list', '--porcelain'], gitRoot);
  if (!worktreeList) {
    return gitRoot;
  }

  const lines = worktreeList.split('\n');
  for (const line of lines) {
    if (line.startsWith('worktree ')) {
      return line.slice('worktree '.length).trim();
    }
  }

  return gitRoot;
}

/**
 * 当前目录位于链接 worktree 时返回主仓根路径；主仓本身或非 git 目录返回 null。
 *
 * `git worktree list` 的首行恒为主仓（git 的固定输出顺序），故 `resolveMainRepo`
 * 已能给出主仓路径；本函数只补一个判定：主仓 ≠ 当前 git 根 ⇒ 当前在链接 worktree 里。
 * 供 update 这类「资产只维护主仓一份」的命令做执行位置门禁。
 */
export function resolveLinkedWorktreeMainRepo(cwd: string): string | null {
  const gitRoot = resolveGitRoot(cwd);
  if (!gitRoot) {
    return null;
  }
  const mainRepo = resolveMainRepo(cwd);
  return mainRepo && mainRepo !== gitRoot ? mainRepo : null;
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

  const filePath = getWorkflowStatePath(mainRepo);
  if (!(await fileExists(filePath))) {
    return { mainRepo, state: null };
  }

  const state = await loadWorkflowState(mainRepo);
  return { mainRepo, state };
}
