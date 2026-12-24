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
import { checkbox, confirm } from '@inquirer/prompts';

import { runRemove } from './remove.js';
import { listProjects } from '../core/config/managed-projects.js';
import { isRunningAsRoot } from '../core/lifecycle/install/root-guard.js';
import { getPolarisHomeDir, getSystemPolarisDir } from '../core/config/polaris-paths.js';
import { PACKAGE_NAME } from '../core/lifecycle/version.js';
import { getNodeToolExecutable } from '../core/deps/npm.js';
import { CODEGRAPH_PACKAGE } from '../core/integrations/codegraph.js';
import { dependencyPackageName, requireDependency } from '../core/deps/registry.js';
import {
  buildProgramUninstalls,
  executeFrameworkUninstall,
  SUPERPOWERS_SKILL_REF,
  type FrameworkUninstallEvent,
  type GlobalPackageSpec,
} from '../core/lifecycle/uninstall.js';
import { fileExists } from '../utils/file-system.js';
import { bold, dim, green, yellow, red, cyan } from '../utils/color.js';
import { resolveProjectLanguage, t, tf } from './i18n/index.js';
import type { Languages } from '../core/config/project-config.js';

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

/** 冒号随语言走：zh 用全角，en 用半角 */
function colon(lang: Languages): string {
  return lang === 'zh' ? '：' : ':';
}

/** 渲染框架卸载过程中的非致命事件（core 返回结构化事件，文案与颜色在此层落地） */
function reportUninstallEvents(events: FrameworkUninstallEvent[], lang: Languages): void {
  for (const event of events) {
    switch (event.kind) {
      case 'npm-failed':
      case 'superpowers-failed':
        console.error(
          `    ${red('✗')} ${tf(lang, 'uninstallNpmFailed', {
            command: event.command,
            error: event.error,
          })}`,
        );
        if (event.kind === 'superpowers-failed') {
          console.error(`    ${yellow('!')} ${t(lang, 'uninstallKeptSuperpowers')}`);
        }
        break;
      case 'remove-failed':
        console.error(
          `    ${red('✗')} ${tf(lang, 'uninstallRemoveFailed', {
            path: event.path,
            error: event.error,
          })}`,
        );
        console.error(`    ${yellow('!')} ${t(lang, 'uninstallRootOwnerHint')}`);
        break;
      case 'residual-bin':
        console.error(
          `    ${yellow('!')} ${tf(lang, 'uninstallProgramResidual', { bin: event.bin })}`,
        );
        break;
    }
  }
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

  const result = await executeFrameworkUninstall({
    selectedProjects,
    program,
    binNames,
    uninstallSuperpowers: uninstallCompanions,
    removeProject: (projectPath: string) =>
      runRemove(projectPath, { targets: ['assets', 'deps'], yes: true }),
  });
  reportUninstallEvents(result.events, lang);

  console.log(`\n  ${green('✓')} ${bold(t(lang, 'uninstallComplete'))}`);
  const summaryParts: string[] = [];
  if (selectedProjects.length > 0) {
    summaryParts.push(
      dim(tf(lang, 'uninstallSummaryProjects', { count: selectedProjects.length })),
    );
  }
  if (result.npmUninstalled.length > 0) {
    summaryParts.push(
      dim(tf(lang, 'uninstallSummaryNpm', { count: result.npmUninstalled.length })),
    );
  }
  if (summaryParts.length > 0) {
    console.log(`    ${summaryParts.join(' · ')}`);
  }
  console.log('');
}
