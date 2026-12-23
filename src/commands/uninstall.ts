/**
 * `polaris uninstall` 命令：卸载 Polaris 框架（全局程序本体）。
 *
 * 项目退出 Polaris 支持（项目内 assets/deps 的移除）归 `polaris remove` 命令；
 * 本命令面向「不再使用 Polaris」的用户，负责收走全局落盘：
 * - `~/.polaris`（含全局项目注册表 projects.json、polaris.yaml、用户级 CLI prefix cli/）
 * - 系统级共享目录 `/usr/local/share/polaris`（sudo 安装的离线组件；存在才清）
 * - npm 全局 polaris-flow（必卸）；OpenSpec / CodeGraph / Superpowers 等伴随安装的
 *   全局软件**经用户确认才连带卸载**（默认保留）
 *
 * **root 门禁**：卸载第一步即校验当前用户 —— sudo 安装的产物属主是 root，npm 全局
 * prefix 与系统级共享目录也可能只有 root 能清，普通用户必然卸载不干净。非 root 直接
 * 提示并退出（含 --dry-run），指引 `sudo polaris uninstall` 重新运行。Windows 无 root
 * 概念，跳过校验。sudo 下 `~/.polaris` 按 SUDO_USER 解析回真实用户的家目录（见
 * `getPolarisHomeDir`），删的是用户的 `.polaris` 而非 root 的。
 *
 * 卸载前读取注册表 `~/.polaris/projects.json`，checkbox 多选（可不选）已注册项目，
 * 选中的项目逐个执行 assets + deps 移除（复用 remove.ts 的 runRemove）——先清项目、
 * 再卸全局包与全局软件、最后删 `~/.polaris`（npm 卸载必须在删目录之前：openspec /
 * codegraph 可能装在 `~/.polaris/cli` 候选 prefix，先删目录会使 `--prefix` 卸载扑空）。
 *
 * 必须交互执行（伴随软件询问 + 项目多选 + 总确认），不提供 --yes；非 TTY 直接报错退出。
 * --dry-run 只列出计划与选中项目的移除清单，不实际删除（root 门禁同样生效）。
 */
import { execFileSync } from 'child_process';
import { rm } from 'fs/promises';

import { checkbox, confirm } from '@inquirer/prompts';

import { runRemove } from './remove.js';
import { listProjects } from '../core/runtime/managed-projects.js';
import { getPolarisHomeDir, getSystemPolarisDir } from '../core/assets/polaris-paths.js';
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
import { fileExists } from '../utils/file-system.js';
import { bold, dim, green, yellow, red, cyan } from '../utils/color.js';
import { resolveProjectLanguage, t, tf } from './i18n/index.js';
import type { Languages } from '../core/config/polaris-project-config.js';

const OPENSPEC_PACKAGE = dependencyPackageName(requireDependency('openspec'));

export type UninstallOptions = {
  /** 只列出将删除的路径与 npm 卸载命令，不实际删除 */
  dryRun?: boolean;
};

/** 框架本体全局包（polaris uninstall 必卸；bin 名用于反推实际安装 prefix） */
const POLARIS_PROGRAM_PACKAGE: GlobalPackageSpec = {
  pkg: PACKAGE_NAME,
  bins: ['polaris', 'polaris-flow'],
};

/** 伴随安装的全局软件（npm 全局包部分）：经用户确认才连带卸载 */
const COMPANION_PROGRAM_PACKAGES: GlobalPackageSpec[] = [
  { pkg: OPENSPEC_PACKAGE, bins: ['openspec'] },
  { pkg: CODEGRAPH_PACKAGE, bins: ['codegraph'] },
];

/** 伴随软件里的 superpowers：非 npm 包，走 skills CLI 的官方卸载入口 */
const SUPERPOWERS_SKILL_REF = 'obra/superpowers';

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

/**
 * program 层卸载计划：按实际安装位置探测（bin 软链反推 / 候选 prefix / pnpm 全局 root），
 * 哪个 prefix 里有包就卸哪个 —— 当前 PATH 上的 npm 与实际安装环境可能不是同一个 node，
 * 直接 `npm uninstall -g` 会卸错地方，终端里的 polaris / openspec / codegraph 命令因此残留。
 * `npm link` 式软链入口（含包更名后的历史链接）npm uninstall 够不着，单独产出路径清理项。
 * 探测全部落空（yarn/bun 安装、Windows `.cmd` shim 等）才回落旧的「当前包管理器」行为。
 * 探测范围由入参 packages 决定：仅框架本体，或本体 + 用户确认连带卸载的伴随软件。
 */
