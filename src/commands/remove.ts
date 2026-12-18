/**
 * `polaris remove` 命令：项目退出 Polaris 支持（承接原 `polaris uninstall` 的项目级卸载）。
 *
 * 仅针对当前项目：以执行路径（cwd）为项目根，先检查项目内是否存在 Polaris 组件——
 * 存在才提示并确认「将从当前项目移除 Polaris」，不存在则照实说明。
 *
 * 移除对象分两层（全局程序本体的卸载归 `polaris uninstall`，本命令不涉及）：
 * - assets（默认）：Polaris 自有资产 —— .polaris/、各平台 skills/polaris、
 *   commands/psfl、hooks 托管条目
 * - deps：init 一并安装、且可精确识别的第三方组件（openspec / codegraph）的项目内落盘
 *
 * 边界沿用 core/update/prune.ts 的权威口径：Polaris 独占命名空间只有 skills 与 commands；
 * agents / rules 与用户自有内容共用目录，不参与移除（避免误删，结果里给提示）。
 * superpowers 是独立技能包、落盘无所有权标记，也不自动删（结果里给手动卸载指引）。
 * worktree 容器（项目内 `.worktree`）可能含未合并的工作树，**默认不移除**：
 * 仅在交互确认时单独询问，用户选择「是」才加入删除清单（--yes / --dry-run 不询问、一律保留）。
 *
 * 删除是破坏性操作：默认列出待删路径并要求交互确认；--yes 跳过、--dry-run 只看不删。
 */
import path from 'path';
import { rm } from 'fs/promises';

import { confirm } from '@inquirer/prompts';

import { fileExists, readDir } from '../utils/file-system.js';
import { detectPlatforms, hasSkills } from '../core/integrations/detect.js';
import {
  PLATFORMS,
  getPlatformContextDir,
  getCommandLayout,
  type Platform,
} from '../core/platform/platforms.js';
import { getPolarisDir, getWorktreeRoot } from '../core/assets/polaris-paths.js';
import { removePolarisHooksForPlatform } from '../core/install/hooks.js';
import { removePolarisUnignoreBlocks } from '../core/install/root-gitignore.js';
import { unregisterProject } from '../core/runtime/managed-projects.js';
import { POLARIS_PLUGIN_NAME, POLARIS_COMMAND_PREFIX } from '../core/config/polaris-constants.js';
import { bold, dim, green, yellow, red, cyan } from '../utils/color.js';
import { resolveProjectLanguage, t, tf } from './i18n/index.js';
import type { Languages } from '../core/config/polaris-project-config.js';

/** --keep-data 时保留的 .polaris 运行时数据子目录 */
const KEEP_DATA_SUBDIRS = ['tasks', 'testcases', 'sessions', 'archive', 'metrics'];

export type RemoveTarget = 'assets' | 'deps';

export type RemoveOptions = {
  /** 移除对象；逗号分隔已在命令行层拆分。缺省 assets */
  targets?: string[];
  /** 保留 .polaris 运行时数据（tasks/sessions/metrics/archive 等），只删配置与技能 */
  keepData?: boolean;
  /** 跳过交互确认直接删除 */
  yes?: boolean;
  /** 只列出将删除的路径，不实际删除 */
  dryRun?: boolean;
  json?: boolean;
};

/** 一条待删除的文件/目录 */
type RemovalItem = { kind: 'dir' | 'file'; path: string; label: string };

/** 移除计划：目录/文件删除 + hooks 条目移除 */
type RemovalPlan = {
  items: RemovalItem[];
  /** 平台 id → 待移除的托管 hook 条目数（执行阶段移除） */
  hooksRemovals: { platform: Platform; removed: number }[];
};

export type RemoveResult = {
  projectPath: string;
  targets: RemoveTarget[];
  dryRun: boolean;
  removed: string[];
  /** 删除失败的路径（如 EACCES：root 属主文件），汇总以部分失败呈现 */
  failed: string[];
  keptData: string[];
  removedHooks: number;
  /** 从项目根 `.gitignore` 移除的「取消忽略 Polaris 资产」托管块数量（仅走到实际删除的路径才有值） */
  removedGitignoreBlocks?: number;
  /** 是否同步从全局项目注册表（~/.polaris/projects.json）注销了登记条目（dry-run 恒为 false） */
  unregisteredFromRegistry?: boolean;
  nothingToRemove: boolean;
};

