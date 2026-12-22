/**
 * intention-migrate：把暂存的 intention.md 迁入 openspec change 目录并同步 state 路径字段。
 *
 * plan Step 4.5 与 tasks Step 2.0（tweak 档补建目录）原本各自内联同构的
 * 「mkdir + mv + task-state-entry set intention_path」三连，成对性靠提示词强调。
 * 现收进一个脚本原子完成（mv 与 state 写入要么都成、要么都失败并报错）：
 * - 源 = `<work_root>/.polaris/tasks/<task_id>/intention.md`
 * - 目标 = `<work_root>/openspec/changes/<task_id>/intention.md`（目录不足则创建，含 reviews/）
 * - 源存在 → 迁入（覆盖同名目标）+ 写 state，action=moved
 * - 源不在、目标在 → 视为已迁入，补齐 state 字段，action=already_migrated
 * - 两者都不在 → fallback 场景（从未有过 intention），不动 state，action=skipped_no_source
 */
import { promises as fs } from 'fs';
import path from 'path';

import { fileExists } from '../../utils/file-system.js';
import { runTaskStateEntry } from './task-state-entry.js';

export type IntentionMigratePayload = {
  action: 'moved' | 'already_migrated' | 'skipped_no_source';
  source_path: string | null;
  intention_path: string;
  state_set: boolean;
};

export type IntentionMigrateResult = {
  exitCode: number;
  payload?: IntentionMigratePayload;
  message?: string;
};

export type IntentionMigrateOptions = {
  /** 工作根：worktree 模式 = worktree 根，工作目录模式 = 主仓根（mv 与 state 写入同根） */
  repoRoot: string;
  taskId: string;
  kind?: string;
};

/**
 * 迁入 intention.md 并同步 state 的 runtime.specify.intention_path。
 */
export async function runIntentionMigrate(
  options: IntentionMigrateOptions,
): Promise<IntentionMigrateResult> {
  const repoRoot = path.resolve(options.repoRoot || '.');
  const taskId = (options.taskId || '').trim();
  if (!taskId) {
    return { exitCode: 2, message: '缺少 --task-id' };
  }
  if (!(await fileExists(repoRoot))) {
    return { exitCode: 2, message: `repo_root 不存在: ${options.repoRoot || '<empty>'}` };
  }

  const sourcePath = path.join(repoRoot, '.polaris', 'tasks', taskId, 'intention.md');
  const destDir = path.join(repoRoot, 'openspec', 'changes', taskId);
  const destPath = path.join(destDir, 'intention.md');

  const srcExists = await fileExists(sourcePath);
  const destExists = await fileExists(destPath);

  if (!srcExists && !destExists) {
    // fallback 场景：从未有过 intention，不造空文件、不动 state
    return {
      exitCode: 0,
      payload: {
        action: 'skipped_no_source',
        source_path: null,
        intention_path: destPath,
        state_set: false,
      },
    };
  }

  if (srcExists) {
    try {
      await fs.mkdir(path.join(destDir, 'reviews'), { recursive: true });
      await fs.rename(sourcePath, destPath);
    } catch (err) {
      return { exitCode: 1, message: `迁入失败: ${(err as Error).message}` };
    }
    if (!(await fileExists(destPath))) {
      return { exitCode: 1, message: `迁入后目标不存在: ${destPath}` };
    }
  }

  // 迁入（或已迁入）→ 确保 state 字段指向 openspec 新路径
  const relPath = path.relative(repoRoot, destPath).split(path.sep).join('/');
  const set = await runTaskStateEntry({
    op: 'set',
    repoRoot,
    taskId,
    kind: options.kind ?? 'coding',
    skill: 'intention-migrate',
    sets: [`runtime.specify.intention_path=${relPath}`],
  });
  if (set.exitCode !== 0) {
    return {
      exitCode: 1,
      message: `state 写入失败（intention 已在 ${destPath}，须人工补 ${relPath}）: ${set.message ?? ''}`,
    };
  }

  return {
    exitCode: 0,
    payload: {
      action: srcExists ? 'moved' : 'already_migrated',
      source_path: srcExists ? sourcePath : null,
      intention_path: destPath,
      state_set: true,
    },
  };
}
