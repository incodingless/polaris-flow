/**
 * tasks-lint 运行时命令包装：core/runtime/tasks/tasks-lint.ts 的结构化结果经 emitHookResult 落终端。
 */
import { runTasksLint } from '../../core/runtime/tasks/tasks-lint.js';
import { emitHookResult } from './cli-emit-result.js';

/** tasks-lint */
export async function tasksLintCommand(filePath: string): Promise<void> {
  const result = await runTasksLint(filePath);
  emitHookResult('tasks-lint', {
    exitCode: result.exitCode,
    payload: { pass: result.pass, violations: result.violations },
  });
}