/** 解析 --targets：'all' 展开为两层；空/非法回退 assets */
export function resolveRemoveTargets(raw: string[] | undefined): RemoveTarget[] {
  const requested = (raw ?? ['assets'])
    .flatMap((s) => s.split(','))
    .map((s) => s.trim())
    .filter(Boolean);

  const set = new Set<RemoveTarget>();
  for (const value of requested) {
    if (value === 'all') {
      set.add('assets');
      set.add('deps');
    } else if (value === 'assets' || value === 'deps') {
      set.add(value);
    }
  }
  return set.size > 0 ? [...set] : ['assets'];
}

/** 列目录；不存在或不可读时返回空数组 */
async function readDirSafe(dirPath: string): Promise<string[]> {
  if (!(await fileExists(dirPath))) return [];
  try {
    return await readDir(dirPath);
  } catch {
    return [];
  }
}

/** 平台 skills 根（`<ctx>/skills`）—— project scope */
function platformSkillsRoot(platform: Platform, projectPath: string): string {
  return path.join(getPlatformContextDir(platform, 'project', projectPath), platform.skillsDir);
}

/** 平台命令根（`<ctx>/commands`）—— project scope */
function platformCommandsRoot(platform: Platform, projectPath: string): string {
  return path.join(getPlatformContextDir(platform, 'project', projectPath), platform.commandsDir);
}

/** 收集去重：同一路径只记一次 */
function pushItem(
  items: RemovalItem[],
  seen: Set<string>,
  kind: 'dir' | 'file',
  targetPath: string,
  label: string,
): void {
  if (seen.has(targetPath)) return;
  seen.add(targetPath);
  items.push({ kind, path: targetPath, label });
}

/** 已装 polaris 的平台（detected ∩ hasSkills('polaris')） */
async function findInstalledPlatforms(projectPath: string): Promise<Platform[]> {
  const detected = await detectPlatforms(projectPath);
  const installed: Platform[] = [];
  for (const platform of PLATFORMS) {
    if (!detected.has(platform.id)) continue;
    if (await hasSkills(platformSkillsRoot(platform, projectPath), 'polaris')) {
      installed.push(platform);
    }
  }
  return installed;
}

/** 收集移除计划（只读，不落盘、不删除） */
async function buildRemovalPlan(
  projectPath: string,
  targets: RemoveTarget[],
  keepData: boolean,
): Promise<RemovalPlan> {
  const items: RemovalItem[] = [];
  const seen = new Set<string>();
  const hooksRemovals: RemovalPlan['hooksRemovals'] = [];

  const platforms = await findInstalledPlatforms(projectPath);

  if (targets.includes('assets')) {
    // 1. .polaris/（Polaris 独占；--keep-data 时保留数据子目录）
    const polarisDir = getPolarisDir(projectPath);
    if (await fileExists(polarisDir)) {
      if (keepData) {
        for (const name of await readDirSafe(polarisDir)) {
          if (KEEP_DATA_SUBDIRS.includes(name)) continue;
          pushItem(items, seen, 'dir', path.join(polarisDir, name), '.polaris');
        }
      } else {
        pushItem(items, seen, 'dir', polarisDir, '.polaris');
      }
    }

    // 2. 各平台 skills / commands / hooks
    for (const platform of platforms) {
      const label = `${platform.name}`;

      // 插件根（nested 的 `<ctx>/skills/polaris`；flat 平台另有 `polaris-*`）
      pushItem(
        items,
        seen,
        'dir',
        path.join(platformSkillsRoot(platform, projectPath), POLARIS_PLUGIN_NAME),
        `${label} skills`,
      );
      if (platform.skillsLayout === 'flat') {
        const skillsRoot = platformSkillsRoot(platform, projectPath);
        for (const name of await readDirSafe(skillsRoot)) {
          if (name === POLARIS_PLUGIN_NAME) continue;
          if (name.startsWith(`${POLARIS_PLUGIN_NAME}-`)) {
            pushItem(items, seen, 'dir', path.join(skillsRoot, name), `${label} skills`);
          }
        }
      }

      // 命令：nested / namespaced-flat 整棵 psfl 命名空间；flat 逐个 psfl-*.md
      if (getCommandLayout(platform) === 'flat') {
        const commandsRoot = platformCommandsRoot(platform, projectPath);
        for (const name of await readDirSafe(commandsRoot)) {
          if (name.startsWith(`${POLARIS_COMMAND_PREFIX}-`) && name.endsWith('.md')) {
            pushItem(items, seen, 'file', path.join(commandsRoot, name), `${label} commands`);
          }
        }
      } else {
        pushItem(
          items,
          seen,
          'dir',
          path.join(platformCommandsRoot(platform, projectPath), POLARIS_COMMAND_PREFIX),
          `${label} commands`,
        );
        // 与 prune 对称：0.9.1 的 Trae 曾按 flat 落到 commands/ 顶层，升级后这些
        // psfl-*.md 不在 psfl/ 目录内，移除时也要一并清掉。
        if (getCommandLayout(platform) === 'namespaced-flat') {
          const commandsRoot = platformCommandsRoot(platform, projectPath);
          for (const name of await readDirSafe(commandsRoot)) {
            if (name.startsWith(`${POLARIS_COMMAND_PREFIX}-`) && name.endsWith('.md')) {
              pushItem(items, seen, 'file', path.join(commandsRoot, name), `${label} commands`);
            }
          }
        }
      }

      // hooks：执行阶段移除托管条目（记平台即可）
      hooksRemovals.push({ platform, removed: 0 });
    }
  }

  // worktree 容器（项目内 `.worktree`）不进默认清单：可能含未合并的工作树，
  // 由 runRemove 在交互确认时单独询问，用户选择「是」才加入删除清单。

  if (targets.includes('deps')) {
    // openspec：项目根 openspec/ + 各平台 skills/openspec-* + commands/openspec*/opsx-*
    pushItem(items, seen, 'dir', path.join(projectPath, 'openspec'), 'openspec');
    pushItem(items, seen, 'dir', path.join(projectPath, '.codegraph'), 'codegraph');

    for (const platform of platforms) {
      const label = `${platform.name}`;
      const skillsRoot = platformSkillsRoot(platform, projectPath);
      for (const name of await readDirSafe(skillsRoot)) {
        if (name.startsWith('openspec-')) {
          pushItem(items, seen, 'dir', path.join(skillsRoot, name), 'openspec skills');
        } else if (name.startsWith('codegraph-')) {
          pushItem(items, seen, 'dir', path.join(skillsRoot, name), 'codegraph skills');
        }
      }

      const commandsRoot = platformCommandsRoot(platform, projectPath);
      for (const name of await readDirSafe(commandsRoot)) {
        if (name.startsWith('openspec') || name.startsWith('opsx-')) {
          pushItem(items, seen, 'dir', path.join(commandsRoot, name), `${label} openspec commands`);
        }
      }
    }
  }

  return { items, hooksRemovals };
}