function buildProgramUninstalls(packages: GlobalPackageSpec[]): {
  npmUninstalls: { command: string; args: string[] }[];
  linkRemovals: { moduleLink: string; binShims: string[] }[];
} {
  const located = locateGlobalPackageRemovals(packages);
  if (located.uninstalls.length > 0 || located.linkRemovals.length > 0) {
    return {
      npmUninstalls: located.uninstalls.map(({ command, args }) => ({ command, args })),
      linkRemovals: located.linkRemovals,
    };
  }
  const pm = detectPackageManager();
  return {
    npmUninstalls: packages.map(({ pkg }) => buildGlobalUninstallInvocation(pm, pkg)),
    linkRemovals: [],
  };
}

/** 冒号随语言走：zh 用全角，en 用半角 */
function colon(lang: Languages): string {
  return lang === 'zh' ? '：' : ':';
}

/** 当前进程是否以 root 运行（Windows 无 getuid，恒为 false） */
export function isRunningAsRoot(): boolean {
  return process.getuid?.() === 0;
}

/** 程序层卸载计划的形状（executeFrameworkUninstall 入参） */
export type ProgramUninstallPlan = {
  npmUninstalls: { command: string; args: string[] }[];
  linkRemovals: { moduleLink: string; binShims: string[] }[];
};

/**
 * 执行框架卸载：先清选中项目（assets + deps），再卸 npm 全局包与 superpowers，
 * 最后删 `~/.polaris` 与系统级共享目录。
 * 顺序不能倒：openspec / codegraph 可能装在 `~/.polaris/cli` 候选 prefix，
 * 先删目录会使按 prefix 的 npm 卸载扑空。
 */
