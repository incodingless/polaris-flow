/**
 * init 的 git 仓库初始化：未托管目录建仓并定主干分支名；主干分支名的非交互缺省。
 */
import { execFileSync } from 'child_process';
import { access, mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import { isGitRepository, initRepo, MAIN_BRANCH_CHOICES } from '../../src/core/integrations/git/git-init.js';
import { DEFAULT_MAIN_BRANCH, selectMainBranch } from '../../src/commands/prompts.js';

const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

/** 在指定目录执行 git */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', env: gitEnv, stdio: 'pipe' });
}

const sandboxes: string[] = [];

afterEach(async () => {
  for (const dir of sandboxes.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** 在临时沙箱里建一个空项目目录（未纳入 git），返回项目路径 */
async function makeProject(): Promise<string> {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), 'polaris-git-init-'));
  sandboxes.push(sandbox);
  const projectPath = path.join(sandbox, 'proj');
  await mkdir(projectPath);
  return projectPath;
}

describe('init git repository', () => {
  it.each(MAIN_BRANCH_CHOICES)(
    '未托管目录执行 git init -b %s：建仓且主干分支名生效',
    async (mainBranch) => {
      const projectPath = await makeProject();
      expect(isGitRepository(projectPath)).toBe(false);

      const result = initRepo(projectPath, mainBranch);

      expect(result.exitCode).toBe(0);
      expect(result.payload).toEqual({ main_branch: mainBranch });
      await access(path.join(projectPath, '.git'));
      expect(git(projectPath, ['symbolic-ref', 'HEAD']).trim()).toBe(`refs/heads/${mainBranch}`);
      expect(isGitRepository(projectPath)).toBe(true);
    },
  );

  it('项目嵌在父仓库里时视为已托管，不需要再建仓', async () => {
    const projectPath = await makeProject();
    git(path.dirname(projectPath), ['init', '-b', 'main']);

    expect(isGitRepository(projectPath)).toBe(true);
  });

  // git shim 依赖 POSIX 可执行位，Windows 上无法生效，跳过
  it.skipIf(process.platform === 'win32')(
    '老 git 不支持 init -b：退化为裸 init + symbolic-ref，建仓成功且主干分支名生效',
    async () => {
      const projectPath = await makeProject();
      const shimDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-git-shim-'));
      sandboxes.push(shimDir);
      const realGit = execFileSync('which', ['git']).toString().trim();
      await writeFile(
        path.join(shimDir, 'git'),
        [
          '#!/usr/bin/env node',
          `const REAL = ${JSON.stringify(realGit)};`,
          'const args = process.argv.slice(2);',
          "if (args[0] === 'init' && args[1] === '-b') {",
          "  process.stderr.write('fatal: unknown switch or option\\n');",
          '  process.exit(129);',
          '}',
          `const r = require('child_process').spawnSync(REAL, args, { stdio: 'inherit' });`,
          'process.exit(r.status ?? 1);',
        ].join('\n'),
        { mode: 0o755 },
      );

      const originalPath = process.env.PATH;
      process.env.PATH = `${shimDir}:${originalPath}`;
      let result;
      try {
        result = initRepo(projectPath, 'main');
      } finally {
        process.env.PATH = originalPath;
      }

      expect(result.exitCode).toBe(0);
      expect(result.payload).toEqual({ main_branch: 'main' });
      expect(git(projectPath, ['symbolic-ref', 'HEAD']).trim()).toBe('refs/heads/main');
      expect(isGitRepository(projectPath)).toBe(true);
    },
  );

  it('目录不存在时 initRepo 失败并带原因，不抛错', () => {
    const result = initRepo(path.join(os.tmpdir(), 'polaris-git-init-no-such-dir'), 'main');

    expect(result.exitCode).toBe(1);
    expect(result.payload).toBeUndefined();
    expect(result.message).toContain('git init 失败');
  });

  it('selectMainBranch：--yes 非交互取缺省 main，不弹菜单', async () => {
    expect(DEFAULT_MAIN_BRANCH).toBe('main');
    await expect(selectMainBranch({ yes: true })).resolves.toBe('main');
  });
});
