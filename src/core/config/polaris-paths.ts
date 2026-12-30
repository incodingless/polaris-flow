/**
 * 路径助手：项目 `.polaris/`、项目内的 worktree 容器 `.worktree`、全局 `~/.polaris` 等运行时落盘路径。
 * 归属 config 域：与 `.polaris/config.yaml` 读写同域，供全域引用。
 * 发布包 assets 源路径见 `assets/manifest.ts`；平台/插件路径见 `platform/platforms.ts`；
 * scope/worktree 布局见 `install/layout.ts`。
 */
import os from 'os';
import path from 'path';
import { readFileSync } from 'fs';

import type { TaskStorageSegment, WorkflowTaskKind } from '../domain/types.js';

//---------------------------------
//         全局 ~/.polaris
//---------------------------------

/**
 * 返回用户主目录下的 `~/.polaris`。
 *
 * 支持 `POLARIS_HOME_DIR` 覆盖：**单测必须用它**，否则框架卸载（`polaris uninstall`）
 * 的测试会删掉用户真实的 `~/.polaris`。刻意做成函数而不是常量 ——
 * 常量在模块加载时求值，测试来不及设环境变量（与 managed-projects 的
 * `POLARIS_PROJECTS_FILE` 同一先例）。
 *
 * **sudo 语义**：sudo 下 `os.homedir()` 返回 root 的家目录，`sudo polaris uninstall`
 * 会删 root 的 `~/.polaris`、把真实用户的原样留下（卸载不干净的根源之一）。
 * 设有 `SUDO_USER` 时按 /etc/passwd 解析真实发起用户的家目录（unix only），
 * 全部命令由此对「发起用户」的家目录保持一致口径。
 */
export function getPolarisHomeDir(): string {
  const override = process.env.POLARIS_HOME_DIR?.trim();
  if (override) return override;

  if (process.platform !== 'win32' && process.env.SUDO_USER?.trim()) {
    const home = resolveSudoUserHome();
    if (home) return path.join(home, '.polaris');
  }
  return path.join(os.homedir(), '.polaris');
}

/** /etc/passwd 文本缓存（sudo 下的家目录解析高频调用，避免反复读盘） */
let passwdTextCache: string | null | undefined;

/** 读 /etc/passwd；读不到（非常规 unix 环境）返回 null */
function readPasswdText(): string | null {
  if (passwdTextCache !== undefined) return passwdTextCache;
  try {
    passwdTextCache = readFileSync('/etc/passwd', 'utf-8');
  } catch {
    passwdTextCache = null;
  }
  return passwdTextCache;
}

/** SUDO_USER 的家目录（按用户名缓存，SUDO_USER 变化时重算）；未 sudo / 解析不到返回 null */
let sudoUserHomeCache: { user: string; home: string | null } | undefined;
function resolveSudoUserHome(): string | null {
  const sudoUser = process.env.SUDO_USER?.trim();
  if (!sudoUser) return null;
  if (sudoUserHomeCache?.user !== sudoUser) {
    sudoUserHomeCache = {
      user: sudoUser,
      home: findUserHomeInPasswd(readPasswdText() ?? '', sudoUser),
    };
  }
  return sudoUserHomeCache.home;
}

/**
 * 从 /etc/passwd 文本解析用户家目录（第 6 个冒号字段）；找不到或字段为空返回 null。
 * 导出仅为单测：真实解析统一走 `getPolarisHomeDir` 的 sudo 分支。
 */
export function findUserHomeInPasswd(passwdText: string, user: string): string | null {
  for (const line of passwdText.split('\n')) {
    const fields = line.trim().split(':');
    if (fields.length >= 6 && fields[0] === user) {
      return fields[5] || null;
    }
  }
  return null;
}

/** 返回 `~/.polaris/polaris.yaml` */
export function getGlobalPolarisConfigPath(): string {
  return path.join(getPolarisHomeDir(), 'polaris.yaml');
}

/**
 * 返回用户级 CLI 前缀 `~/.polaris/cli`。
 *
 * 全局 npm 目录（如系统 node 的 `/usr/lib/node_modules`）不可写时，OpenSpec / Codegraph
 * 等伴生 CLI 装到这里，而不是要求用户 sudo —— sudo 装出来的东西属主是 root，
 * 后续普通用户既升不了级也删不掉。
 */
export function getUserCliPrefixDir(): string {
  return path.join(getPolarisHomeDir(), 'cli');
}

/** 返回用户级 CLI 可执行目录 `~/.polaris/cli/bin` */
export function getUserCliBinDir(): string {
  return path.join(getUserCliPrefixDir(), 'bin');
}

//---------------------------------
//     系统级共享目录（sudo 安装的离线组件）
//---------------------------------

