/**
 * 全局 npm 包「实际安装位置」的探测与卸载方案构造。
 *
 * ## 为什么不能直接 `npm uninstall -g`
 *
 * 终端里能解析到的 `npm` 与实际安装全局包的 node 环境**可能不是同一个**（典型：
 * 用户用 Homebrew node 装了包，当前 PATH 上的 npm 却来自别的 node 发行版）。
 * 全局卸载只作用于「当前 npm 的全局 prefix」，装在别的 prefix 里的包与它在
 * `<prefix>/bin` 下的命令软链都会原样留下 —— 终端里的 `polaris` / `openspec` /
 * `codegraph` 命令因此卸不掉。
 *
 * ## 探测顺序（每个包独立）
 *
 * 1. bin 软链反推（仅 unix）：PATH 上解析 bin →
 *    - full realpath 命中 `<prefix>/lib/node_modules/<pkg>/` 标准布局 → npm 通道 +
 *      `--prefix`；realpath 落在 pnpm 的 `.pnpm` 虚拟 store → pnpm 通道；
 *    - full realpath 匹配不上时看第一跳软链目标（`npm link` 式开发安装：全局模块
 *      目录本身是软链、指向源码仓库，full realpath 已不带 `node_modules` 标记）。
 *      此时全局入口是软链、且目录键可能与当前包名不一致（包更名后的历史链接），
 *      npm uninstall 按包名够不着它 → 产出「删软链 + 删 bin shim」的路径清理项，
 *      不交 npm 执行（对软链 `npm uninstall` 行为不可靠）。
 * 2. 已知候选 prefix：当前 npm 全局 prefix、Polaris 用户级 CLI prefix
 *    （`~/.polaris/cli`）下存在 `<pkg>` 模块目录 → npm 通道 + `--prefix`。
 * 3. pnpm 全局 root（`pnpm root -g`）下存在 `<pkg>` → pnpm 通道。
 *
 * 全部探测落空时返回空计划，调用方回落到旧行为（按当前包管理器卸载）。
 * Windows 的 `.cmd` shim 不是软链，跳过第 1 步，靠第 2/3 步与回落兜底。
 */

import { execFileSync } from 'child_process';
import { rm } from 'fs/promises';
import fs from 'fs';
import path from 'path';

import { getNodeToolExecutable, getNpmGlobalPrefix } from '../deps/npm.js';
import { buildPackageManagerCommand, detectPackageManager } from './update/self-update.js';
import {
  getPolarisHomeDir,
  getSystemPolarisDir,
  getUserCliPrefixDir,
} from '../config/polaris-paths.js';
import { fileExists } from '../../utils/file-system.js';

/** 一处全局包安装位置：npm 通道带 prefix，pnpm 通道用 pnpm 自己的全局目录 */
export type GlobalPackageLocation = {
  tool: 'npm' | 'pnpm';
  /** npm 通道的 `--prefix` 值；pnpm 通道不需要 */
  prefix?: string;
};

/** 一条可执行的全局卸载命令 */
export type GlobalPackageUninstall = GlobalPackageLocation & {
  /** 目标 npm 包名 */
  pkg: string;
  /** 可执行名（npm / pnpm / npm.cmd） */
  command: string;
  /** 参数（不含 command 本身） */
  args: string[];
  /** 人类可读的完整命令行（计划打印用） */
  display: string;
};

/** 一处 `npm link` 式软链入口的清理项：删软链本身 + 该 prefix/bin 下的命令软链 */
export type GlobalLinkRemoval = {
  /** 全局 node_modules 下的软链（如 `<prefix>/lib/node_modules/@scope/pkg`） */
  moduleLink: string;
  /** `<prefix>/bin` 下归属该软链的命令 shim（逐个校验过指向才删） */
  binShims: string[];
};

/** 一个包的探测结果：命令卸载项 + 软链清理项 */
export type GlobalPackageRemovalPlan = {
  uninstalls: GlobalPackageUninstall[];
  linkRemovals: GlobalLinkRemoval[];
};

/** 待探测的全局包声明：包名 + 该包提供的终端命令名（bin） */
export type GlobalPackageSpec = {
  pkg: string;
  bins: string[];
};

