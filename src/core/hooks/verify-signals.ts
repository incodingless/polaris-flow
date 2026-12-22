/**
 * verify-signals：verify Step 9 规模启发式的三项计数（唯一出处）。
 *
 * 原 SKILL.md 让 AI 手工「数 tasks.md 条数 / 数 specs capability 目录 / git diff --stat
 * 数文件」，三项全是「计数 + 阈值比较」，现收进脚本：
 * - tasks_count：tasks.md 顶层任务合计（复用 tasks-lint 的解析，含 Documentation Sync 组）
 * - spec_capabilities：specs/ 下含至少一个非空文件的 capability 子目录数；目录缺失 → 0
 * - changed_files：变更文件数。给 --base 时 = `git diff --name-only <base>...HEAD` ∪
 *   工作区改动（提交区间口径）；不给 = `git diff --name-only HEAD` ∪ 未跟踪（工作区口径，
 *   build 按约定不提交，未提交改动即全量 delta）
 */
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';

import { fileExists } from '../../utils/file-system.js';
import { runTasksReport } from './tasks-lint.js';

export type VerifySignalsPayload = {
  repo_root: string;
  tasks_count: number;
  tasks_unchecked: number;
  spec_capabilities: number;
  changed_files: number;
  changed_files_source: 'working_tree' | 'base_range';
  base_ref: string | null;
};

export type VerifySignalsResult = {
  exitCode: number;
  payload?: VerifySignalsPayload;
  message?: string;
};

export type VerifySignalsOptions = {
  repoRoot: string;
  /** tasks.md 绝对或相对路径（相对 repoRoot） */
  tasksPath: string;
  /** specs 目录（相对 repoRoot）；缺省 = tasks.md 同级 specs/ */
  specsDir?: string;
  /** 基线 ref（如 detailed-design / plan 头的 base-ref）；给了走提交区间口径 */
  baseRef?: string;
};

function git(repoRoot: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['-C', repoRoot, ...args],
      { maxBuffer: 32 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) reject(new Error(`${stderr || err.message}`.trim()));
        else resolve(stdout);
      },
    );
  });
}

/** specs/ 下含至少一个非空文件的 capability 子目录数 */
async function countSpecCapabilities(specsDir: string): Promise<number> {
  let entries;
  try {
    entries = await fs.readdir(specsDir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let count = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(specsDir, entry.name);
    if (await hasNonEmptyFile(dir)) count += 1;
  }
  return count;
}

async function hasNonEmptyFile(dir: string): Promise<boolean> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile()) {
      try {
        if ((await fs.stat(full)).size > 0) return true;
      } catch {
        // 读不到按空处理
      }
    } else if (entry.isDirectory() && (await hasNonEmptyFile(full))) {
      return true;
    }
  }
  return false;
}

/** 工作区口径：已跟踪改动 + 未跟踪文件的并集 */
async function changedFilesWorkingTree(repoRoot: string): Promise<string[]> {
  const files = new Set<string>();
  try {
    const diff = await git(repoRoot, ['-c', 'core.quotepath=false', 'diff', '--name-only', 'HEAD']);
    for (const line of diff.split('\n')) {
      if (line.trim()) files.add(line.trim());
    }
  } catch {
    // 无提交记录时 diff HEAD 失败：只有未跟踪文件
  }
  try {
    const others = await git(repoRoot, [
      '-c',
      'core.quotepath=false',
      'ls-files',
      '--others',
      '--exclude-standard',
    ]);
    for (const line of others.split('\n')) {
      if (line.trim()) files.add(line.trim());
    }
  } catch {
    // 未跟踪清单取不到时只算已跟踪改动
  }
  return [...files];
}

/** 提交区间口径：`<base>...HEAD` 改动 + 工作区改动的并集 */
async function changedFilesBaseRange(repoRoot: string, baseRef: string): Promise<string[]> {
  const files = new Set<string>();
  try {
    const diff = await git(repoRoot, [
      '-c',
      'core.quotepath=false',
      'diff',
      '--name-only',
      `${baseRef}...HEAD`,
    ]);
    for (const line of diff.split('\n')) {
      if (line.trim()) files.add(line.trim());
    }
  } catch {
    // base 无效时回退工作区口径（由调用方根据 message 提示）
  }
  for (const f of await changedFilesWorkingTree(repoRoot)) files.add(f);
  return [...files];
}

/**
 * 计算 verify Step 9 的三项规模信号。
 */
export async function runVerifySignals(
  options: VerifySignalsOptions,
): Promise<VerifySignalsResult> {
  const repoRoot = path.resolve(options.repoRoot || '.');
  if (!(await fileExists(repoRoot))) {
    return { exitCode: 2, message: `repo_root 不存在: ${options.repoRoot || '<empty>'}` };
  }
  if (!options.tasksPath) {
    return { exitCode: 2, message: '缺少 --tasks（tasks.md 路径）' };
  }

  const tasksAbs = path.resolve(repoRoot, options.tasksPath);
  const report = await runTasksReport(tasksAbs);
  if (!report.report) {
    return { exitCode: 1, message: report.message ?? `tasks.md 不可读: ${tasksAbs}` };
  }

  const specsDir = path.resolve(
    repoRoot,
    options.specsDir?.trim() || path.join(path.dirname(tasksAbs), 'specs'),
  );
  const specCapabilities = await countSpecCapabilities(specsDir);

  let changedFiles: string[];
  let source: VerifySignalsPayload['changed_files_source'];
  let baseRef: string | null = null;
  const base = options.baseRef?.trim();
  if (base) {
    changedFiles = await changedFilesBaseRange(repoRoot, base);
    source = 'base_range';
    baseRef = base;
  } else {
    changedFiles = await changedFilesWorkingTree(repoRoot);
    source = 'working_tree';
  }

  return {
    exitCode: 0,
    payload: {
      repo_root: repoRoot,
      tasks_count: report.report.top.total,
      tasks_unchecked: report.report.impl.unchecked_tasks,
      spec_capabilities: specCapabilities,
      changed_files: changedFiles.length,
      changed_files_source: source,
      base_ref: baseRef,
    },
  };
}
