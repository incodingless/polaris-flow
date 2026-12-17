/**
 * uninstall 删除失败场景的单测：部分失败时的结果与输出口径。
 *
 * 场景：.polaris 内有属主不可写的子目录（chmod 0500 模拟 root 属主的 EACCES），
 * 删除应逐项记录失败而不是中断，结果 `failed` 含待删路径、`removed` 为空，
 * 非交互/JSON 模式下 stderr 给出 root 属主手动清理提示。
 *
 * Windows 上 chmod 权限位不可靠，跳过。
 */
import { chmod, mkdir, rm, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { runUninstall } from '../../src/commands/uninstall.js';

const created: string[] = [];

beforeAll(async () => {
  await loadI18n();
});

afterAll(async () => {
  for (const dir of created.splice(0).reverse()) {
    // 测试目录里可能残留 chmod 0500 的子目录，先放开权限再清
    await chmod(path.join(dir, '.polaris', 'locked'), 0o700).catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
});

describe.skipIf(process.platform === 'win32')('uninstall 部分失败呈现', () => {
  it('删除遇 EACCES → failed 记录待删路径、removed 为空，并提示 root 属主清理', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-uninst-fail-'));
    created.push(dir);
    // 模拟已 init 的项目 + .polaris 内一个不可写的子目录（模拟 root 属主）
    await mkdir(path.join(dir, '.polaris', 'locked'), { recursive: true });
    await writeFile(path.join(dir, '.polaris', 'locked', 'file.txt'), 'x', 'utf-8');
    await chmod(path.join(dir, '.polaris', 'locked'), 0o500);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // 显式 targets=assets：不写 config.yaml（未 init）会触发回退把 targets 转成
      // program 层，测试目录的 .polaris 不在删除清单里，EACCES 场景无从发生
      const result = await runUninstall(dir, { yes: true, json: true, targets: ['assets'] });

      expect(result.failed).toContain(path.join(dir, '.polaris'));
      expect(result.removed).not.toContain(path.join(dir, '.polaris'));
      const hints = errorSpy.mock.calls.map((args) => args.join(' ')).join('\n');
      expect(hints).toContain('sudo rm -rf');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('全部删除成功 → failed 为空', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-uninst-ok-'));
    created.push(dir);
    await mkdir(path.join(dir, '.polaris'), { recursive: true });
    await writeFile(path.join(dir, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');

    const result = await runUninstall(dir, { yes: true, json: true });

    expect(result.failed).toEqual([]);
    expect(result.removed).toContain(path.join(dir, '.polaris'));
  });
});
