/**
 * 项目根 `.gitignore` 的「取消忽略 Polaris 资产」托管块。
 *
 * 平台目录（如 `.trae/`）通常被项目的 `.gitignore` 整目录忽略。git 发现目录被忽略后不会进入该目录，
 * 目录内的 `.gitignore` 根本不会被读取 —— 取消忽略只能写在项目根 `.gitignore`：
 * 先重新纳入平台目录，再对其每个子目录做「放行目录 → 忽略全部内容 → 只放行 Polaris 与依赖技能的条目」，
 * 其它文件保持原有的忽略状态。
 *
 * 放行范围 = Polaris 自身（skills / commands / agents / rules）+ init 会落进平台目录的
 * 依赖技能：openspec（`skills/openspec-*`、`commands/openspec*` 与 `opsx-*`）与
 * superpowers（`skills/<name>/`，无公共前缀，按 `registry.ts` 的全量清单逐个列出）。
 *
 * 只在平台目录确实被忽略时才写托管块：平台目录没被忽略时写入 `<ctx>/*` 反而会新增忽略。
 * 仅 project 范围生效；global 范围装在用户目录下，不涉及仓库。
 */
import { execFileSync } from 'child_process';
import { realpathSync } from 'fs';
import path from 'path';
import { readFile, writeFile } from 'fs/promises';

import { getCommandLayout, type Platform } from '../platform/platforms.js';
import { POLARIS_COMMAND_PREFIX, POLARIS_PLUGIN_NAME } from '../config/polaris-constants.js';
import { SUPERPOWERS_SKILL_NAMES } from '../deps/registry.js';

/** 托管块首行标记前缀；其后是平台目录名，一个平台目录对应一个托管块 */
const BLOCK_START_PREFIX = '# >>> polaris-flow managed block: ';
/** 托管块末行标记前缀 */
const BLOCK_END_PREFIX = '# <<< polaris-flow managed block: ';

/** 同步结果。`parent-ignored` = 忽略规则来自仓库内的其它位置，项目根 `.gitignore` 无法覆盖 */
export type UnignoreSyncStatus =
  'applied' | 'updated' | 'unchanged' | 'not-ignored' | 'parent-ignored' | 'not-git';

export interface UnignoreSyncResult {
  status: UnignoreSyncStatus;
  /** 附加说明：`parent-ignored` 时的忽略来源；`not-ignored` 时是否顺带撤掉了旧托管块 */
  detail?: string;
}

/**
 * 生成某个平台目录的托管块内容（含首尾标记行，每行以 `\n` 结尾）。
 * @param platform 平台
 * @param agentFileNames Polaris agent 文件名（如 `openspec-artifact-review-agent.md`），只放行这些文件
 * @param ruleFileNames Polaris 规则文件名；为空则不生成 rules 相关行
 */
