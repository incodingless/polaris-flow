/**
 * 任务生命周期：init（建目录 + 复制 state 模板 + 初始化补丁）与 finalize（draft → 正式 id）。
 * 由 `polaris task-init` / `polaris task-finalize` 调用。与 split/finish（拆分子任务与
 * 子任务收尾）分域：那些在 `core/runtime/tasks/task-lifecycle.ts`。
 *
 * - coding / testcase：先建 draft-*，再由 finalize（或后续流程）落到正式 id
 * - requirement / prototype：不建 draft，须传正式 taskId，直接初始化任务目录
 */
import type { WorkflowTaskKind } from '../../domain/types.js';
import { mkdir, rename, readFile, writeFile } from 'fs/promises';
import path from 'path';
import type { Document } from 'yaml';

import { getPolarisConfigPath, loadPolarisConfig } from '../../config/project-config.js';
import { getTaskStateTemplateSrc } from '../../assets/manifest.js';
import {
  getTaskDir,
  getTaskIntentionPath,
  getTaskIntentionRelPath,
  getTaskKindDir,
  getTaskKindRelPath,
  getTaskKindStatePath,
  getTaskStateLockPath,
  getTaskStatePath,
  getWorktreeRoot,
} from '../../config/polaris-paths.js';
import {
  getTaskKindLayout,
  type TaskBootstrapFile,
  type TaskInitPatches,
  type TaskKindLayout,
} from './task-kind-layout.js';
import { patchTaskStateFile } from './task-state.js';
import {
  parseWorkflowTaskKind,
  workflowTaskKindErrorMessage,
} from '../../config/workflow-yaml-config.js';
import { fileExists } from '../../../utils/file-system.js';
import { localIso } from '../../../utils/time.js';
import { writeYamlFromTemplate } from '../../../utils/yaml-io.js';
import { runDraftCreate } from './draft-create.js';
import { runWorkflowEntry } from '../../hooks/workflow-entry.js';
import { acquireExclusiveLock, WorkflowLockError } from '../workflow-lock.js';

export type InitResult = {
  exitCode: number;
  /** 成功或 existing 时 stdout JSON 对象 */
  payload?: Record<string, unknown>;
  message?: string;
};

export type FinalizeResult = {
  exitCode: number;
  payload?: Record<string, unknown>;
  message?: string;
};

/** init 可选参数 */
export type InitOptions = {
  /** 正式任务 id；usesDraft=false 的 kind（如 requirement / prototype）必填 */
  taskId?: string;
  /**
   * 直建正式任务（跳过 draft）：即使 kind 的 `usesDraft=true` 也走 direct。
   * 仅供「拆分建子任务」这类名字已定、无需澄清的场景（`split-children`）；不用于正常入口。
   */
  direct?: boolean;
};

/** 解析后的任务身份（直建或 draft） */
type ResolvedIdentity =
  | {
      ok: true;
      mode: 'direct' | 'draft';
      taskId: string;
      dir: string;
    }
  | {
      ok: false;
      result: InitResult;
    };

/** 将补丁占位符替换为实际值 */
function resolvePatchValue(
  raw: string,
  vars: {
    taskId: string;
    now: string;
    intentionRel: string;
    planRel: string;
    mainRepoRoot: string;
    worktreeDir: string;
    createTime: string;
  },
): string {
  switch (raw) {
    case '$taskId':
      return vars.taskId;
    case '$now':
      return vars.now;
    case '$intentionRel':
      return vars.intentionRel;
    case '$planRel':
      return vars.planRel;
    case '$mainRepoRoot':
      return vars.mainRepoRoot;
    case '$worktreeDir':
      return vars.worktreeDir;
    case '$createTime':
      return vars.createTime;
    default:
      return raw;
  }
}

/** init 补丁变量（含从项目 config 解析的仓库根 / 工作树目录 / 创建时间） */
type InitPatchVars = {
  taskId: string;
  now: string;
  intentionRel: string;
  planRel: string;
  mainRepoRoot: string;
  worktreeDir: string;
  createTime: string;
};

/** 对 state 模板文档应用 initPatches（点路径写入对应节点） */
function applyInitPatches(doc: Document, patches: TaskInitPatches, vars: InitPatchVars): void {
  for (const [dotted, raw] of Object.entries(patches)) {
    doc.setIn(dotted.split('.'), resolvePatchValue(raw, vars));
  }
}