async function executeFrameworkUninstall(
  selectedProjects: string[],
  program: ProgramUninstallPlan,
  binNames: string[],
  uninstallSuperpowers: boolean,
  lang: Languages,
): Promise<void> {
  // 1. 选中项目：assets + deps（多选即确认，失败不阻断后续项目与框架卸载）
  for (const projectPath of selectedProjects) {
    await runRemove(projectPath, { targets: ['assets', 'deps'], yes: true });
  }

  // 2. npm 全局卸载（失败逐个报告，不阻断）
  const npmUninstalled: string[] = [];
  for (const { command, args } of program.npmUninstalls) {
    try {
      execFileSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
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

  // 2.1 superpowers：非 npm 包，走 skills CLI 官方卸载入口（失败给手动指引，不阻断）
  if (uninstallSuperpowers) {
    const command = getNodeToolExecutable('npx');
    const args = ['skills', 'remove', SUPERPOWERS_SKILL_REF];
    try {
      execFileSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
    } catch (err) {
      console.error(
        `    ${red('✗')} ${tf(lang, 'uninstallNpmFailed', {
          command: `${command} ${args.join(' ')}`,
          error: (err as Error).message,
        })}`,
      );
      console.error(`    ${yellow('!')} ${t(lang, 'uninstallKeptSuperpowers')}`);
    }
  }

  // 3. 删 ~/.polaris（注册表 projects.json 随之消失）与系统级共享目录；失败不阻断（可能有 root 属主残留）
  const removalTargets = [getPolarisHomeDir()];
  const systemDir = getSystemPolarisDir();
  if (systemDir && (await fileExists(systemDir))) {
    removalTargets.push(systemDir);
  }
  for (const targetPath of removalTargets) {
    try {
      await rm(targetPath, { recursive: true, force: true });
    } catch (err) {
      console.error(
        `    ${red('✗')} ${tf(lang, 'uninstallRemoveFailed', {
          path: targetPath,
          error: (err as Error).message,
        })}`,
      );
      console.error(`    ${yellow('!')} ${t(lang, 'uninstallRootOwnerHint')}`);
    }
  }

  // 4. 复查：bin 若仍能被 PATH 解析（软链残留 / 卸载未生效），提示手动清理；
  //    仅复查本次决定卸载的包（保留的伴随软件不误报）
  let residualBins: string[];
  try {
    residualBins = findResolvableBins(binNames);
  } catch {
    residualBins = [];
  }
  for (const bin of residualBins) {
    console.error(`    ${yellow('!')} ${tf(lang, 'uninstallProgramResidual', { bin })}`);
  }

  console.log(`\n  ${green('✓')} ${bold(t(lang, 'uninstallComplete'))}`);
  const summaryParts: string[] = [];
  if (selectedProjects.length > 0) {
    summaryParts.push(
      dim(tf(lang, 'uninstallSummaryProjects', { count: selectedProjects.length })),
    );
  }
  if (npmUninstalled.length > 0) {
    summaryParts.push(dim(tf(lang, 'uninstallSummaryNpm', { count: npmUninstalled.length })));
  }
  if (summaryParts.length > 0) {
    console.log(`    ${summaryParts.join(' · ')}`);
  }
  console.log('');
}

export async function uninstallCommand(options: UninstallOptions = {}): Promise<void> {
  const dryRun = Boolean(options.dryRun);
  // 交互输出语言跟随当前项目（如有）`.polaris/config.yaml` 的 language
  const lang = await resolveProjectLanguage(process.cwd());

  // 第一步 root 门禁：sudo 安装的产物属主 root，npm 全局 prefix 与系统级共享目录普通
  // 用户删不干净；非 root（含 dry-run）直接退出并指引 sudo 重跑。Windows 无 root 概念，跳过。
  if (process.platform !== 'win32' && !isRunningAsRoot()) {
    console.error(`\n  ${red('✗')} ${t(lang, 'uninstallRequireRoot')}`);
    console.error(`\n  ${bold(t(lang, 'uninstallSudoRerun'))}\n`);
    process.exitCode = 1;
    return;
  }

  // 框架卸载必须交互（项目多选 + 总确认），不提供 --yes 兜底
  if (!process.stdin.isTTY) {
    console.error(`\n  ${red(t(lang, 'uninstallFrameworkNonInteractive'))}\n`);
    process.exitCode = 1;
    return;
  }

  // 伴随全局软件（OpenSpec / Superpowers / CodeGraph）默认保留，用户选择「是」才连带卸载
  const uninstallCompanions = await confirm({
    message: t(lang, 'uninstallAskCompanions'),
    default: false,
  });

  const packages = uninstallCompanions
    ? [POLARIS_PROGRAM_PACKAGE, ...COMPANION_PROGRAM_PACKAGES]
    : [POLARIS_PROGRAM_PACKAGE];
  const binNames = packages.flatMap((entry) => entry.bins);
  const program = buildProgramUninstalls(packages);

  console.log(`\n  ${bold(t(lang, 'uninstallFrameworkTitle'))}\n`);

  // program 层计划：~/.polaris + 系统级共享目录 + npm link 式软链入口 + npm 卸载命令
  console.log(`  ${bold(`${t(lang, 'uninstallWillRemove')}${colon(lang)}`)}`);
  console.log(`    ${yellow('•')} ${cyan(getPolarisHomeDir())}  ${dim('~/.polaris')}`);
  const systemDir = getSystemPolarisDir();
  if (systemDir && (await fileExists(systemDir))) {
    console.log(`    ${yellow('•')} ${cyan(systemDir)}  ${dim(t(lang, 'uninstallSystemDir'))}`);
  }
  for (const removal of program.linkRemovals) {
    console.log(`    ${yellow('•')} ${cyan(removal.moduleLink)}  ${dim('npm link')}`);
    for (const shim of removal.binShims) {
      console.log(`    ${yellow('•')} ${cyan(shim)}  ${dim('npm link bin')}`);
    }
  }
  console.log(`\n  ${bold(`${t(lang, 'uninstallWillRun')}${colon(lang)}`)}`);
  for (const { command, args } of program.npmUninstalls) {
    console.log(`    ${yellow('•')} ${command} ${args.join(' ')}`);
  }
  if (uninstallCompanions) {
    console.log(
      `    ${yellow('•')} ${getNodeToolExecutable('npx')} skills remove ${SUPERPOWERS_SKILL_REF}`,
    );
  }
  console.log('');

  // 未选择连带卸载时明确告知保留
  if (!uninstallCompanions) {
    console.log(`  ${dim(t(lang, 'uninstallCompanionsKept'))}\n`);
  }

  // 注册项目多选（可不选）：stale（目录不存在 / 已非 polaris 项目）的没有产物可清，不列出
  const registered = listProjects(process.cwd()).projects.filter((p) => !p.stale);
  let selectedProjects: string[] = [];
  if (registered.length > 0) {
    selectedProjects = await checkbox({
      message: t(lang, 'uninstallAskProjects'),
      choices: registered.map((p) => ({ name: `${p.name} (${p.path})`, value: p.path })),
      required: false,
    });
  } else {
    console.log(`  ${dim(t(lang, 'uninstallNoRegisteredProjects'))}\n`);
  }

  if (dryRun) {
    for (const projectPath of selectedProjects) {
      await runRemove(projectPath, { targets: ['assets', 'deps'], dryRun: true });
    }
    console.log(`  ${dim(t(lang, 'uninstallDryRunNote'))}\n`);
    return;
  }

  const answer = await confirm({ message: t(lang, 'uninstallConfirm'), default: false });
  if (!answer) {
    console.log(`\n  ${dim(t(lang, 'uninstallCancelled'))}\n`);
    return;
  }

  await executeFrameworkUninstall(selectedProjects, program, binNames, uninstallCompanions, lang);
}