export function buildPolarisUnignoreBlock(
  platform: Platform,
  agentFileNames: string[],
  ruleFileNames: string[],
): string {
  const ctx = platform.contextDir;

  /** 平台目录下某个子目录的规则：放行子目录 → 忽略其下全部内容 → 只放行指定条目。
   *  必须先放行子目录：git 规定父目录被排除后子路径无法重新纳入，少了第一步后两步都不生效 */
  const section = (subDir: string, entries: string[]): string[] => {
    const dir = `${ctx}/${subDir}`;
    return [`!${dir}/`, `${dir}/*`, ...entries.map((entry) => `!${dir}/${entry}`)];
  };

  // skills：nested 布局是 <ctx>/skills/polaris/**，flat 布局是 <ctx>/skills/polaris-<family>-<skill>/**；
  // 依赖技能同样平铺在 skills 根（与布局无关）：openspec-<workflow>/ 与 superpowers 的无前缀技能目录
  const skills = section(platform.skillsDir, [
    `${POLARIS_PLUGIN_NAME}*`,
    'openspec-*',
    ...SUPERPOWERS_SKILL_NAMES,
  ]);

  // commands：flat 直接落在命令目录下并带 psfl- 前缀；其余两种布局都在 psfl/ 目录内。
  // openspec 命令两种形态都放行：nested 布局落 commands/openspec/，flat 落 openspec-*.md，
  // Trae / Cursor 落 opsx-*.md（模式不匹配时为惰性规则，无害）
  const commandEntry =
    getCommandLayout(platform) === 'flat'
      ? `${POLARIS_COMMAND_PREFIX}-*.md`
      : `${POLARIS_COMMAND_PREFIX}/`;
  const commands = section(platform.commandsDir, [commandEntry, 'openspec*', 'opsx-*']);

  // agents / rules：文件名没有统一前缀，逐个列出
  const agents = agentFileNames.length > 0 ? section(platform.agentsDir, agentFileNames) : [];
  const rules = ruleFileNames.length > 0 ? section(platform.rulesDir, ruleFileNames) : [];

  const lines = [
    `${BLOCK_START_PREFIX}${ctx} >>>`,
    `!${ctx}/`,
    `${ctx}/*`,
    ...skills,
    ...commands,
    ...agents,
    ...rules,
    `${BLOCK_END_PREFIX}${ctx} <<<`,
  ];
  return lines.map((line) => `${line}\n`).join('');
}

/**
 * 同步项目根 `.gitignore` 的托管块（幂等；规则变化时整块替换）。
 * @returns 同步结果；平台目录未被忽略时若存在旧托管块会一并移除
 */
export async function syncRootGitignoreUnignore(
  projectPath: string,
  platform: Platform,
  agentFileNames: string[],
  ruleFileNames: string[],
): Promise<UnignoreSyncResult> {
  const toplevel = gitOutput(projectPath, ['rev-parse', '--show-toplevel']);
  if (toplevel === undefined) {
    return { status: 'not-git' };
  }

  const ctx = platform.contextDir;
  // 探测目录内的一个占位路径而不是目录本身：目录本身会命中托管块里的 `!<ctx>/`（否定规则），
  // 退出码与「未被忽略」无法区分；占位路径在托管块写入前后都被肯定规则命中
  const rawSource = parseIgnoreSource(
    gitOutput(projectPath, ['check-ignore', '-v', '--', `${ctx}/${POLARIS_PLUGIN_NAME}-probe`]),
  );

  if (rawSource === undefined) {
    // 平台目录没被忽略：托管块里的 `<ctx>/*` 会反过来造成忽略，必须清掉
    const removed = await removePolarisUnignoreBlocks(projectPath, ctx);
    return {
      status: 'not-ignored',
      detail: removed > 0 ? 'stale block removed' : undefined,
    };
  }

  // 能被项目根 `.gitignore` 覆盖的来源只有三种：项目根 `.gitignore` 自身（同文件内后写的规则胜出）、
  // `.git/info/exclude` 与全局 excludes（优先级都低于根 `.gitignore`）。
  // 规则来自仓库内其它位置（如上级目录的 `.gitignore`）时无法覆盖
  const repoRoot = realpathSync(toplevel);
  const projectRoot = realpathSync(projectPath);
  // check-ignore 打印的来源路径相对仓库根（而非当前目录）
  const source = path.isAbsolute(rawSource) ? rawSource : path.resolve(repoRoot, rawSource);
  const overridable =
    source === path.join(projectRoot, '.gitignore') ||
    source === path.join(repoRoot, '.git', 'info', 'exclude') ||
    !source.startsWith(`${repoRoot}${path.sep}`);
  if (!overridable) {
    return { status: 'parent-ignored', detail: path.relative(projectRoot, source) };
  }

  const gitignorePath = path.join(projectPath, '.gitignore');
  const block = buildPolarisUnignoreBlock(platform, agentFileNames, ruleFileNames);
  const current = await readText(gitignorePath);
  const { start, end } = findBlock(current, ctx);

  let next: string;
  if (start === -1) {
    const separator = current.length === 0 || current.endsWith('\n\n') ? '' : '\n';
    next = `${ensureTrailingNewline(current)}${separator}${block}`;
  } else {
    // 只有起始标记、没有结束标记 = 托管块被手工改坏，从起始标记起整段重写
    const lineCount = current.split('\n').length;
    next = replaceLines(current, start, end >= start ? end + 1 : lineCount, block);
  }

  if (next === current) {
    return { status: 'unchanged' };
  }
  await writeFile(gitignorePath, next, 'utf-8');
  return { status: start === -1 ? 'applied' : 'updated' };
}