/** 冒号随语言走：zh 用全角，en 用半角 */
function colon(lang: Languages): string {
  return lang === 'zh' ? '：' : ':';
}

/**
 * 执行目录/文件删除；失败逐项记录不阻断。
 * EACCES/EPERM（典型：先前 sudo 安装导致目录属主为 root）首次出现时提示手动清理路径。
 */
async function executeRemovals(
  items: RemovalItem[],
  lang: Languages,
): Promise<{ removed: string[]; failed: string[] }> {
  const removed: string[] = [];
  const failed: string[] = [];
  let rootOwnerHinted = false;
  for (const item of items) {
    try {
      await rm(item.path, { recursive: true, force: true });
      removed.push(item.path);
    } catch (err) {
      failed.push(item.path);
      console.error(
        `    ${red('✗')} ${tf(lang, 'uninstallRemoveFailed', {
          path: item.path,
          error: (err as Error).message,
        })}`,
      );
      const code = (err as NodeJS.ErrnoException).code;
      if ((code === 'EACCES' || code === 'EPERM') && !rootOwnerHinted) {
        rootOwnerHinted = true;
        console.error(`    ${yellow('!')} ${t(lang, 'uninstallRootOwnerHint')}`);
      }
    }
  }
  return { removed, failed };
}

/** 打印待删清单（dry-run 与确认前共用） */
function printPlan(
  plan: RemovalPlan,
  projectPath: string,
  keepData: boolean,
  superpowersHint: boolean,
  lang: Languages,
): void {
  console.log(`\n  ${bold(t(lang, 'uninstallTitle'))}`);
  console.log(`  ${dim(t(lang, 'uninstallProject'))} ${bold(projectPath)}\n`);

  if (plan.items.length > 0) {
    console.log(`  ${bold(`${t(lang, 'uninstallWillRemove')}${colon(lang)}`)}`);
    for (const item of plan.items) {
      console.log(`    ${yellow('•')} ${cyan(item.path)}  ${dim(`(${item.label})`)}`);
    }
  }

  if (plan.hooksRemovals.length > 0) {
    console.log(`\n  ${bold(`${t(lang, 'uninstallWillRemoveHooks')}${colon(lang)}`)}`);
    for (const { platform } of plan.hooksRemovals) {
      console.log(
        `    ${yellow('•')} ${tf(lang, 'uninstallHookEntries', { platform: platform.name })}`,
      );
    }
  }

  if (keepData) {
    console.log(`\n  ${dim(t(lang, 'uninstallKeepDataNote'))}`);
  }

  console.log(`\n  ${dim(t(lang, 'uninstallKeptAgentsRules'))}`);
  if (superpowersHint) {
    console.log(`  ${dim(t(lang, 'uninstallKeptSuperpowers'))}`);
  }
  console.log('');
}

