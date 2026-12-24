/**
 * constitution-validity 运行时命令包装：core/hooks/constitution-validity.ts 的
 * 结构化结果经 emitHookResult 落终端。
 */
import { runConstitutionValidity } from '../../core/hooks/constitution-validity.js';
import { emitHookResult } from './cli-emit-result.js';

/** constitution-validity */
export async function constitutionValidityCommand(projectPath?: string): Promise<void> {
  const result = await runConstitutionValidity(projectPath || process.cwd());
  emitHookResult('constitution-validity', { exitCode: result.exitCode });
}
