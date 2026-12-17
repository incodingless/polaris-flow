/**
 * `polaris uninstall` 命令：从项目卸载 Polaris 组件。
 *
 * 卸载对象分三层（与 update 的 plan 对称）：
 * - assets（默认）：Polaris 自有资产 —— .polaris/、各平台 skills/polaris、
 *   commands/psfl、hooks 托管条目
 * - deps：init 一并安装、且可精确识别的第三方组件（openspec / codegraph）的项目内落盘
 * - program：全局软件本体 —— ~/.polaris + npm 全局 polaris-flow / openspec / codegraph
 *
 * 边界沿用 core/update/prune.ts 的权威口径：Polaris 独占命名空间只有 skills 与 commands；
 * agents / rules 与用户自有内容共用目录，不参与卸载（避免误删，结果里给提示）。
 * superpowers 是独立技能包、落盘无所有权标记，也不自动删（结果里给手动卸载指引）。
 * worktree 容器（项目内 `.worktree`）属于 assets 层：可能含未合并的 worktree，
 * 所以和其它待删项一样列进清单，用户确认后才删。
 *
 * 删除是破坏性操作：默认列出待删路径并要求交互确认；--yes 跳过、--dry-run 只看不删。
 */
import path from 'path';
import { execFileSync } from 'child_process';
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
import {
  getPolarisConfigPath,
  getPolarisDir,
  getPolarisHomeDir,
  getWorktreeRoot,
} from '../core/assets/polaris-paths.js';
import { removePolarisHooksForPlatform } from '../core/install/hooks.js';
import { removePolarisUnignoreBlocks } from '../core/install/root-gitignore.js';
import { POLARIS_PLUGIN_NAME, POLARIS_COMMAND_PREFIX } from '../core/config/polaris-constants.js';
import { PACKAGE_NAME } from '../core/deps/version.js';
import { detectPackageManager, type PackageManager } from '../core/deps/self-update.js';
import { getNodeToolExecutable } from '../core/deps/npm.js';
import { CODEGRAPH_PACKAGE } from '../core/integrations/codegraph.js';
import { dependencyPackageName, requireDependency } from '../core/deps/registry.js';
import {
  locateGlobalPackageRemovals,
  findResolvableBins,
  type GlobalPackageSpec,
} from '../core/deps/global-uninstall.js';
import { bold, dim, green, yellow, red, cyan } from '../utils/color.js';
import { resolveProjectLanguage, t, tf } from './i18n/index.js';
import type { Languages } from '../core/config/polaris-project-config.js';

const OPENSPEC_PACKAGE = dependencyPackageName(requireDependency('openspec'));

/** --keep-data 时保留的 .polaris 运行时数据子目录 */
const KEEP_DATA_SUBDIRS = ['tasks', 'testcases', 'sessions', 'archive', 'metrics'];

export type UninstallTarget = 'assets' | 'deps' | 'program';

