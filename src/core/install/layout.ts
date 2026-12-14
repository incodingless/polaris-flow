/**
 * init 阶段项目目录与配置初始化。
 * 含项目内目录布局与 worktree 容器；其余路径经 `assets/polaris-paths` / `platforms` 解析。
 */
import { execFileSync } from 'child_process';
import os from 'os';
import path from 'path';
import { appendFile, mkdir, readFile, stat } from 'fs/promises';
import { ensureDirSafe, fileExists } from '../../utils/file-system.js';
import {
  getPolarisDir,
  getPolarisHomeDir,
  getWorktreeRoot,
  WORKTREE_CONTAINER_EXCLUDE,
  type InstallScope,
} from '../assets/polaris-paths.js';
import { type Languages } from '../config/polaris-project-config.js';
import { getCommandLayout, getPlatformContextDir, type Platform } from '../platform/platforms.js';

import { POLARIS_COMMAND_PREFIX, POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';

/**
 * 与 `config.example.yaml` 的 `layout.docs` 子键一致（相对 docs.root 的目录名）。
 * 避免 init 再解析 YAML；改模板时须同步此常量。
 */
export const PROJECT_DOCS_SUBDIRS = [
  'prd',
  'prototype',
  'architecture',
  'design',
  'testcases',
  'troubleshooting',
] as const;

export type ProjectLayoutOption = {
  /** 技能语言，写入 config.yaml */
  language: Languages;
  /** 安装作用域：影响技能根目录（worktree 容器固定在项目内，不受影响） */
  scope: InstallScope;
  /** 技能安装根目录（project→项目路径，global→用户主目录） */
  baseDir: string;
  /**
   * 需要预创建插件根的平台列表。
   * 调用方保证非空；config 的 platform / plugin_root 取 platforms[0]。
   */
  platform: Platform;
};

export type PlatformLayout = {
  baseDir: string;
  globalContextDir: string;
  projectContextDir: string;
  projectPath: string;
  skillsDir: string;
  commandsDir: string;
  agentsDir: string;
  rulesDir: string;
  hooksDir: string;
  platform: Platform;
};

/**
 * 返回技能安装根：project → 项目路径，global → 用户主目录。
 */
export function getInstallSkillBase(scope: InstallScope, projectPath: string): string {
  return scope === 'global' ? os.homedir() : projectPath;
}

/**
 * worktree 容器的创建结果，供 init 如实汇报。
 * 创建失败（同名位置被文件占住等）不能静默吞掉。
 */
export type WorktreeContainerResult = {
  path: string;
  status: 'created' | 'exists' | 'failed';
  error?: string;
};

/** 项目内公共目录布局的结果：`.polaris` 路径 + worktree 容器创建情况 */
export type CommonLayoutResult = {
  polarisDir: string;
  worktree: WorktreeContainerResult;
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
  let excludePath: string;
  try {
    const raw = execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], {
      cwd: projectPath,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    excludePath = path.isAbsolute(raw) ? raw : path.resolve(projectPath, raw);
  } catch {
    return;
  }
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

/**
 * 创建 Polaris 公共工作目录结构（与平台无关）。
 * 对齐 config.example.yaml 的 layout：`.polaris/tasks`、`openspec`、`docs` 及文档子目录、worktree 容器。
 * @param projectPath 项目路径
 */
export async function initializePolarisCommonLayout(
  projectPath: string,
): Promise<CommonLayoutResult> {
  // 1. 全局 ~/.polaris
  await createGlobalPolarisDir();

  // 2. 项目 .polaris + tasks 根（layout.tasks.root）
  const polarisDir = getPolarisDir(projectPath);
  await ensureDirSafe(polarisDir);
  await ensureDirSafe(path.join(polarisDir, 'tasks'));

  // 3. openspec（layout.openspec）
  await ensureDirSafe(path.join(projectPath, 'openspec'));

  // 4. docs 根及子目录（layout.docs）
  const docsRoot = path.join(projectPath, 'docs');
  await ensureDirSafe(docsRoot);
  for (const name of PROJECT_DOCS_SUBDIRS) {
    await ensureDirSafe(path.join(docsRoot, name));
  }

  // 5. worktree 容器（项目内 `.worktree`）
  const worktree = await ensureWorktreeContainer(projectPath);

  return { polarisDir, worktree };
}

/**
 * 创建项目工作目录，以及按 scope 落盘的技能插件根。
 * 对 platforms 中每个平台，在技能根（project→项目，global→~/.polaris）下创建：
 *    skills / commands / agents / rules（若平台声明），以及
 *    skills/polaris/{hooks,templates,adapters,policies,scorers}
 */
export async function initializeProjectLayout(
  projectPath: string,
  scope: InstallScope,
  platform: Platform,
): Promise<PlatformLayout> {
  scope ??= 'project';
  const globalContextDir = getPolarisHomeDir();
  const projectContextDir = path.join(projectPath, platform.contextDir);
  const contextDir =
    scope === 'global' ? globalContextDir : getPlatformContextDir(platform, scope, projectPath);

  const skillBase = path.join(contextDir, platform.skillsDir, POLARIS_PLUGIN_NAME);
  // 命令根：nested / namespaced-flat 带 psfl 命名空间目录；flat 直接落平台命令目录
  // （Cursor CLI 不递归子目录，多一层 psfl/ 就完全读不到）
  const commandBase =
    getCommandLayout(platform) === 'flat'
      ? path.join(contextDir, platform.commandsDir)
      : path.join(contextDir, platform.commandsDir, POLARIS_COMMAND_PREFIX);
  const agentBase = path.join(contextDir, platform.agentsDir);
  const ruleBase = path.join(contextDir, platform.rulesDir);

  await ensureDirSafe(skillBase);
  await ensureDirSafe(commandBase);
  await ensureDirSafe(agentBase);
  await ensureDirSafe(ruleBase);

  return {
    baseDir: contextDir,
    globalContextDir: globalContextDir,
    projectContextDir: projectContextDir,
    projectPath: projectPath,
    skillsDir: skillBase,
    commandsDir: commandBase,
    agentsDir: agentBase,
    rulesDir: ruleBase,
    hooksDir: platform.hooksConfigFile,
    platform: platform,
  };
}

/**
 * 创建全局 ~/.polaris 目录，并写入 polaris.yaml
 */
async function createGlobalPolarisDir(): Promise<string> {
  const globalContextDir = getPolarisHomeDir();
  await ensureDirSafe(globalContextDir);
  return globalContextDir;
}
