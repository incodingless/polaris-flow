/**
 * `set-checkbox` 入口：勾选 `tasks.md` 的一行，并在**同一次锁内**同步 `state.yaml` 的
 * `runtime.build.{total_tasks,completed_tasks}`。
 *
 * 从 task-state-entry 拆出（Phase 4.2）：它是「tasks.md + state.yaml 双文件、同锁原子」
 * 的专用 RMW，与 state.yaml 单文件的通用写 op 分域。
 */
import { readFile, writeFile } from 'fs/promises';
import path from 'path';

import { getByPath, setByPath } from '../../../utils/dotted-path.js';
import {
  readYamlObjectOrThrow,
  writeYamlObjectPreservingComments,
} from '../../../utils/yaml-io.js';
import { fileExists } from '../../../utils/file-system.js';
import { applySetCheckbox, CheckboxError, countCheckboxes } from './tasks-checkbox.js';

/** set-checkbox 的最小参数形状（结构兼容 task-state-entry 的 TaskStateEntryArgs，保持独立定义避免同域循环依赖） */
export type SetCheckboxArgs = {
  file?: string;
  index?: number;
  checked?: boolean;
};

/** set-checkbox 结果：结构兼容 TaskStateEntryResult（exitCode/message/payload/value 输出通道） */
export type SetCheckboxResult = {
  exitCode: number;
  message?: string;
  payload?: unknown;
  value?: unknown;
};

/**
 * 执行 set-checkbox。调用方（task-state-entry）已持 `task-state-<id>.lock` 并完成参数
 * 通道校验之外的安全校验（相对路径、越界等在本函数内做，失败原因随结果返回）。
 */
export async function runSetCheckbox(
  args: SetCheckboxArgs,
  statePath: string,
  repoRoot: string,
): Promise<SetCheckboxResult> {
  // 失败原因随结果返回，由命令层 emitHookResult 输出——否则用户只看到退出码，不知道原因
  const fail = (code: number, message: string): SetCheckboxResult => ({
    exitCode: code,
    message,
  });

  const relFile = (args.file ?? '').trim();
  if (!relFile) {
    return fail(3, 'set-checkbox 需要 --file（项目根相对路径）');
  }
  if (path.isAbsolute(relFile) || relFile.split(/[/\\]/).includes('..')) {
    return fail(3, `--file 必须是项目根内的相对路径: ${relFile}`);
  }
  if (args.index === undefined) {
    return fail(3, 'set-checkbox 需要 --index');
  }
  if (typeof args.checked !== 'boolean') {
    return fail(3, 'set-checkbox 需要 --checked <true|false>');
  }

  const absFile = path.resolve(repoRoot, relFile);
  if (!absFile.startsWith(repoRoot + path.sep)) {
    return fail(3, `--file 越出项目根: ${relFile}`);
  }
  if (!(await fileExists(absFile))) {
    return fail(2, `目标文件不存在: ${relFile}`);
  }

  let raw: string;
  try {
    raw = await readFile(absFile, 'utf-8');
  } catch (err) {
    return fail(2, `无法读取 ${relFile}: ${(err as Error).message}`);
  }

  let edit;
  try {
    edit = applySetCheckbox(raw, args.index, args.checked);
  } catch (err) {
    if (err instanceof CheckboxError) {
      return fail(3, err.message);
    }
    throw err;
  }

  if (edit.changed) {
    await writeFile(absFile, edit.content, 'utf-8');
    const back = await readFile(absFile, 'utf-8');
    if (back !== edit.content) {
      return fail(2, `写后校验失败：回读内容与写入不一致: ${relFile}`);
    }
  }

  const progress = countCheckboxes(edit.content);
  let stateSynced = false;
  let stateSkippedReason = '';
  if (!progress) {
    stateSkippedReason = '目标文件无复选框';
  } else {
    const state = await readYamlObjectOrThrow(statePath);
    const block = getByPath(state, 'runtime.build');
    if (!block || typeof block !== 'object' || Array.isArray(block)) {
      stateSkippedReason = 'state 无 runtime.build 块';
    } else if (
      getByPath(state, 'runtime.build.total_tasks') !== progress.total ||
      getByPath(state, 'runtime.build.completed_tasks') !== progress.done
    ) {
      setByPath(state, 'runtime.build.total_tasks', progress.total);
      setByPath(state, 'runtime.build.completed_tasks', progress.done);
      await writeYamlObjectPreservingComments(statePath, state);

      const verify = await readYamlObjectOrThrow(statePath);
      if (
        getByPath(verify, 'runtime.build.total_tasks') !== progress.total ||
        getByPath(verify, 'runtime.build.completed_tasks') !== progress.done
      ) {
        return { exitCode: 2, message: '写后校验失败：state 计数未落盘' };
      }
      stateSynced = true;
    }
  }

  const value = {
    file: relFile,
    ordinal: edit.ordinal,
    /** 1-based 行号，便于人对照编辑器 */
    line: edit.lineNo + 1,
    checked: edit.after,
    changed: edit.changed,
    total: progress?.total ?? 0,
    done: progress?.done ?? 0,
    state_synced: stateSynced,
    state_skipped_reason: stateSkippedReason,
  };
  return { exitCode: 0, value, payload: value };
}