export type UninstallOptions = {
  /** 卸载对象；逗号分隔已在命令行层拆分。缺省 assets */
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

/** 卸载计划：目录/文件删除 + hooks 条目移除 + npm 卸载命令 */
type RemovalPlan = {
  items: RemovalItem[];
  /** 平台 id → 待移除的托管 hook 条目数（执行阶段移除） */
  hooksRemovals: { platform: Platform; removed: number }[];
  /** program 层的 npm 全局卸载命令 */
  npmUninstalls: { command: string; args: string[] }[];
};

export type UninstallResult = {
  projectPath: string;
  targets: UninstallTarget[];
  dryRun: boolean;
  removed: string[];
  /** 删除失败的路径（如 EACCES：root 属主文件），汇总以部分失败呈现 */
  failed: string[];
  keptData: string[];
  removedHooks: number;
  /** 从项目根 `.gitignore` 移除的「取消忽略 Polaris 资产」托管块数量（仅走到实际删除的路径才有值） */
  removedGitignoreBlocks?: number;
  npmUninstalled: string[];
  /** 卸载后仍能被 PATH 解析的 bin 名（软链残留 / 卸载未生效；仅交互输出提示） */
  residualBins?: string[];
  nothingToRemove: boolean;
};

/** 解析 --targets：'all' 展开为三层；空/非法回退 assets */
export function resolveUninstallTargets(raw: string[] | undefined): UninstallTarget[] {
  const requested = (raw ?? ['assets'])
    .flatMap((s) => s.split(','))
    .map((s) => s.trim())
    .filter(Boolean);

  const set = new Set<UninstallTarget>();
  for (const value of requested) {
    if (value === 'all') {
      set.add('assets');
      set.add('deps');
      set.add('program');
    } else if (value === 'assets' || value === 'deps' || value === 'program') {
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

/** 构造 npm 全局卸载命令（按探测到的包管理器） */
function buildGlobalUninstallInvocation(
  packageManager: PackageManager,
  packageName: string,
): { command: string; args: string[] } {
  const onWindows = process.platform === 'win32';
  switch (packageManager) {
    case 'pnpm':
      return { command: onWindows ? 'pnpm.cmd' : 'pnpm', args: ['remove', '-g', packageName] };
    case 'yarn':
      return { command: onWindows ? 'yarn.cmd' : 'yarn', args: ['global', 'remove', packageName] };
    case 'bun':
      return { command: onWindows ? 'bun.exe' : 'bun', args: ['remove', '-g', packageName] };
    default:
      return { command: getNodeToolExecutable('npm'), args: ['uninstall', '-g', packageName] };
  }
}

/** program 层要卸载的全局包与其 bin 名（bin 名用于反推实际安装 prefix） */
const PROGRAM_PACKAGES: GlobalPackageSpec[] = [
  { pkg: PACKAGE_NAME, bins: ['polaris', 'polaris-flow'] },
  { pkg: OPENSPEC_PACKAGE, bins: ['openspec'] },
  { pkg: CODEGRAPH_PACKAGE, bins: ['codegraph'] },
];

/** 全部 bin 名（卸载后复查残留用） */
const PROGRAM_BIN_NAMES = PROGRAM_PACKAGES.flatMap((entry) => entry.bins);

/**
 * program 层卸载计划：按实际安装位置探测（bin 软链反推 / 候选 prefix / pnpm 全局 root），
 * 哪个 prefix 里有包就卸哪个 —— 当前 PATH 上的 npm 与实际安装环境可能不是同一个 node，
 * 直接 `npm uninstall -g` 会卸错地方，终端里的 polaris / openspec / codegraph 命令因此残留。
 * `npm link` 式软链入口（含包更名后的历史链接）npm uninstall 够不着，单独产出路径清理项。
 * 探测全部落空（yarn/bun 安装、Windows `.cmd` shim 等）才回落旧的「当前包管理器」行为。
 */
function buildProgramUninstalls(): {
  npmUninstalls: { command: string; args: string[] }[];
  linkRemovals: { moduleLink: string; binShims: string[] }[];
} {
  const located = locateGlobalPackageRemovals(PROGRAM_PACKAGES);
  if (located.uninstalls.length > 0 || located.linkRemovals.length > 0) {
    return {
      npmUninstalls: located.uninstalls.map(({ command, args }) => ({ command, args })),
      linkRemovals: located.linkRemovals,
    };
  }
  const pm = detectPackageManager();
  return {
    npmUninstalls: PROGRAM_PACKAGES.map(({ pkg }) => buildGlobalUninstallInvocation(pm, pkg)),
    linkRemovals: [],
  };
}

/** 收集卸载计划（只读，不落盘、不删除） */
async function buildRemovalPlan(
  projectPath: string,
  targets: UninstallTarget[],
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
        // psfl-*.md 不在 psfl/ 目录内，卸载时也要一并清掉。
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

    // 3. worktree 容器（项目内 `.worktree`）；可能含未合并的 worktree，
    //    列进清单让用户在确认时看见
    const worktreeDir = getWorktreeRoot(projectPath);
    if (await fileExists(worktreeDir)) {
      pushItem(items, seen, 'dir', worktreeDir, path.basename(worktreeDir));
    }
  }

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

  let npmUninstalls: { command: string; args: string[] }[] = [];
  if (targets.includes('program')) {
    pushItem(items, seen, 'dir', getPolarisHomeDir(), '~/.polaris');

    // npm link 式软链入口：npm uninstall 够不着，作为路径清理项进确认清单
    // （软链 → 链到 polaris 源码仓库，rm 只删链接本身，仓库内容不受影响）
    const program = buildProgramUninstalls();
    for (const removal of program.linkRemovals) {
      pushItem(items, seen, 'file', removal.moduleLink, 'npm link');
      for (const shim of removal.binShims) {
        pushItem(items, seen, 'file', shim, 'npm link bin');
      }
    }
    npmUninstalls = program.npmUninstalls;
  }

  return { items, hooksRemovals, npmUninstalls };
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

  if (plan.npmUninstalls.length > 0) {
    console.log(`\n  ${bold(`${t(lang, 'uninstallWillRun')}${colon(lang)}`)}`);
    for (const { command, args } of plan.npmUninstalls) {
      console.log(`    ${yellow('•')} ${command} ${args.join(' ')}`);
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

export async function runUninstall(
  rawPath: string,
  options: UninstallOptions = {},
): Promise<UninstallResult> {
  const projectPath = path.resolve(rawPath || process.cwd());
  // 交互输出语言跟随 init 时写入 `.polaris/config.yaml` 的 language
  const lang = await resolveProjectLanguage(projectPath);
  let targets = resolveUninstallTargets(options.targets);
  const keepData = Boolean(options.keepData);
  const dryRun = Boolean(options.dryRun);
  const json = Boolean(options.json);
  const log: (message: string) => void = json
    ? () => {}
    : (message: string) => console.log(message);

  // 项目未 init（缺 .polaris/config.yaml）时没有项目级资产可卸载：默认的 assets 扫描
  // 只会得到「没有可卸载的内容」，刚全局装完、想整体移除的用户会被挡在门外。
  // 用户未显式指定 --targets 时自动转为 program 层（卸 ~/.polaris + 全局 npm 包）；
  // 显式传了 --targets 则尊重用户选择，扫空就照实说。
  const initialized = await fileExists(getPolarisConfigPath(projectPath));
  if (!initialized && options.targets === undefined && !targets.includes('program')) {
    targets = ['program'];
    log(`\n  ${yellow('!')}  ${t(lang, 'uninstallNotInitFallback')}\n`);
  }

  const plan = await buildRemovalPlan(projectPath, targets, keepData);
  const nothingToRemove =
    plan.items.length === 0 && plan.hooksRemovals.length === 0 && plan.npmUninstalls.length === 0;

  // deps 层会卸载第三方，superpowers 属第三方但不自动删 → 提示手动
  const superpowersHint = targets.includes('deps');

  if (nothingToRemove) {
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
            npmUninstalled: [],
            nothingToRemove: true,
          } satisfies UninstallResult,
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
        npmUninstalled: [],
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
      npmUninstalled: [],
      nothingToRemove: true,
    };
  }

  if (!json) {
    printPlan(plan, projectPath, keepData, superpowersHint, lang);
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
            npmUninstalled: plan.npmUninstalls.map((c) => `${c.command} ${c.args.join(' ')}`),
            nothingToRemove: false,
          } satisfies UninstallResult,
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
      npmUninstalled: [],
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
        npmUninstalled: [],
        nothingToRemove: false,
      };
    }
    const answer = await confirm({ message: t(lang, 'uninstallConfirm'), default: false });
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
        npmUninstalled: [],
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

  // program 层：npm 全局卸载（失败不阻断，逐个报告）
  const npmUninstalled: string[] = [];
  for (const { command, args } of plan.npmUninstalls) {
    try {
      execFileSync(command, args, {
        stdio: json ? 'ignore' : 'inherit',
        shell: process.platform === 'win32',
      });
      npmUninstalled.push(`${command} ${args.join(' ')}`);
    } catch (err) {
      console.error(
        `    ${red('✗')} ${tf(lang, 'uninstallNpmFailed', {
          command: `${command} ${args.join(' ')}`,
          error: (err as Error).message,
        })}`,
      );
    }
  }

  // program 层卸载后复查：bin 若仍能被 PATH 解析（软链残留 / 卸载未生效），提示手动清理
  let residualBins: string[] = [];
  if (targets.includes('program')) {
    try {
      residualBins = findResolvableBins(PROGRAM_BIN_NAMES);
    } catch {
      residualBins = [];
    }
    if (!json) {
      for (const bin of residualBins) {
        console.error(`    ${yellow('!')} ${tf(lang, 'uninstallProgramResidual', { bin })}`);
      }
    }
  }

  const keptData = keepData
    ? KEEP_DATA_SUBDIRS.map((name) => path.join(projectPath, '.polaris', name))
    : [];

  const result: UninstallResult = {
    projectPath,
    targets,
    dryRun,
    removed,
    failed,
    keptData,
    removedHooks,
    removedGitignoreBlocks,
    npmUninstalled,
    residualBins,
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
  if (npmUninstalled.length > 0) {
    summaryParts.push(dim(tf(lang, 'uninstallSummaryNpm', { count: npmUninstalled.length })));
  }
  if (removedHooks > 0) {
    summaryParts.push(dim(tf(lang, 'uninstallSummaryHooks', { count: removedHooks })));
  }
  if (removedGitignoreBlocks > 0) {
    summaryParts.push(
      dim(tf(lang, 'uninstallSummaryGitignore', { count: removedGitignoreBlocks })),
    );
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

export async function uninstallCommand(
  projectPath: string,
  options: UninstallOptions = {},
): Promise<void> {
  await runUninstall(projectPath, options);
}