/**
 * 返回 sudo 安装（管理员装一次、所有用户共用）时离线组件的共享根目录。
 *
 * sudo 下 `polaris-preseed.cjs` 若按执行者 HOME 预种，组件会落进 root 的家目录
 * （/var/root 或 /root，权限 700）——普通用户既看不到也无权读取，等于没种。
 * 共享目录由管理员写入（755）、所有用户可读：`init` 的本地组件通道经
 * `channels.ts` 的系统级配置兜底自动消费。
 *
 * Unix 为 `/usr/local/share/polaris`；Windows 不共享（管理员与否都能写自己的
 * USERPROFILE，无此问题），返回 undefined。
 * 支持 `POLARIS_SYSTEM_DIR` 覆盖：单测必须用它注入临时目录（与 `POLARIS_HOME_DIR` 同一先例）。
 */
export function getSystemPolarisDir(): string | undefined {
  const override = process.env.POLARIS_SYSTEM_DIR?.trim();
  if (override) return override;
  if (process.platform === 'win32') return undefined;
  return '/usr/local/share/polaris';
}

/** 返回系统级兜底配置 `<共享目录>/polaris.yaml`；平台不支持共享时返回 undefined */
export function getSystemPolarisConfigPath(): string | undefined {
  const dir = getSystemPolarisDir();
  return dir ? path.join(dir, 'polaris.yaml') : undefined;
}

//---------------------------------
//         项目 .polaris
//---------------------------------

/** 返回项目 `.polaris` 根目录 */
export function getPolarisDir(projectPath: string): string {
  return path.join(projectPath, '.polaris');
}

/** 返回 `.polaris/.gitignore` */
export function getPolarisGitignorePath(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), '.gitignore');
}

/** 返回 `.polaris/config.yaml` 路径 */
export function getPolarisConfigPath(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'config.yaml');
}

/**
 * 返回 worktree 容器根路径：项目内 `.worktree`，与安装范围无关。
 * 每个任务的 worktree 落在其下：`.worktree/<change_id>/`。
 *
 * 必须在项目目录内：部分 AI 平台（如 Trae）禁止访问项目目录以外的路径，
 * 容器放在项目同级会让 worktree-create 直接因授权失败。
 */
export function getWorktreeRoot(projectPath: string): string {
  return path.join(path.resolve(projectPath), '.worktree');
}

/** 返回 `.git/info/exclude` 里用于忽略 worktree 容器的条目（相对仓库根） */
export const WORKTREE_CONTAINER_EXCLUDE = '/.worktree/';

/** 返回某 change 的 worktree 路径 */
export function getWorktreePath(projectPath: string, changeId: string): string {
  return path.join(getWorktreeRoot(projectPath), changeId);
}

/** 返回 `.polaris/workflow.yaml` 路径 */
export function getWorkflowConfigPath(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'workflow.yaml');
}

/** 返回 `.polaris/.cache` 目录 */
export function getPolarisCacheDir(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), '.cache');
}

/**
 * 返回 SessionStart 写入的 subagent-probe 快照路径。
 * `.polaris/.cache/subagent-probe.json`
 */
export function getSubagentProbeCachePath(projectPath: string): string {
  return path.join(getPolarisCacheDir(projectPath), 'subagent-probe.json');
}

/** 返回 `.polaris/.locks` 目录 */
export function getLocksDir(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), '.locks');
}

/** 返回 `.polaris/.locks/workflow.lock` */
export function getWorkflowLockPath(projectPath: string): string {
  return path.join(getLocksDir(projectPath), 'workflow.lock');
}

/**
 * 返回 `.polaris/.locks/task-state-<taskId>.lock`。
 * taskId 中不安全路径字符替换为 `_`，避免越出 locks 目录。
 */
export function getTaskStateLockPath(projectPath: string, taskId: string): string {
  const safe = taskId.replace(/[^a-zA-Z0-9._-]+/g, '_');
  return path.join(getLocksDir(projectPath), `task-state-${safe}.lock`);
}

/** 返回 `.polaris/sessions` 目录 */
export function getSessionsDir(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'sessions');
}

/** 返回 `.polaris/sessions/<ppid>.id` */
export function getSessionIdPath(projectPath: string, ppid: number | string): string {
  return path.join(getSessionsDir(projectPath), `${ppid}.id`);
}

//---------------------------------
//            tasks 相关
//---------------------------------

/**
 * 返回 `.polaris/tasks` 目录。
 * 与 kind 版收敛：coding 的 storage segment 即 `tasks`（见 getTaskStorageSegment），
 * 两版语义等价；testcase 落 `testcases` 段，走 getTaskKindRootDir。
 */
