/**
 * 未 init 项目的 uninstall 回退口径单测。
 *
 * 场景：用户全局安装了 polaris-flow，但还没在任何项目上执行 `polaris init`，
 * 此时 `polaris uninstall` 应该允许卸载 —— 项目缺 `.polaris/config.yaml` 且
 * 用户未显式指定 `--targets` 时，目标自动转为 program 层（全局程序本体），
 * 而不是对着空扫描结果报「没有可卸载的内容」。
 *
 * 全程 `--dry-run --json`：只看计划，不删任何东西。
 */
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadI18n } from '../../src/commands/i18n/index.js';
import { runUninstall } from '../../src/commands/uninstall.js';

const created: string[] = [];

/** 造一个测试目录；init=true 时写入 .polaris/config.yaml 模拟已初始化 */
async function makeDir(name: string, init: boolean): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), `polaris-uninst-${name}-`));
  created.push(dir);
  if (init) {
    await mkdir(path.join(dir, '.polaris'), { recursive: true });
    await writeFile(path.join(dir, '.polaris', 'config.yaml'), 'language: "zh"\n', 'utf-8');
  }
  return dir;
}

beforeAll(async () => {
  await loadI18n();
});

afterAll(async () => {
  for (const dir of created.splice(0).reverse()) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe('uninstall 在未 init 项目上的回退', () => {
  it('未 init 且未指定 --targets → 目标转为 program 层，且必有可执行计划', async () => {
    const dir = await makeDir('uninit', false);
    const result = await runUninstall(dir, { dryRun: true, json: true });

    expect(result.targets).toEqual(['program']);
    // program 层总会产出 npm 卸载计划（探测落空也回落到当前包管理器），
    // 所以绝不能落进「没有可卸载的内容」
    expect(result.nothingToRemove).toBe(false);
  });

  it('已 init 的项目 → 目标保持默认 assets，不触发回退', async () => {
    const dir = await makeDir('inited', true);
    const result = await runUninstall(dir, { dryRun: true, json: true });

    expect(result.targets).toEqual(['assets']);
  });

  it('未 init 但显式指定 --targets assets → 尊重用户选择，不回退', async () => {
    const dir = await makeDir('explicit', false);
    const result = await runUninstall(dir, { dryRun: true, json: true, targets: ['assets'] });

    expect(result.targets).toEqual(['assets']);
  });
});