/**
 * 按 kind 对应 state 模板写出任务 state.yaml。
 * 保留模板注释（init 落盘即带注释说明）；初始化补丁写在同一份文档上。
 */
async function materializeStateFromTemplate(
  root: string,
  kind: WorkflowTaskKind,
  taskId: string,
  layout: TaskKindLayout,
  vars: InitPatchVars,
): Promise<void> {
  const statePath = getTaskKindStatePath(root, kind, taskId);
  const templateSrc = getTaskStateTemplateSrc(layout.stateTemplate);
  if (!(await fileExists(templateSrc))) {
    throw new Error(`state 模板不存在: ${templateSrc}`);
  }
  const now = localIso();
  await writeYamlFromTemplate(templateSrc, statePath, {
    keepComments: true,
    transform: (doc) => {
      const parsed = doc.toJS();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`state 模板无法解析为对象: ${templateSrc}`);
      }
      applyInitPatches(doc, layout.initPatches, {
        ...vars,
        taskId,
        now,
        intentionRel: getTaskIntentionRelPath(taskId),
        planRel: getTaskKindRelPath(kind, taskId, 'testcase_plan.md'),
      });
    },
  });
}

/** 写入 layout.bootstrapFiles */
async function writeBootstrapFiles(taskDir: string, files: TaskBootstrapFile[]): Promise<void> {
  for (const file of files) {
    const abs = path.join(taskDir, file.relPath);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, file.content, 'utf-8');
  }
}

/**
 * 解析 init 身份：直建须 --task-id；draft 走 draft-create。
 * 失败时返回 ok:false 并携带 InitResult。
 */
async function resolveInitIdentity(
  root: string,
  kind: WorkflowTaskKind,
  layout: TaskKindLayout,
  options: InitOptions,
): Promise<ResolvedIdentity> {
  if (!layout.usesDraft || options.direct) {
    const taskId = (options.taskId ?? '').trim();
    if (!taskId) {
      return {
        ok: false,
        result: {
          exitCode: 2,
          message: `kind=${kind} 直建任务须提供 --task-id（usesDraft=false 或缺省走 direct）`,
        },
      };
    }
    const dir = getTaskKindDir(root, kind, taskId);
    if (await fileExists(dir)) {
      return {
        ok: false,
        result: {
          exitCode: 1,
          payload: {
            status: 'existing',
            kind,
            task_id: taskId,
            existing: [taskId],
          },
        },
      };
    }
    return { ok: true, mode: 'direct', taskId, dir };
  }

  const draft = await runDraftCreate(root, kind);
  if (draft.exitCode === 1) {
    return {
      ok: false,
      result: {
        exitCode: 1,
        payload: { status: 'existing', existing: draft.existing, kind },
      },
    };
  }
  if (draft.exitCode !== 0) {
    return {
      ok: false,
      result: { exitCode: 2, message: `draft-create 返回 exit ${draft.exitCode}` },
    };
  }
  return {
    ok: true,
    mode: 'draft',
    taskId: draft.draft_name,
    dir: draft.draft_dir,
  };
}

/**
 * 按 kind 初始化任务目录 + state.yaml（不写 workflow append）。
 * 流水线：解析 kind → 解析身份 → mkdir → 复制模板 → 初始化补丁 → bootstrapFiles。
 * @param kindRaw kind 原始字符串（CLI 直传）；在此统一解析，命令层不再各自校验
 */