/** PATH 解析命令，返回可执行路径；解析不到返回 null */
function resolveOnPath(name: string): string | null {
  try {
    const output = execFileSync('sh', ['-c', 'command -v "$1"', 'sh', name], {
      encoding: 'utf-8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return output || null;
  } catch {
    return null;
  }
}

/**
 * 从路径里的最后一个 `node_modules/` 段提取包的目录键
 * （scoped 包取两段：`@scope/pkg`；普通包取一段）。
 */
function packageDirKeyAtNodeModules(target: string): string | null {
  const markerIndex = target.lastIndexOf('node_modules/');
  if (markerIndex < 0) return null;
  const segments = target.slice(markerIndex + 'node_modules/'.length).split('/');
  if (segments[0]?.startsWith('@')) {
    return segments.length >= 2 && segments[1] ? `${segments[0]}/${segments[1]}` : null;
  }
  return segments[0] || null;
}

/**
 * 从 bin 的路径反推全局安装位置（仅 unix，按字面路径匹配、不做 realpath）。
 * - 标准 npm 布局 `<prefix>/lib/node_modules/<pkg>/…` → npm 通道 + 该 prefix；
 * - pnpm 全局的文件真实落在 `…/.pnpm/…` 虚拟 store，npm `--prefix` 语义不适用 → pnpm 通道；
 * - 其余布局（bun 全局等）识别不了 → null，交给候选 prefix / 回落兜底。
 *
 * 导出仅为单测：真实探测统一走 `locateGlobalPackageRemovals`。
 */
export function locateFromBinRealPath(realPath: string, pkg: string): GlobalPackageLocation | null {
  // pnpm 全局 store：真实路径必经 `/.pnpm/`
  if (realPath.includes('/.pnpm/')) {
    return { tool: 'pnpm' };
  }
  // 要求 marker 后紧跟 `/`，避免误匹配 `polaris-flow-xxx` 这类同名前缀包
  const markerIndex = realPath.indexOf(`node_modules/${pkg}/`);
  if (markerIndex <= 0) return null;
  const base = realPath.slice(0, markerIndex);
  // 只认标准 npm unix 布局（`<prefix>/lib/node_modules/`），其余布局不强行反推
  if (!base.endsWith('lib/')) return null;
  const prefix = base.slice(0, -'lib/'.length).replace(/\/+$/, '');
  return prefix ? { tool: 'npm', prefix } : null;
}

/**
 * 从 bin 的第一跳软链目标判定全局入口形态（仅 unix，字面路径）。
 * - 全局模块目录是**软链**（`npm link` 式开发安装，含包更名后的历史链接）→ link 清理项：
 *   删软链本身 + 归属它的 bin shim，不交 npm 执行（对软链 `npm uninstall` 行为不可靠）；
 * - 全局模块目录是真实目录（目录键可能与声明包名不同，按目录键卸载）→ npm 通道；
 * - 第一跳目标不带 `node_modules` 标记 / 目录不存在 → null。
 */
function locateFirstHopEntry(
  firstHopTarget: string,
  pkg: string,
  binPath: string,
):
  | { kind: 'link'; removal: GlobalLinkRemoval }
  | { kind: 'npm'; prefix: string; pkgName: string }
  | null {
  const markerIndex = firstHopTarget.indexOf('node_modules/');
  if (markerIndex <= 0) return null;
  const base = firstHopTarget.slice(0, markerIndex);
  if (!base.endsWith('lib/')) return null;
  const prefix = base.slice(0, -'lib/'.length).replace(/\/+$/, '');
  if (!prefix) return null;

  const dirKey = packageDirKeyAtNodeModules(firstHopTarget);
  if (!dirKey) return null;
  const moduleLink = path.join(prefix, 'lib', 'node_modules', dirKey);

  let isSymlink: boolean;
  try {
    isSymlink = fs.lstatSync(moduleLink).isSymbolicLink();
  } catch {
    return null;
  }
  if (!isSymlink) {
    // 真实目录但目录键与声明包名不同（历史更名残留）：按目录键卸载才够得着
    return { kind: 'npm', prefix, pkgName: dirKey };
  }

  // bin shim 必须真实指向这个软链包才删，防止误删同名命令
  try {
    const shimLink = fs.readlinkSync(binPath);
    if (!shimLink || !path.resolve(path.dirname(binPath), shimLink).startsWith(`${moduleLink}/`)) {
      return null;
    }
  } catch {
    return null;
  }
  return { kind: 'link', removal: { moduleLink, binShims: [binPath] } };
}

/** pnpm 全局模块根目录（`pnpm root -g`）；pnpm 不可用返回 null */
function getPnpmGlobalRoot(): string | null {
  const onWindows = process.platform === 'win32';
  try {
    const output = execFileSync(onWindows ? 'pnpm.cmd' : 'pnpm', ['root', '-g'], {
      encoding: 'utf-8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
      shell: onWindows,
    }).trim();
    return output || null;
  } catch {
    return null;
  }
}

/** 某 npm prefix 下该包的模块目录（unix 是 `<prefix>/lib/node_modules`，Windows 是 `<prefix>/node_modules`） */
function npmModuleDir(prefix: string, pkg: string): string {
  if (process.platform === 'win32') {
    return path.join(prefix, 'node_modules', pkg);
  }
  return path.join(prefix, 'lib', 'node_modules', pkg);
}

/**
 * bin 入口的候选路径，按优先级：
 * 1. bin 的 full realpath —— 普通安装（软链直达真实包目录）在此命中；
 * 2. 第一跳软链目标按 bin 所在目录解析出的**字面路径** —— `npm link` 式开发安装专用：
 *    full realpath 会解回源码仓库、丢失 `node_modules` 标记，不能再对它 realpath。
 */
function binPathCandidates(binPath: string): { realPath?: string; firstHop?: string } {
  const result: { realPath?: string; firstHop?: string } = {};
  try {
    result.realPath = fs.realpathSync(binPath);
  } catch {
    // realpath 失败（如断链）则跳过该候选
  }
  try {
    const link = fs.readlinkSync(binPath);
    if (link) {
      result.firstHop = path.resolve(path.dirname(binPath), link);
    }
  } catch {
    // 非软链，没有第一跳候选
  }
  if (!result.realPath && !result.firstHop) {
    result.realPath = binPath;
  }
  return result;
}

/**
 * 逐包探测全局包的实际安装位置，构造卸载方案。
 *
 * 同一个包可能命中多处（如 `~/.polaris/cli` 与系统 prefix 各装一份），逐处生成一条
 * 卸载命令；同包同位置去重；同一软链入口的多个 bin shim 合并进同一条清理项。
 * 全部落空返回空计划（调用方回落旧行为）。
 */
export function locateGlobalPackageRemovals(
  packages: GlobalPackageSpec[],
): GlobalPackageRemovalPlan {
  const onWindows = process.platform === 'win32';
  const plan: GlobalPackageRemovalPlan = { uninstalls: [], linkRemovals: [] };
  const seen = new Set<string>();

  const pushUninstall = (pkg: string, location: GlobalPackageLocation): void => {
    const key = `uninstall::${pkg}::${location.tool}::${location.prefix ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);

    if (location.tool === 'pnpm') {
      const { command, args } = buildPackageManagerCommand('pnpm', 'uninstall', [pkg]);
      plan.uninstalls.push({
        pkg,
        tool: 'pnpm',
        command,
        args,
        display: `${command} ${args.join(' ')}`,
      });
      return;
    }
    const { command, args } = buildPackageManagerCommand('npm', 'uninstall', [
      '--prefix',
      location.prefix as string,
      pkg,
    ]);
    plan.uninstalls.push({
      pkg,
      tool: 'npm',
      prefix: location.prefix,
      command,
      args,
      display: `${command} ${args.join(' ')}`,
    });
  };

  const pushLinkRemoval = (removal: GlobalLinkRemoval): void => {
    const existing = plan.linkRemovals.find((entry) => entry.moduleLink === removal.moduleLink);
    if (existing) {
      for (const shim of removal.binShims) {
        if (!existing.binShims.includes(shim)) existing.binShims.push(shim);
      }
      return;
    }
    plan.linkRemovals.push(removal);
  };

  // pnpm 全局 root 与包无关，整个探测只查一次
  const pnpmRoot = getPnpmGlobalRoot();

  for (const { pkg, bins } of packages) {
    // 1) bin 软链反推（unix only）
    if (!onWindows) {
      for (const bin of bins) {
        const binPath = resolveOnPath(bin);
        if (!binPath) continue;
        const candidates = binPathCandidates(binPath);
        // 1a. full realpath：普通安装
        if (candidates.realPath) {
          const location = locateFromBinRealPath(candidates.realPath, pkg);
          if (location) {
            pushUninstall(pkg, location);
            continue;
          }
        }
        // 1b. 第一跳软链目标：npm link 式开发安装（含包更名后的历史链接）
        if (candidates.firstHop) {
          const entry = locateFirstHopEntry(candidates.firstHop, pkg, binPath);
          if (entry?.kind === 'link') {
            pushLinkRemoval(entry.removal);
          } else if (entry?.kind === 'npm') {
            pushUninstall(entry.pkgName, { tool: 'npm', prefix: entry.prefix });
          }
        }
      }
    }

    // 2) 已知候选 prefix：当前 npm 全局 prefix + Polaris 用户级 CLI prefix
    for (const prefix of [getNpmGlobalPrefix(), getUserCliPrefixDir()]) {
      if (!prefix) continue;
      if (fs.existsSync(npmModuleDir(prefix, pkg))) {
        pushUninstall(pkg, { tool: 'npm', prefix });
      }
    }

    // 3) pnpm 全局 root
    if (pnpmRoot && fs.existsSync(path.join(pnpmRoot, pkg))) {
      pushUninstall(pkg, { tool: 'pnpm' });
    }
  }

  return plan;
}

/**
 * 卸载后复查：这些 bin 名里哪些仍能被 PATH 解析。
 * 用于提示「软链残留 / 卸载未生效」，不做任何删除动作。
 */
export function findResolvableBins(bins: string[]): string[] {
  return bins.filter((bin) => resolveOnPath(bin) !== null);
}

/** 伴随安装的 superpowers 技能：非 npm 包，走 skills CLI 的官方卸载入口 */
export const SUPERPOWERS_SKILL_REF = 'obra/superpowers';

/** program 层卸载计划：npm 卸载命令 + `npm link` 式软链清理项 */
export type ProgramUninstallPlan = {
  npmUninstalls: { command: string; args: string[] }[];
  linkRemovals: GlobalLinkRemoval[];
};

/** 框架卸载过程中的单条非致命事件，命令层负责渲染文案（core 不依赖 i18n 与颜色） */
export type FrameworkUninstallEvent =
  | { kind: 'npm-failed'; command: string; error: string }
  | { kind: 'superpowers-failed'; command: string; error: string }
  | { kind: 'remove-failed'; path: string; error: string }
  | { kind: 'residual-bin'; bin: string };

/** 框架卸载执行结果 */
export type FrameworkUninstallResult = {
  /** 成功执行的 npm 卸载命令行（供汇总计数） */
  npmUninstalled: string[];
  events: FrameworkUninstallEvent[];
};

/**
 * 构造 program 层卸载计划：按实际安装位置探测（bin 软链反推 / 候选 prefix / pnpm 全局
 * root），哪个 prefix 里有包就卸哪个 —— 当前 PATH 上的 npm 与实际安装环境可能不是同一个
 * node，直接 `npm uninstall -g` 会卸错地方，终端里的 polaris / openspec / codegraph
 * 命令因此残留。探测全部落空（yarn/bun 安装、Windows `.cmd` shim 等）才回落到
 * 「按当前包管理器卸载」的旧行为。
 * 探测范围由入参 packages 决定：仅框架本体，或本体 + 用户确认连带卸载的伴随软件。
 */
export function buildProgramUninstalls(packages: GlobalPackageSpec[]): ProgramUninstallPlan {
  const located = locateGlobalPackageRemovals(packages);
  if (located.uninstalls.length > 0 || located.linkRemovals.length > 0) {
    return {
      npmUninstalls: located.uninstalls.map(({ command, args }) => ({ command, args })),
      linkRemovals: located.linkRemovals,
    };
  }
  const pm = detectPackageManager();
  return {
    npmUninstalls: packages.map(({ pkg }) => buildPackageManagerCommand(pm, 'uninstall', [pkg])),
    linkRemovals: [],
  };
}

/**
 * 执行框架卸载：先清选中项目（经 removeProject 回调注入，core 不反向依赖 commands 层的
 * runRemove），再卸 npm 全局包与 superpowers，最后删 `~/.polaris` 与系统级共享目录。
 * 顺序不能倒：openspec / codegraph 可能装在 `~/.polaris/cli` 候选 prefix，先删目录会使
 * 按 prefix 的 npm 卸载扑空。失败逐条记入 events（不中断），命令层负责渲染。
 */
export async function executeFrameworkUninstall(params: {
  selectedProjects: string[];
  program: ProgramUninstallPlan;
  binNames: string[];
  uninstallSuperpowers: boolean;
  /** 单个项目的 assets + deps 清理入口（命令层注入；返回值不消费） */
  removeProject: (projectPath: string) => Promise<unknown>;
}): Promise<FrameworkUninstallResult> {
  const { selectedProjects, program, binNames, uninstallSuperpowers, removeProject } = params;
  const events: FrameworkUninstallEvent[] = [];

  // 1. 选中项目：assets + deps（多选即确认；runRemove 自吞单项目错误，不阻断后续）
  for (const projectPath of selectedProjects) {
    await removeProject(projectPath);
  }

  // 2. npm 全局卸载（失败逐个记录，不阻断）
  const npmUninstalled: string[] = [];
  for (const { command, args } of program.npmUninstalls) {
    try {
      execFileSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
      npmUninstalled.push(`${command} ${args.join(' ')}`);
    } catch (err) {
      events.push({
        kind: 'npm-failed',
        command: `${command} ${args.join(' ')}`,
        error: (err as Error).message,
      });
    }
  }

  // 2.1 superpowers：非 npm 包，走 skills CLI 官方卸载入口（失败给手动指引，不阻断）
  if (uninstallSuperpowers) {
    const command = getNodeToolExecutable('npx');
    // 与安装侧（integrations/superpowers.ts）同构：`--yes` 给 npx——跳过
    // "Ok to proceed? (y)" 确认（sudo 下 HOME=/root 无 npx 缓存，缺它会挂死）；
    // `-g` 对称安装侧的 `skills add -g`——remove 缺省从 cwd 项目 scope 找技能，
    // 全局卸载必须声明 global 才能删到 home 下平台目录里的技能；末尾 `-y`
    // 给 skills CLI——跳过删除确认（skills remove --help: "Skip confirmation prompts"）。
    // timeout 与安装侧同值：npx 首次运行需下载 skills 包本体，无超时会无限等待。
    const args = ['--yes', 'skills', 'remove', SUPERPOWERS_SKILL_REF, '-g', '-y'];
    try {
      execFileSync(command, args, {
        stdio: 'inherit',
        timeout: 300_000,
        shell: process.platform === 'win32',
      });
    } catch (err) {
      events.push({
        kind: 'superpowers-failed',
        command: `${command} ${args.join(' ')}`,
        error: (err as Error).message,
      });
    }
  }

  // 3. 删 ~/.polaris（注册表 projects.json 随之消失）与系统级共享目录（存在才清）
  const removalTargets = [getPolarisHomeDir()];
  const systemDir = getSystemPolarisDir();
  if (systemDir && (await fileExists(systemDir))) {
    removalTargets.push(systemDir);
  }
  for (const targetPath of removalTargets) {
    try {
      await rm(targetPath, { recursive: true, force: true });
    } catch (err) {
      events.push({
        kind: 'remove-failed',
        path: targetPath,
        error: (err as Error).message,
      });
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
    events.push({ kind: 'residual-bin', bin });
  }

  return { npmUninstalled, events };
}
