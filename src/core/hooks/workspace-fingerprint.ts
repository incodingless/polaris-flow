/**
 * workspace-fingerprint：登记工作区状态，产出 verify 证据链用的 commit SHA 记法。
 *
 * 算法唯一出处（原 verify SKILL.md Step 2 的内联 shell 已退役）：
 * - head_sha   = `git rev-parse HEAD`；仓库无提交记录时为 `no-commit`
 * - dirty_count= `git status --porcelain` 行数（排除 `.polaris/`，与「是否干净」检查口径一致）
 * - fingerprint= sha256( `git diff HEAD` 输出 + 逐个未跟踪文件的 sha256 行 ) 前 12 位；
 *                未跟踪清单同样排除 `.polaris/`
 * - evidence_sha = 干净 → head_sha；脏 → `<head>+dirty:<fp>`；无提交 → `no-commit`
 */
import { createHash } from 'crypto';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';

import { fileExists } from '../../utils/file-system.js';

export type WorkspaceFingerprintPayload = {
  repo_root: string;
  head_sha: string;
  dirty_count: number;
  /** 12 位十六进制指纹；干净或无提交时为 null */
  worktree_fingerprint: string | null;
  evidence_sha: string;
};

export type WorkspaceFingerprintResult = {
  exitCode: number;
  payload?: WorkspaceFingerprintPayload;
  message?: string;
};

/** 执行 git 命令，返回 stdout；失败时抛出带 stderr 的错误 */
function git(repoRoot: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['-C', repoRoot, ...args],
      { maxBuffer: 32 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`${stderr || err.message}`.trim()));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * 计算工作区指纹。
 */
export async function runWorkspaceFingerprint(
  repoRoot: string,
): Promise<WorkspaceFingerprintResult> {
  if (!repoRoot || !(await fileExists(repoRoot))) {
    return { exitCode: 2, message: `repo_root 不存在或路径为空: ${repoRoot || '<empty>'}` };
  }

  let headSha: string;
  try {
    headSha = (await git(repoRoot, ['rev-parse', 'HEAD'])).trim();
  } catch (err) {
    const msg = String((err as Error).message ?? err);
    if (/not a git repository/i.test(msg)) {
      return { exitCode: 1, message: `不是 git 仓库: ${repoRoot}` };
    }
    // 有仓库但无提交记录（ambiguous argument 'HEAD'）
    headSha = 'no-commit';
  }

  let dirtyCount: number;
  try {
    const status = await git(repoRoot, [
      '-c',
      'core.quotepath=false',
      'status',
      '--porcelain',
      '--',
      '.',
      ':(exclude).polaris',
    ]);
    dirtyCount = status.split('\n').filter((l) => l.trim().length > 0).length;
  } catch {
    dirtyCount = 0; // status 取不到时按干净处理，不阻断登记
  }

  let fingerprint: string | null = null;
  if (headSha !== 'no-commit' && dirtyCount > 0) {
    const parts: string[] = [];
    try {
      parts.push(await git(repoRoot, ['diff', 'HEAD']));
    } catch {
      parts.push('');
    }
    try {
      const others = await git(repoRoot, [
        '-c',
        'core.quotepath=false',
        'ls-files',
        '--others',
        '--exclude-standard',
        '--',
        '.',
        ':(exclude).polaris',
      ]);
      const files = others
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .sort();
      for (const rel of files) {
        try {
          const content = await fs.readFile(path.join(repoRoot, rel));
          parts.push(`${createHash('sha256').update(content).digest('hex')}  ${rel}\n`);
        } catch {
          // 列表与读取之间文件消失：跳过该文件，不中断指纹计算
        }
      }
    } catch {
      // 未跟踪清单取不到时只以 tracked diff 参与指纹
    }
    fingerprint = sha256Hex(parts.join('')).slice(0, 12);
  }

  const evidenceSha =
    headSha === 'no-commit'
      ? 'no-commit'
      : dirtyCount > 0 && fingerprint
        ? `${headSha}+dirty:${fingerprint}`
        : headSha;

  return {
    exitCode: 0,
    payload: {
      repo_root: repoRoot,
      head_sha: headSha,
      dirty_count: dirtyCount,
      worktree_fingerprint: fingerprint,
      evidence_sha: evidenceSha,
    },
  };
}