export async function init(
  repoRoot: string,
  kindRaw: string,
  options: InitOptions = {},
): Promise<InitResult> {
  const kind = parseWorkflowTaskKind(kindRaw);
  if (!kind) {
    return { exitCode: 2, message: workflowTaskKindErrorMessage() };
  }
  if (!repoRoot) {
    return { exitCode: 2, message: '缺少或无效的 repo_root 参数' };
  }
  const root = path.resolve(repoRoot);
  if (!(await fileExists(root))) {
    return { exitCode: 2, message: '项目路径不存在: ' + root };
  }

  const configPath = getPolarisConfigPath(root);
  if (!(await fileExists(configPath))) {
    return { exitCode: 2, message: `配置文件不存在，请重启会话。路径：${configPath}` };
  }

  const layout = getTaskKindLayout(kind);
  const resolved = await resolveInitIdentity(root, kind, layout, options);
  if (!resolved.ok) {
    return resolved.result;
  }

  // 从项目 config 解析仓库根 / 工作树目录 / 安装时间，替换模板占位符与样例值
  const config = await loadPolarisConfig(root);
  const patchVars: InitPatchVars = {
    taskId: '',
    now: '',
    intentionRel: '',
    planRel: '',
    mainRepoRoot: config?.main_repo_root || root,
    worktreeDir: config?.layout?.worktree_dir || getWorktreeRoot(root),
    createTime: localIso(new Date(config?.create_time ?? Date.now())),
  };

  try {
    await mkdir(resolved.dir, { recursive: true });
    await materializeStateFromTemplate(root, kind, resolved.taskId, layout, patchVars);
    await writeBootstrapFiles(resolved.dir, layout.bootstrapFiles);
  } catch (err) {
    return {
      exitCode: 2,
      message: err instanceof Error ? err.message : String(err),
    };
  }

  if (resolved.mode === 'direct') {
    return {
      exitCode: 0,
      payload: {
        status: 'ok',
        kind,
        task_id: resolved.taskId,
        task_dir: resolved.dir,
      },
    };
  }
  return {
    exitCode: 0,
    payload: {
      status: 'ok',
      kind,
      draft_name: resolved.taskId,
      draft_dir: resolved.dir,
    },
  };
}

/**
 * draft → 正式 change_id，并 rename-active（仅 coding 路径；本期未泛化 kind）。
 */
export async function finalize(
  repoRoot: string,
  draftName: string,
  changeId: string,
): Promise<FinalizeResult> {
  if (!repoRoot || !draftName || !changeId) {
    return {
      exitCode: 2,
      message: '用法 task-finalize <repo_root> <draft_name> <change_id>',
    };
  }
  const root = path.resolve(repoRoot);
  if (!(await fileExists(root))) {
    return { exitCode: 2, message: `repo_root 不存在: ${root}` };
  }

  const draftDir = getTaskDir(root, draftName);
  const targetDir = getTaskDir(root, changeId);
  const intention = getTaskIntentionPath(root, changeId);
  const stateYaml = getTaskStatePath(root, changeId);

  if (await fileExists(targetDir)) {
    return { exitCode: 1, message: `目标目录已存在 ${targetDir}` };
  }
  if (!(await fileExists(draftDir))) {
    return { exitCode: 2, message: `draft 目录不存在 ${draftDir}` };
  }

  await rename(draftDir, targetDir);

  const intentionRel = getTaskIntentionRelPath(changeId);
  // state 写入与 `task-state-entry` 的写 op 共用同一把 `task-state-<id>.lock` —— 此前这里
  // 直接 patchTaskStateFile（无锁），与并发写者（技能的 set / complete-phase）存在覆盖窗口。
  let stateLock;
  try {
    stateLock = await acquireExclusiveLock(getTaskStateLockPath(root, changeId), 'task-finalize');
  } catch (err) {
    if (err instanceof WorkflowLockError) {
      return { exitCode: 1, message: err.message };
    }
    throw err;
  }
  try {
    await patchTaskStateFile(stateYaml, {
      change_id: changeId,
      task_id: changeId,
      workflow: {
        phase: 'specify',
      },
      runtime: {
        specify: {
          intention_path: intentionRel,
          status: 'completed',
          finished_at: localIso(),
        },
      },
    });
  } finally {
    stateLock.release();
  }

  if (await fileExists(intention)) {
    let body = await readFile(intention, 'utf-8');
    body = body.replace(/^# intention:.*$/m, `# intention: ${changeId}`);
    await writeFile(intention, body, 'utf-8');
  }

  const wf = await runWorkflowEntry({
    op: 'rename-active',
    skill: 'specify',
    kind: 'coding',
    repoRoot: root,
    from: draftName,
    to: changeId,
  });
  if (wf.exitCode !== 0) {
    return {
      exitCode: 3,
      message: `workflow rename-active 返回 exit ${wf.exitCode}`,
    };
  }

  return {
    exitCode: 0,
    payload: {
      status: 'ok',
      change_id: changeId,
      change_dir: targetDir,
      intention_path: intention,
    },
  };
}
