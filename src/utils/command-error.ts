/**
 * 子进程/命令失败时的错误文本清理与打印（零业务语义的通用工具）。
 * 供 OpenSpec、Superpowers 等安装路径复用。
 */
const ESC = String.fromCharCode(27);
const ANSI_ESCAPE_PATTERN = new RegExp(`${ESC}\\[[0-9;?]*[a-zA-Z]`, 'g');
const LOOSE_ESCAPE_PATTERN = new RegExp(`${ESC}\\[[^a-zA-Z\\r\\n]*`, 'g');

type CommandError = Error & {
  stderr?: Buffer | string;
  stdout?: Buffer | string;
  code?: string;
  killed?: boolean;
};

function streamToText(stream: Buffer | string | undefined): string {
  if (!stream) return '';
  return Buffer.isBuffer(stream) ? stream.toString() : stream;
}

function cleanCommandOutput(output: string): string {
  return output
    .replace(ANSI_ESCAPE_PATTERN, '')
    .replace(LOOSE_ESCAPE_PATTERN, '')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() && !/^(│|├|╮|╯|●|◇|◒|◐|◓|◑|■)/.test(line.trim()))
    .join('\n')
    .trim();
}

function formatCommandErrorDetails(error: unknown): string[] {
  const details: string[] = [];
  if (!error || typeof error !== 'object') {
    details.push('Unknown error occurred');
    return details;
  }

  const commandError = error as CommandError;

  for (const [label, stream] of [
    ['stderr', commandError.stderr],
    ['stdout', commandError.stdout],
  ] as const) {
    const cleaned = cleanCommandOutput(streamToText(stream));
    if (cleaned) {
      details.push(`${label}:\n${cleaned}`);
    }
  }

  if (details.length === 0) {
    const reason = commandError.killed
      ? 'Process was killed (likely timed out)'
      : commandError.code === 'ETIMEDOUT'
        ? 'Process timed out'
        : commandError.code === 'ENOENT'
          ? 'Command not found — check that the required CLI is installed and on PATH'
          : 'No error output captured';
    details.push(reason);
  }

  return details;
}

function printCommandErrorDetails(error: unknown, indent = '    '): void {
  for (const detail of formatCommandErrorDetails(error)) {
    console.error(`${indent}${detail.split('\n').join(`\n${indent}`)}`);
  }
}

/**
 * 从 `npm view` 等子进程失败里提炼一行可读原因。
 *
 * 优先取 npm 自己打印的错误码行（`E401` / `E404` / `ECONNREFUSED`…），其次是子进程层面的错误：
 * 超时、Windows 上 `.cmd` 未经 shell 启动的 `EINVAL`、PATH 上找不到 npm 的 `ENOENT`。
 * 没有这一行，调用方只能笼统地说「registry 不可达」，网络、鉴权、404 三类根因无法区分。
 */
export function describeNpmFailure(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return String(error);
  }
  const failure = error as {
    stderr?: string;
    code?: string | number | null;
    killed?: boolean;
    message?: string;
  };

  const codeLine = failure.stderr
    ?.split('\n')
    .map((line) => line.trim())
    .find((line) => /^npm error (code|reason)\b/.test(line));
  if (codeLine) {
    return codeLine;
  }
  if (failure.killed) {
    return 'timed out';
  }
  if (typeof failure.code === 'string') {
    return `${failure.code}: ${failure.message ?? ''}`.trim();
  }
  return failure.message ?? String(error);
}

export { printCommandErrorDetails, formatCommandErrorDetails };
