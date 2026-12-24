/**
 * 跨平台「用系统默认程序打开」工具：浏览器 URL 与文件管理器定位共用一套平台分派。
 * 打开失败不抛出、不阻断主流程（本地工具的锦上添花动作）。
 */
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/** 平台默认打开器：darwin→open；win32 浏览器走 `start`（cmd 内建，需 shell）、路径走 explorer；linux→xdg-open */
function platformOpen(kind: 'browser' | 'file'): { cmd: string; shell: boolean } {
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  if (kind === 'browser') {
    return { cmd: isMac ? 'open' : isWin ? 'start' : 'xdg-open', shell: isWin };
  }
  return { cmd: isMac ? 'open' : isWin ? 'explorer' : 'xdg-open', shell: false };
}

/** 用系统默认方式打开 URL（浏览器）；失败静默忽略（不阻断服务） */
export function openBrowser(url: string): void {
  const { cmd, shell } = platformOpen('browser');
  try {
    const child = spawn(cmd, [url], {
      stdio: 'ignore',
      detached: true,
      shell,
    });
    child.on('error', () => {
      /* 打不开浏览器不影响服务 */
    });
    child.unref();
  } catch {
    /* 同上 */
  }
}

/**
 * 用系统文件管理器打开路径；失败返回错误信息（不抛出）。
 * 授权边界（白名单校验）由调用方负责——本函数只做打开动作。
 */
export async function openPathInFileManager(
  targetPath: string,
): Promise<{ ok?: boolean; error?: string }> {
  const { cmd } = platformOpen('file');
  try {
    await execFileAsync(cmd, [targetPath]);
    return { ok: true };
  } catch (err) {
    return { error: `无法打开路径: ${(err as Error).message}` };
  }
}
