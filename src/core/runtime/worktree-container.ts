/**
 * worktree 容器管理：项目内 `.worktree` 容器的创建与 git 本地忽略登记。
 * 归属 runtime 域：容器是任务运行时概念，被 init 布局初始化与
 * integrations/git/git-worktree（任务 worktree 落位）共同调用。
 */
import path from 'path';
import { appendFile, mkdir, readFile, stat } from 'fs/promises';
import { fileExists } from '../../utils/file-system.js';
import { tryGit } from '../../utils/git-run.js';
import { getWorktreeRoot, WORKTREE_CONTAINER_EXCLUDE } from '../config/polaris-paths.js';

/**
 * worktree 容器的创建结果，供 init 如实汇报。
 * 创建失败（同名位置被文件占住等）不能静默吞掉。
 */
export type WorktreeContainerResult = {
  path: string;
  status: 'created' | 'exists' | 'failed';
  error?: string;
};

/**
 * 把 worktree 容器登记进仓库的本地忽略清单（`.git/info/exclude`）。
 *
 * 容器在项目内，不忽略的话 `git status` 会一直报一个未跟踪目录，技能里的
 * 「工作区是否干净」检查与 `git add -A` 都会被它干扰。写 exclude 而不是 `.gitignore`：
 * 它是仓库本地配置，不产生需要提交的改动（coding 链路的提交点只有 specify 5.5.2 与 ship 2.5）。
 * 非 git 仓库（rev-parse 失败）时跳过 —— 没有仓库就没有状态可干扰。
 * @param projectPath 项目路径
 */
async function excludeWorktreeContainerFromGit(projectPath: string): Promise<void> {
  const raw = tryGit(['rev-parse', '--git-path', 'info/exclude'], projectPath, {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (!raw) {
    return;
  }
  const excludePath = path.isAbsolute(raw) ? raw : path.resolve(projectPath, raw);
  await mkdir(path.dirname(excludePath), { recursive: true });
  let content = '';
  try {
    content = await readFile(excludePath, 'utf-8');
  } catch {
    // 文件尚不存在：git 不预置 exclude，首次写入即可
  }
  if (content.split(/\r?\n/).includes(WORKTREE_CONTAINER_EXCLUDE)) return;
  const prefix = content === '' || content.endsWith('\n') ? '' : '\n';
  await appendFile(
    excludePath,
    `${prefix}# polaris-flow worktree 容器\n${WORKTREE_CONTAINER_EXCLUDE}\n`,
    'utf-8',
  );
}

/**
 * 创建 worktree 容器（项目内 `.worktree`）并登记进本地忽略清单。
 * 与 `ensureDirSafe` 不同，这里失败要带原因返回：init 会据此打红字，而不是报成功后
 * 等到 worktree-create 才暴露。
 * @param projectPath 项目路径
 */
export async function ensureWorktreeContainer(
  projectPath: string,
): Promise<WorktreeContainerResult> {
  const resolved = path.resolve(projectPath);
  const containerPath = getWorktreeRoot(resolved);
  try {
    let status: WorktreeContainerResult['status'] = 'exists';
    if (await fileExists(containerPath)) {
      // 同名位置是文件而非目录时不算"已存在"：报失败，免得后面 worktree-create 才撞上
      if (!(await stat(containerPath)).isDirectory()) {
        return { path: containerPath, status: 'failed', error: '同名路径已存在，且不是目录' };
      }
    } else {
      await mkdir(containerPath, { recursive: true });
      status = 'created';
    }
    // 已存在的容器也登记：早期版本把容器建在项目外，没写过这条忽略
    await excludeWorktreeContainerFromGit(resolved);
    return { path: containerPath, status };
  } catch (err) {
    return { path: containerPath, status: 'failed', error: (err as Error).message };
  }
}