export function getTasksDir(projectPath: string): string {
  return getTaskKindRootDir(projectPath, 'coding');
}

/** 返回 `.polaris/tasks/<taskId>` 目录（coding 段，等价 getTaskKindDir('coding')） */
export function getTaskDir(projectPath: string, taskId: string): string {
  return getTaskKindDir(projectPath, 'coding', taskId);
}

/** 返回 `.polaris/tasks/<taskId>.snapshot` 目录 */
export function getTaskSnapshotDir(projectPath: string, taskId: string): string {
  return path.join(getTasksDir(projectPath), `${taskId}.snapshot`);
}

/** 返回 `.polaris/tasks/<taskId>/state.yaml` 路径（coding 段，等价 getTaskKindStatePath('coding')） */
export function getTaskStatePath(projectPath: string, taskId: string): string {
  return getTaskKindStatePath(projectPath, 'coding', taskId);
}

/** 返回 `.polaris/tasks/<taskId>/intention.md` 绝对路径 */
export function getTaskIntentionPath(projectPath: string, taskId: string): string {
  return path.join(getTaskDir(projectPath, taskId), 'intention.md');
}

/** 返回 intention 相对仓库根的路径字符串（写入 state.yaml 用） */
export function getTaskIntentionRelPath(taskId: string): string {
  return path.posix.join('.polaris', 'tasks', taskId, 'intention.md');
}

//---------------------------------
//        按 kind 的任务路径
//---------------------------------

/** kind → `.polaris` 下一级目录：testcase → testcases，其余 → tasks */
export function getTaskStorageSegment(kind: WorkflowTaskKind): TaskStorageSegment {
  return kind === 'testcase' ? 'testcases' : 'tasks';
}

/** 返回 `.polaris/<segment>/`（tasks 或 testcases） */
export function getTaskKindRootDir(projectPath: string, kind: WorkflowTaskKind): string {
  return path.join(getPolarisDir(projectPath), getTaskStorageSegment(kind));
}

/** 返回 `.polaris/<segment>/<taskId>` */
export function getTaskKindDir(
  projectPath: string,
  kind: WorkflowTaskKind,
  taskId: string,
): string {
  return path.join(getTaskKindRootDir(projectPath, kind), taskId);
}

/** 返回 `.polaris/<segment>/<taskId>/state.yaml` */
export function getTaskKindStatePath(
  projectPath: string,
  kind: WorkflowTaskKind,
  taskId: string,
): string {
  return path.join(getTaskKindDir(projectPath, kind, taskId), 'state.yaml');
}

/**
 * 任务 `state.yaml` 的**实际位置**（恢复分发与面板读取的统一入口）。
 *
 * `worktree_path` 来自 `workflow.yaml` 条目：空 = 任务在主仓，非空 = 任务目录已被
 * `worktree-create` 搬进 worktree（主仓副本改名为 `<id>.snapshot`，见 `hooks/worktree.ts`）。
 * **不要**用「主仓路径不存在就回退」的写法猜 —— 猜错会把 worktree 里的任务读成"没有状态"，
 * 那是这条链路上出过的真实故障。位置只有一个来源：条目的 `worktree_path`。
 * 唯一例外在 `hooks/workflow-entry.ts` 的 `buildDispatchRow`：worktree 目录本身已不存在
 * （悬空指针）时按「主仓 tasks/<id> → archive/<id>」回退，判据是目录消失而非 state 读不到。
 */
export function resolveTaskStatePath(
  projectRoot: string,
  kind: WorkflowTaskKind,
  taskId: string,
  worktreePath?: string,
): string {
  const wt = (worktreePath ?? '').trim();
  return wt
    ? getTaskKindStatePath(wt, kind, taskId)
    : getTaskKindStatePath(projectRoot, kind, taskId);
}

/**
 * 返回相对仓库根的 posix 路径：`.polaris/<segment>/<taskId>/<file>`。
 */
export function getTaskKindRelPath(kind: WorkflowTaskKind, taskId: string, file: string): string {
  return path.posix.join('.polaris', getTaskStorageSegment(kind), taskId, file);
}

//---------------------------------
//            archive 相关
//---------------------------------

/** 返回 `.polaris/archive` 目录 */
export function getArchiveDir(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'archive');
}

/** 返回 `.polaris/archive/<taskId>` 目录 */
export function getTaskArchiveDir(projectPath: string, taskId: string): string {
  return path.join(getArchiveDir(projectPath), taskId);
}

/** 返回 `.polaris/metrics` 目录 */
export function getMetricsDir(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'metrics');
}

/** 返回 `.polaris/overrides.log` */
export function getOverridesLogPath(projectPath: string): string {
  return path.join(getPolarisDir(projectPath), 'overrides.log');
}
