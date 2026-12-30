import { access, copyFile as fsCopyFile, mkdir, readdir, rm, stat } from 'fs/promises';
import type { Dirent } from 'fs';
import path from 'path';

/**
 * 判断路径是否存在。
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * 读取目录下的条目名称（不含 . 与 ..）。
 */
export async function readDir(dirPath: string): Promise<string[]> {
  return readdir(dirPath);
}

/**
 * 安全读取目录条目；目录不存在或不可读时返回空数组（不抛错）。
 */
export async function readDirSafe(dirPath: string): Promise<string[]> {
  try {
    return await readdir(dirPath);
  } catch {
    return [];
  }
}

/** 路径分隔符归一为 posix `/`（Windows 兼容，拼 URL 相对路径用） */
export function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}

/**
 * 递归创建目录。
 */
export async function ensureDir(dirPath: string): Promise<void> {
  if (await fileExists(dirPath)) {
    return;
  }
  await mkdir(dirPath, { recursive: true });
}

/**
 * 递归创建目录；失败时打日志并跳过（如无写权限），不抛错。
 */
export async function ensureDirSafe(dirPath: string): Promise<void> {
  try {
    await ensureDir(dirPath);
  } catch (err) {
    console.error(`    mkdir skipped (${dirPath}): ${(err as Error).message}`);
  }
}

/**
 * 复制文件，必要时创建目标目录。
 */
export async function copyFile(src: string, dest: string): Promise<void> {
  await ensureDir(path.dirname(dest));
  await fsCopyFile(src, dest);
}

/**
 * 目标不存在时复制源文件；源缺失或无写权限则打日志跳过，不抛错。
 */
export async function copyIfMissing(src: string, dest: string): Promise<void> {
  try {
    if (await fileExists(dest)) {
      return;
    }
    if (!(await fileExists(src))) {
      console.error(`    copy skipped, source not found: ${src}`);
      return;
    }
    await copyFile(src, dest);
  } catch (err) {
    console.error(`    copy skipped (${dest}): ${(err as Error).message}`);
  }
}

/**
 * 判断路径是否为目录；不存在或非目录返回 false。
 */
export async function isDirectory(dirPath: string): Promise<boolean> {
  try {
    return (await stat(dirPath)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * 递归列出目录下所有文件的相对路径（统一为 posix `/` 分隔符）。
 * 目录与指向目录的符号链接均递归下钻（断链、不可读层静默跳过，不中断整体）。
 * 根目录不存在时返回空数组。
 * @param rootDir 扫描根目录
 * @param relativeTo 相对路径基准，默认等于 rootDir
 * @param filter 可选：返回 false 跳过该文件（入参为相对 relativeTo 的 posix 路径）
 */
export async function walkFilesSafe(
  rootDir: string,
  relativeTo: string = rootDir,
  filter?: (relPath: string) => boolean,
): Promise<string[]> {
  if (!(await fileExists(rootDir))) {
    return [];
  }

  const results: string[] = [];

  async function walk(current: string): Promise<void> {
    let entries: Dirent[];
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      // 单层不可读（权限等）静默跳过，不让整棵树中断
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isSymbolicLink()) {
        // 指向目录的链接下钻；断链或指向文件时按文件后缀判定
        try {
          const st = await stat(fullPath);
          if (st.isDirectory()) {
            await walk(fullPath);
          } else if (st.isFile()) {
            pushFile(fullPath);
          }
        } catch {
          /* 断链忽略 */
        }
      } else {
        pushFile(fullPath);
      }
    }
  }

  function pushFile(fullPath: string): void {
    const rel = path.relative(relativeTo, fullPath).split(path.sep).join('/');
    if (!filter || filter(rel)) {
      results.push(rel);
    }
  }

  await walk(rootDir);
  return results;
}

/** 目录递归拷贝选项 */
export type CopyDirOptions = {
  /** 返回 false 表示跳过该文件；入参是相对源目录的 posix 路径（如 `archify/PROVENANCE.md` 的 `PROVENANCE.md`） */
  shouldCopy?: (relPath: string) => boolean;
};

/**
 * 递归将源目录内容拷贝到目标目录（目标不存在则创建）。
 * 源目录不存在时静默返回。
 */
export async function copyDirContents(
  srcDir: string,
  destDir: string,
  options: CopyDirOptions = {},
): Promise<void> {
  if (!(await fileExists(srcDir))) {
    return;
  }
  await ensureDir(destDir);
  await copyDirLevel(srcDir, destDir, '', options);
}

/**
 * 目录递归拷贝的单层实现，`relPrefix` 累积相对路径供 `shouldCopy` 判定。
 */
async function copyDirLevel(
  srcDir: string,
  destDir: string,
  relPrefix: string,
  options: CopyDirOptions,
): Promise<void> {
  const entries = await readdir(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      await copyDirLevel(srcPath, destPath, rel, options);
      continue;
    }
    if (options.shouldCopy && !options.shouldCopy(rel)) {
      continue;
    }
    await copyFile(srcPath, destPath);
  }
}

//---------------------------------
//       带 overwrite 的拷贝任务
//---------------------------------

/** 单条拷贝任务：目标路径 + 写出回调 */
export type CopyJob = {
  /** 用于日志的逻辑名 */
  label: string;
  type: 'file' | 'dir';
  src: string;
  dest: string;
  overwrite: boolean;
  write?: () => Promise<CopyResult>;
};

export type CopyResult = {
  job: CopyJob;
  result: 'copied' | 'skipped' | 'failed';
  error?: Error;
};

/**
 * 顺序执行拷贝任务。
 * overwrite=false 且目标已存在时计入 skipped，不调用 write。
 */
export async function runCopyJobs(
  jobs: CopyJob[],
): Promise<{ copied: number; skipped: number; results: CopyResult[] }> {
  const results: CopyResult[] = [];
  for (const job of jobs) {
    try {
      // 判断write方法是否存在
      if (job.write) {
        results.push(await job.write());
      } else {
        results.push(await runCopyJob(job));
      }
    } catch (err) {
      results.push({ job, result: 'failed', error: err as Error });
    }
  }
  return {
    copied: results.filter((r) => r.result === 'copied').length,
    skipped: results.filter((r) => r.result === 'skipped').length,
    results: results,
  };
}

export async function runCopyJob(job: CopyJob): Promise<CopyResult> {
  const existed = await fileExists(job.dest);
  if (existed && !job.overwrite) {
    return { job, result: 'skipped' };
  }
  if (existed) {
    if (job.type === 'dir') {
      await rm(job.dest, { recursive: true });
    } else {
      await rm(job.dest);
    }
  }
  if (job.type === 'dir') {
    await copyDirContents(job.src, job.dest);
  } else {
    await copyFile(job.src, job.dest);
  }
  return { job, result: 'copied' };
}

/** CopyStats 聚合类型（install 各安装器共用） */
export type CopyStatsSummary = {
  copied: number;
  skipped: number;
  files: string[];
};

/** 把 runCopyJobs 的结果聚合为 CopyStats（copied/skipped/落盘文件清单） */
export function toCopyStats(result: Awaited<ReturnType<typeof runCopyJobs>>): CopyStatsSummary {
  return {
    copied: result.copied,
    skipped: result.skipped,
    files: result.results.map((entry) => entry.job.dest),
  };
}