/**
 * 移除项目根 `.gitignore` 里 polaris-flow 的托管块。
 * @param onlyContextDir 只移除该平台目录的托管块；省略则移除全部
 * @returns 移除的托管块数量
 */
export async function removePolarisUnignoreBlocks(
  projectPath: string,
  onlyContextDir?: string,
): Promise<number> {
  const gitignorePath = path.join(projectPath, '.gitignore');
  let current: string;
  try {
    current = await readFile(gitignorePath, 'utf-8');
  } catch {
    return 0;
  }

  let removed = 0;
  const lines = current.split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i] ?? '';
    if (!line.startsWith(BLOCK_START_PREFIX)) continue;
    const ctx = line.slice(BLOCK_START_PREFIX.length, -4);
    if (onlyContextDir !== undefined && ctx !== onlyContextDir) continue;

    let end = i + 1;
    while (end < lines.length && !(lines[end] ?? '').startsWith(BLOCK_END_PREFIX)) end += 1;
    if (end >= lines.length) continue;

    lines.splice(i, end - i + 1);
    removed += 1;
    // 托管块前由 polaris-flow 留下的空分隔行一并去掉，避免留下连续空行
    if ((lines[i - 1] ?? 'x') === '' && (i - 2 < 0 || (lines[i - 2] ?? 'x') === '')) {
      lines.splice(i - 1, 1);
    }
  }

  if (removed === 0) return 0;
  await writeFile(gitignorePath, lines.join('\n'), 'utf-8');
  return removed;
}

/** 在目录下执行 git 命令并返回去除首尾空白后的输出；git 失败（含非仓库）返回 undefined */
function gitOutput(projectPath: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', ['-C', projectPath, ...args], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * 解析 `git check-ignore -v` 的输出，返回忽略来源文件。
 * 输出形如 `<source>:<linenum>:<pattern>\t<pathname>`；路径里可能含冒号（Windows 盘符），按制表符先切开。
 */
function parseIgnoreSource(output: string | undefined): string | undefined {
  const meta = output?.split('\t')[0];
  const match = meta?.match(/^(.*):\d+:.*$/);
  return match?.[1] || undefined;
}

/** 定位某个平台目录托管块的起止行号（含）；不存在返回 `start: -1` */
function findBlock(content: string, ctx: string): { start: number; end: number } {
  const lines = content.split('\n');
  const start = lines.indexOf(`${BLOCK_START_PREFIX}${ctx} >>>`);
  if (start === -1) return { start: -1, end: -1 };
  return { start, end: lines.indexOf(`${BLOCK_END_PREFIX}${ctx} <<<`, start) };
}

/** 替换 `[from, to)` 行区间 */
function replaceLines(content: string, from: number, to: number, replacement: string): string {
  const lines = content.split('\n');
  const next = replacement.endsWith('\n') ? replacement.slice(0, -1).split('\n') : [replacement];
  lines.splice(from, to - from, ...next);
  return lines.join('\n');
}

async function readText(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf-8');
  } catch {
    return '';
  }
}

function ensureTrailingNewline(content: string): string {
  return content.length === 0 || content.endsWith('\n') ? content : `${content}\n`;
}