/**
 * 项目退出 Polaris 支持后，同步移除全局项目注册表（~/.polaris/projects.json）中的登记条目。
 * 幂等：未登记时为 no-op；失败只提示不阻断（注册表损坏不应影响移除结果）。
 */
function syncUnregisterFromRegistry(projectPath: string, lang: Languages): boolean {
  try {
    return unregisterProject({ path: projectPath }).status === 'removed';
  } catch (err) {
    console.error(
      `    ${red('✗')} ${tf(lang, 'uninstallRegistryRemoveFailed', {
        error: (err as Error).message,
      })}`,
    );
    return false;
  }
}

export async function runRemove(
  rawPath: string,
  options: RemoveOptions = {},
): Promise<RemoveResult> {
  const projectPath = path.resolve(rawPath || process.cwd());
  // 交互输出语言跟随 init 时写入 `.polaris/config.yaml` 的 language
  const lang = await resolveProjectLanguage(projectPath);
  const targets = resolveRemoveTargets(options.targets);
  const keepData = Boolean(options.keepData);
  const dryRun = Boolean(options.dryRun);
  const json = Boolean(options.json);
  const log: (message: string) => void = json
    ? () => {}
    : (message: string) => console.log(message);

  const plan = await buildRemovalPlan(projectPath, targets, keepData);

  // worktree 容器：不在默认删除清单里，单独探测并询问（见下方交互段）
  const worktreeDir = getWorktreeRoot(projectPath);
  const worktreeExists = await fileExists(worktreeDir);
  const nothingToRemove =
    plan.items.length === 0 && plan.hooksRemovals.length === 0 && !worktreeExists;

  // deps 层会移除第三方，superpowers 属第三方但不自动删 → 提示手动
  const superpowersHint = targets.includes('deps');

  if (nothingToRemove) {
    // 项目已无 Polaris 内容：仍同步注销全局注册表登记（退出支持的收尾动作，dry-run 除外）
    const unregisteredFromRegistry = dryRun ? false : syncUnregisterFromRegistry(projectPath, lang);
    if (json) {
      console.log(
        JSON.stringify(
          {
            projectPath,
            targets,
            dryRun,
            removed: [],
            failed: [],
            keptData: [],
            removedHooks: 0,
            unregisteredFromRegistry,
            nothingToRemove: true,
          } satisfies RemoveResult,
          null,
          2,
        ),
      );
      return {
        projectPath,
        targets,
        dryRun,
        removed: [],
        failed: [],
        keptData: [],
        removedHooks: 0,
        unregisteredFromRegistry,
        nothingToRemove: true,
      };
    }
    log(`\n  ${yellow(t(lang, 'uninstallNothing'))} ${dim(t(lang, 'uninstallNothingHint'))}\n`);
    return {
      projectPath,
      targets,
      dryRun,
      removed: [],
      failed: [],
      keptData: [],
      removedHooks: 0,
      unregisteredFromRegistry,
      nothingToRemove: true,
    };
  }

  // worktree 移除询问：默认保留，仅在交互确认路径（非 --yes / 非 dry-run / TTY）提问，
  // 用户选择「是」才把 .worktree 加入删除清单
  let removeWorktree = false;
  if (worktreeExists && !dryRun && !options.yes && process.stdin.isTTY) {
    removeWorktree = await confirm({ message: t(lang, 'uninstallWorktreePrompt'), default: false });
  }
  if (removeWorktree) {
    plan.items.push({ kind: 'dir', path: worktreeDir, label: path.basename(worktreeDir) });
  }

  if (!json) {
    printPlan(plan, projectPath, keepData, superpowersHint, lang);
  }

  // worktree 存在但未纳入移除（dry-run / --yes / 用户回答否）：明确告知保留
  if (worktreeExists && !removeWorktree) {
    if (dryRun) {
      log(`  ${dim(t(lang, 'uninstallWorktreeDryRunNote'))}\n`);
    } else if (process.stdin.isTTY) {
      log(`  ${dim(t(lang, 'uninstallWorktreeKept'))}\n`);
    }
    // 非 TTY 且无 --yes：交给确认阶段的 TTY 检查报错，这里不再打印
  }

  if (dryRun) {
    log(`  ${dim(t(lang, 'uninstallDryRunNote'))}\n`);
    if (json) {
      console.log(
        JSON.stringify(
          {
            projectPath,
            targets,
            dryRun: true,
            removed: [],
            failed: [],
            keptData: [],
            removedHooks: 0,
            unregisteredFromRegistry: false,
            nothingToRemove: false,
          } satisfies RemoveResult,
          null,
          2,
        ),
      );
    }
    return {
      projectPath,
      targets,
      dryRun: true,
      removed: [],
      failed: [],
      keptData: [],
      removedHooks: 0,
      unregisteredFromRegistry: false,
      nothingToRemove: false,
    };
  }

  if (!options.yes) {
    if (!process.stdin.isTTY) {
      console.error(`\n  ${red(t(lang, 'uninstallNonInteractive'))}\n`);
      process.exitCode = 1;
      return {
        projectPath,
        targets,
        dryRun,
        removed: [],
        failed: [],
        keptData: [],
        removedHooks: 0,
        nothingToRemove: false,
      };
    }
    const answer = await confirm({ message: t(lang, 'removeConfirm'), default: false });
    if (!answer) {
      log(`\n  ${dim(t(lang, 'uninstallCancelled'))}\n`);
      return {
        projectPath,
        targets,
        dryRun,
        removed: [],
        failed: [],
        keptData: [],
        removedHooks: 0,
        nothingToRemove: false,
      };
    }
  }

  // 执行删除
  const { removed, failed } = await executeRemovals(plan.items, lang);

  // 移除 hooks 托管条目
  let removedHooks = 0;
  for (const { platform } of plan.hooksRemovals) {
    const baseDir = getPlatformContextDir(platform, 'project', projectPath);
    const result = await removePolarisHooksForPlatform(baseDir, platform, 'project');
    removedHooks += result.removed;
  }

  // 项目根 .gitignore 里的「取消忽略 Polaris 资产」托管块：Polaris 文件已删，规则一并撤掉
  let removedGitignoreBlocks = 0;
  if (!dryRun) {
    try {
      removedGitignoreBlocks = await removePolarisUnignoreBlocks(projectPath);
    } catch (err) {
      console.error(`    ${red('✗')} .gitignore: ${red((err as Error).message)}`);
    }
  }

  // 项目退出 Polaris 支持：同步移除全局注册表（~/.polaris/projects.json）登记条目
  const unregisteredFromRegistry = syncUnregisterFromRegistry(projectPath, lang);

  const keptData = keepData
    ? KEEP_DATA_SUBDIRS.map((name) => path.join(projectPath, '.polaris', name))
    : [];

  const result: RemoveResult = {
    projectPath,
    targets,
    dryRun,
    removed,
    failed,
    keptData,
    removedHooks,
    removedGitignoreBlocks,
    unregisteredFromRegistry,
    nothingToRemove: false,
  };

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return result;
  }

  // 有删除失败项（如 root 属主）时明确呈现「部分失败」，不用绿色成功掩盖
  const hasFailures = failed.length > 0;
  const headline = hasFailures ? t(lang, 'uninstallPartialFailed') : t(lang, 'uninstallComplete');
  log(`\n  ${hasFailures ? yellow('⚠') : green('✓')} ${bold(headline)}`);

  const summaryParts = [dim(tf(lang, 'uninstallSummaryDeleted', { count: removed.length }))];
  if (removedHooks > 0) {
    summaryParts.push(dim(tf(lang, 'uninstallSummaryHooks', { count: removedHooks })));
  }
  if (removedGitignoreBlocks > 0) {
    summaryParts.push(
      dim(tf(lang, 'uninstallSummaryGitignore', { count: removedGitignoreBlocks })),
    );
  }
  if (unregisteredFromRegistry) {
    summaryParts.push(dim(t(lang, 'uninstallRegistryRemoved')));
  }
  log(`    ${summaryParts.join(' · ')}`);
  if (keptData.length > 0) {
    log(
      `    ${dim(t(lang, 'uninstallSummaryKept'))} ${keptData.map((p) => path.basename(p)).join(', ')}`,
    );
  }
  log('');

  return result;
}

export async function removeCommand(options: RemoveOptions = {}): Promise<void> {
  await runRemove(process.cwd(), options);
}
