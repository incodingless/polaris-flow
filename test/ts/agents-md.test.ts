/**
 * AGENTS.md 项目画像探测与内容生成单元测试。
 */
import { mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { detectProjectProfile } from '../../src/core/agents-md/detect-project.js';
import { generateAgentsMd } from '../../src/core/agents-md/generate.js';

async function makeProject(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pf-agents-'));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel);
    await import('fs/promises').then(({ mkdir }) =>
      mkdir(path.dirname(target), { recursive: true }),
    );
    await writeFile(target, content, 'utf-8');
  }
  return dir;
}

describe('detectProjectProfile', () => {
  it('识别 Node.js + pnpm + TypeScript + 命令', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({
        name: 'demo',
        packageManager: 'pnpm@9.0.0',
        scripts: { build: 'tsc', test: 'vitest run', lint: 'eslint .' },
        devDependencies: { typescript: '^5' },
        dependencies: { react: '^18' },
      }),
      'tsconfig.json': '{}',
      'src/index.ts': '',
    });

    const profile = await detectProjectProfile(dir);
    expect(profile.language).toBe('node');
    expect(profile.packageManager).toBe('pnpm');
    expect(profile.isTypeScript).toBe(true);
    expect(profile.framework).toBe('React');
    expect(profile.commands.install).toBe('pnpm install');
    expect(profile.commands.build).toBe('pnpm run build');
    expect(profile.commands.test).toBe('pnpm run test');
    expect(profile.topLevelDirs).toContain('src');
    expect(profile.topLevelFiles).toContain('package.json');

    await rm(dir, { recursive: true, force: true });
  });

  it('识别 Go 项目与惯例命令', async () => {
    const dir = await makeProject({ 'go.mod': 'module demo', 'main.go': '' });
    const profile = await detectProjectProfile(dir);
    expect(profile.language).toBe('go');
    expect(profile.commands.test).toBe('go test ./...');
    expect(profile.commands.build).toBe('go build ./...');
    await rm(dir, { recursive: true, force: true });
  });

  it('无清单文件时回落到 unknown', async () => {
    const dir = await makeProject({ 'README.md': '# hi' });
    const profile = await detectProjectProfile(dir);
    expect(profile.language).toBe('unknown');
    expect(profile.hasGit).toBe(false);
    await rm(dir, { recursive: true, force: true });
  });

  it('monorepo 由 workspaces 字段识别', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({ workspaces: ['packages/*'] }),
    });
    const profile = await detectProjectProfile(dir);
    expect(profile.isMonorepo).toBe(true);
    await rm(dir, { recursive: true, force: true });
  });
});

describe('generateAgentsMd', () => {
  it('生成含项目概述与命令的中文内容', async () => {
    const dir = await makeProject({
      'package.json': JSON.stringify({
        name: 'demo',
        scripts: { test: 'vitest run' },
        dependencies: { react: '^18' },
      }),
      'src/index.ts': '',
    });
    const profile = await detectProjectProfile(dir);
    const md = generateAgentsMd(profile, 'zh');
    expect(md).toContain('# AGENTS.md');
    expect(md).toContain('## 项目概述');
    expect(md).toContain('React');
    expect(md).toContain('## 常用命令');
    expect(md).toContain('npm install');
    expect(md).toContain('npm run test');
    await rm(dir, { recursive: true, force: true });
  });

  it('英文内容使用英文标题', async () => {
    const dir = await makeProject({ 'go.mod': 'module demo' });
    const profile = await detectProjectProfile(dir);
    const md = generateAgentsMd(profile, 'en');
    expect(md).toContain('## Overview');
    expect(md).toContain('## Common Commands');
    expect(md).toContain('go test ./...');
    await rm(dir, { recursive: true, force: true });
  });

  it('无 git 时省略提交规范段', async () => {
    const dir = await makeProject({ 'go.mod': 'module demo' });
    const profile = await detectProjectProfile(dir);
    const md = generateAgentsMd(profile, 'zh');
    expect(md).not.toContain('提交规范');
    await rm(dir, { recursive: true, force: true });
  });

  it('unknown 项目不落入 Node 的 ESLint / Prettier 约定（空项目回归防线）', async () => {
    const dir = await makeProject({ 'README.md': '# hi' });
    const profile = await detectProjectProfile(dir);
    expect(profile.language).toBe('unknown');
    const md = generateAgentsMd(profile, 'zh');
    expect(md).not.toContain('ESLint');
    expect(md).not.toContain('Prettier');
    await rm(dir, { recursive: true, force: true });
  });
});
