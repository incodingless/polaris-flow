/**
 * worktree 运行时命令包装：创建隔离 worktree（缺省按 git-flow 约定取功能分支名）与
 * 清理已提交完成的 worktree（core/integrations/git/git-worktree.ts），结构化结果经 emitHookResult 落终端。
 */
import { GitFlow } from '../../core/integrations/git/git-flow.js';
import { create, removeWorktree } from '../../core/integrations/git/git-worktree.js';
import { emitHookResult } from './cli-emit-result.js';

/** worktree-create：检出指定分支（缺省按 git-flow 约定取 `<feature 前缀><task_id>`） */
export async function worktreeCreateCommand(
  changeId: string,
  mainRepoRoot: string,
  options: { branch?: string } = {},
): Promise<void> {
  const branch = options.branch?.trim() || GitFlow.for(mainRepoRoot).featureBranchName(changeId);
  const result = await create(changeId, mainRepoRoot, branch);
  emitHookResult(
    'polaris-flow',
    {
      exitCode: result.exitCode,
      payload: result.payload,
      message: result.message,
      lines: result.lines,
    },
    { blockLabel: '阻断：' },
  );
}

/** worktree-remove：清理已提交完成的 worktree（脏区阻断防丢代码；幂等） */
export async function worktreeRemoveCommand(worktreePath: string): Promise<void> {
  const result = await removeWorktree(worktreePath);
  emitHookResult('worktree-remove', {
    exitCode: result.exitCode,
    payload: result.payload,
    message: result.message,
  });
}
