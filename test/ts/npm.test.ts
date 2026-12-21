/**
 * `core/deps/npm.ts` 的 npm 子进程调用约定：
 * - Windows 上 npm 是 `.cmd`，不能直接 execFile，三处调用都必须经 shell 启动；
 * - `getLatestNpmVersion` 失败时要把 npm 的真实报错（E401 / E404 / 超时 / 子进程错误）
 *   回传给调用方，否则命令层只能说「registry 不可达」，网络、鉴权、404 无法区分。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getLatestNpmVersion,
  getNpmGlobalPrefix,
  getNpmPackageVersion,
} from '../../src/core/deps/npm.js';

const { execFileSyncMock } = vi.hoisted(() => ({ execFileSyncMock: vi.fn() }));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return { ...actual, execFileSync: execFileSyncMock };
});

type ExecOptions = { shell?: boolean; timeout?: number };

/** 取第 N 次调用（默认第 1 次）的 execFileSync 选项 */
function optionsOf(callIndex = 0): ExecOptions {
  const options = execFileSyncMock.mock.calls[callIndex]?.[2] as ExecOptions | undefined;
  return options ?? {};
}

/** 模拟 execFileSync 抛出的失败对象（与 Node 真实抛出的字段一致） */
function failWith(failure: Record<string, unknown>): never {
  throw Object.assign(new Error('Command failed'), failure);
}

const ORIGINAL_PLATFORM = process.platform;

/** 临时改写 process.platform（Node 上该属性可配置） */
function stubPlatform(value: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value, configurable: true });
}

beforeEach(() => {
  execFileSyncMock.mockReset();
  execFileSyncMock.mockReturnValue('0.18.0\n');
  stubPlatform('darwin');
});

afterEach(() => {
  stubPlatform(ORIGINAL_PLATFORM);
});

describe('npm.cmd 在 Windows 上必须经 shell 启动', () => {
  it('getLatestNpmVersion / getNpmPackageVersion / getNpmGlobalPrefix：win32 时 shell=true', async () => {
    stubPlatform('win32');

    await getLatestNpmVersion('polaris-flow');
    getNpmPackageVersion('polaris-flow');
    getNpmGlobalPrefix();

    expect(optionsOf(0).shell).toBe(true);
    expect(optionsOf(1).shell).toBe(true);
    expect(optionsOf(2).shell).toBe(true);
  });

  it('非 Windows 平台不加 shell（避免无谓的 shell 解析）', async () => {
    await getLatestNpmVersion('polaris-flow');

    expect(optionsOf(0).shell).toBe(false);
  });
});

describe('getLatestNpmVersion 失败原因回传', () => {
  it('成功时返回版本号且不触发 onError', async () => {
    const onError = vi.fn();

    await expect(getLatestNpmVersion('polaris-flow', undefined, onError)).resolves.toBe('0.18.0');
    expect(onError).not.toHaveBeenCalled();
  });

  it('npm 报 E401：回传 npm 的错误码行而非笼统的「不可达」', async () => {
    execFileSyncMock.mockImplementation(() =>
      failWith({
        status: 1,
        stderr: [
          'npm warn Unknown user config "always-auth"',
          'npm error code E401',
          'npm error Unable to authenticate, need: BASIC realm="Sonatype Nexus Repository Manager"',
          '',
        ].join('\n'),
      }),
    );
    const onError = vi.fn();

    await expect(getLatestNpmVersion('polaris-flow', undefined, onError)).resolves.toBeNull();
    expect(onError).toHaveBeenCalledWith('npm error code E401');
  });

  it('npm 报 E404：回传错误码行', async () => {
    execFileSyncMock.mockImplementation(() =>
      failWith({ status: 1, stderr: 'npm error code E404\nnpm error 404 Not Found\n' }),
    );
    const onError = vi.fn();

    await getLatestNpmVersion('polaris-flow', undefined, onError);

    expect(onError).toHaveBeenCalledWith('npm error code E404');
  });

  it('子进程超时（killed）：回传 timed out', async () => {
    execFileSyncMock.mockImplementation(() =>
      failWith({ killed: true, signal: 'SIGTERM', code: null, stderr: '' }),
    );
    const onError = vi.fn();

    await getLatestNpmVersion('polaris-flow', undefined, onError);

    expect(onError).toHaveBeenCalledWith('timed out');
  });

  it('子进程启动失败（如 EINVAL / ENOENT）：回传 code + message', async () => {
    execFileSyncMock.mockImplementation(() =>
      failWith({ code: 'ENOENT', message: 'spawnSync npm ENOENT' }),
    );
    const onError = vi.fn();

    await getLatestNpmVersion('polaris-flow', undefined, onError);

    expect(onError).toHaveBeenCalledWith('ENOENT: spawnSync npm ENOENT');
  });

  it('退出码 0 但输出不是版本号：回传 unexpected npm output', async () => {
    execFileSyncMock.mockReturnValue('npm warn something\n');
    const onError = vi.fn();

    await expect(getLatestNpmVersion('polaris-flow', undefined, onError)).resolves.toBeNull();

    expect(onError).toHaveBeenCalledWith('unexpected npm output: npm warn something');
  });

  it('未传 onError 时失败也只是返回 null（调用方按需订阅原因）', async () => {
    execFileSyncMock.mockImplementation(() =>
      failWith({ status: 1, stderr: 'npm error code E403\n' }),
    );

    await expect(getLatestNpmVersion('polaris-flow')).resolves.toBeNull();
  });
});
