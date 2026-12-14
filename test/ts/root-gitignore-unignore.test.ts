/**
 * 项目根 .gitignore「取消忽略 Polaris 资产」托管块测试。
 *
 * 覆盖三件事：托管块规则按平台布局生成；安装后 Polaris 文件能被 git 跟踪而其它文件保持忽略；
 * 平台目录未被忽略 / 被仓库外规则忽略 / 非 git 目录时不写托管块；卸载时整块撤掉。
 */
import { execFileSync } from 'child_process';
import os from 'os';
import path from 'path';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import { installPolarisForPlatform } from '../../src/core/install.js';
import {
  buildPolarisUnignoreBlock,
  removePolarisUnignoreBlocks,
} from '../../src/core/install/root-gitignore.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const trae = PLATFORMS.find((p) => p.id === 'trae')!;
const cursor = PLATFORMS.find((p) => p.id === 'cursor')!;
const claude = PLATFORMS.find((p) => p.id === 'claude')!;

const START_PREFIX = '# >>> polaris-flow managed block: ';

// installPolarisForPlatform 会拷贝全部资产（约 200+ 文件），单测需放宽默认 5s 超时
const INSTALL_TIMEOUT = 60_000;

const tmpDirs: string[] = [];

/** 在系统临时目录下建一个 git 仓库，并写入根 .gitignore */
async function makeRepo(gitignore: string): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'unignore-'));
  tmpDirs.push(dir);
  await git(dir, ['init', '-q']);
  await writeFile(path.join(dir, '.gitignore'), gitignore, 'utf-8');
  return dir;
}

/** 在 dir 下执行 git 命令并返回标准输出 */
function git(dir: string, args: string[], env: NodeJS.ProcessEnv = process.env): string {
  return execFileSync('git', ['-C', dir, '-c', 'core.quotepath=false', ...args], {
    encoding: 'utf-8',
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** 对 dir 做一次 trae 项目级安装，返回根 .gitignore 托管块同步状态 */
async function install(dir: string, env: NodeJS.ProcessEnv = process.env) {
  await mkdir(path.join(dir, '.polaris'), { recursive: true });
  await writeFile(path.join(dir, '.polaris', 'config.yaml'), 'language: zh\n', 'utf-8');
  const result = await installPolarisForPlatform(dir, trae, true, 'zh', 'project', dir);
  return { result, env };
}

/** 仓库里未被忽略、尚未跟踪的文件清单 */
function untracked(dir: string): string[] {
  return git(dir, ['status', '--porcelain', '-uall'])
    .split('\n')
    .filter((line) => line.startsWith('?? '))
    .map((line) => line.slice(3));
}

afterEach(async () => {
  await Promise.all(tmpDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('buildPolarisUnignoreBlock', () => {
  it('trae：技能放行 polaris* 目录，命令放行 psfl/ 目录，agent 逐个列出，无规则文件时不生成 rules 行', () => {
    const block = buildPolarisUnignoreBlock(trae, ['openspec-artifact-review-agent.md'], []);

    expect(block.startsWith(`${START_PREFIX}.trae >>>\n`)).toBe(true);
    expect(block.trimEnd().endsWith('# <<< polaris-flow managed block: .trae <<<')).toBe(true);
    expect(block).toContain('!.trae/\n.trae/*\n');
    // 三行式：必须先放行子目录，后面的放行才生效
    expect(block).toContain('!.trae/skills/\n.trae/skills/*\n!.trae/skills/polaris*\n');
    expect(block).toContain('!.trae/commands/\n.trae/commands/*\n!.trae/commands/psfl/\n');
    expect(block).toContain('!.trae/agents/\n.trae/agents/*\n!.trae/agents/openspec-artifact-review-agent.md\n');
    expect(block).not.toContain('.trae/rules/');
  });

  it('cursor：命令是扁平的 psfl-*.md；规则文件存在时逐个放行', () => {
    const block = buildPolarisUnignoreBlock(cursor, [], ['polaris-rule.mdc']);

    expect(block).toContain('!.cursor/commands/psfl-*.md\n');
    expect(block).not.toContain('!.cursor/commands/psfl/\n');
    expect(block).not.toContain('.cursor/agents/*');
    expect(block).toContain('!.cursor/rules/\n.cursor/rules/*\n!.cursor/rules/polaris-rule.mdc\n');
  });

  it('claude：嵌套布局的 skills/polaris/ 同样被 polaris* 命中', () => {
    const block = buildPolarisUnignoreBlock(claude, [], []);

    expect(block).toContain('!.claude/skills/polaris*\n');
    expect(block).toContain('!.claude/commands/psfl/\n');
  });
});

describe('syncRootGitignoreUnignore（经 installPolarisForPlatform）', () => {
  it(
    '平台目录被根 .gitignore 忽略：写入托管块，只有 Polaris 文件出现在待跟踪列表',
    async () => {
      const dir = await makeRepo('.trae/\nnode_modules/\n');
      const { result } = await install(dir);

      expect(result.gitignore?.status).toBe('applied');
      const files = untracked(dir);
      // 本机全局 gitignore 可能把 .gitignore 本身忽略掉，所以不靠 status 判断它，直接看内容
      await expect(readFile(path.join(dir, '.gitignore'), 'utf-8')).resolves.toContain(
        `${START_PREFIX}.trae >>>`,
      );
      expect(files).toContain('.trae/agents/openspec-artifact-review-agent.md');
      expect(files).toContain('.trae/commands/psfl/coding-normal.md');
      expect(
        files.some((f) => f.startsWith('.trae/skills/polaris-coding-plan/')),
        'flat 布局的 Polaris 技能应可跟踪',
      ).toBe(true);
      // 宿主配置文件与附带第三方技能不是 Polaris 资产，保持忽略
      expect(files).not.toContain('.trae/hooks.json');
      expect(files.some((f) => f.startsWith('.trae/skills/archify/'))).toBe(false);
    },
    INSTALL_TIMEOUT,
  );

  it(
    '重复安装不重复追加；用户取消忽略后托管块被撤掉',
    async () => {
      const dir = await makeRepo('.trae/\n');
      await install(dir);
      await install(dir);
      const once = await readFile(path.join(dir, '.gitignore'), 'utf-8');
      expect(once.split(START_PREFIX).length - 1).toBe(1);

      await writeFile(path.join(dir, '.gitignore'), 'node_modules/\n', 'utf-8');
      const second = await install(dir);
      expect(second.result.gitignore?.status).toBe('not-ignored');
      const after = await readFile(path.join(dir, '.gitignore'), 'utf-8');
      expect(after).not.toContain(START_PREFIX);
      // 平台目录不再被忽略，Polaris 文件自然可跟踪，不需要托管块
      expect(untracked(dir)).toContain('.trae/agents/openspec-artifact-review-agent.md');
    },
    INSTALL_TIMEOUT,
  );

  it(
    '忽略规则是 .* 通配：托管块同样生效',
    async () => {
      const dir = await makeRepo('.*\n!.gitignore\n');
      const { result } = await install(dir);

      expect(result.gitignore?.status).toBe('applied');
      expect(untracked(dir)).toContain('.trae/agents/openspec-artifact-review-agent.md');
    },
    INSTALL_TIMEOUT,
  );

  it(
    '忽略规则来自全局 excludes：根 .gitignore 优先级更高，托管块生效',
    async () => {
      const dir = await makeRepo('node_modules/\n');
      const globalIgnore = path.join(dir, '.git', 'info', 'global-excludes');
      await writeFile(globalIgnore, '.trae/\n', 'utf-8');
      const saved = { ...process.env };
      Object.assign(process.env, {
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'core.excludesFile',
        GIT_CONFIG_VALUE_0: globalIgnore,
      });
      try {
        const { result } = await install(dir);
        expect(result.gitignore?.status).toBe('applied');
        expect(untracked(dir)).toContain('.trae/agents/openspec-artifact-review-agent.md');
      } finally {
        process.env = saved;
      }
    },
    INSTALL_TIMEOUT,
  );

  it(
    '忽略规则来自仓库内的上级目录：根 .gitignore 无法覆盖，不写托管块',
    async () => {
      const dir = await makeRepo('sub/.trae/\n');
      const project = path.join(dir, 'sub');
      await mkdir(path.join(project, '.polaris'), { recursive: true });
      await writeFile(path.join(project, '.polaris', 'config.yaml'), 'language: zh\n', 'utf-8');
      const result = await installPolarisForPlatform(project, trae, true, 'zh', 'project', project);

      expect(result.gitignore?.status).toBe('parent-ignored');
      expect(result.gitignore?.detail).toBe('../.gitignore');
      await expect(readFile(path.join(project, '.gitignore'))).rejects.toThrow();
    },
    INSTALL_TIMEOUT,
  );

  it(
    '非 git 目录：不做任何处理',
    async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'unignore-'));
      tmpDirs.push(dir);
      const { result } = await install(dir);

      expect(result.gitignore?.status).toBe('not-git');
      await expect(readFile(path.join(dir, '.gitignore'))).rejects.toThrow();
    },
    INSTALL_TIMEOUT,
  );
});

describe('removePolarisUnignoreBlocks', () => {
  it('移除全部托管块并还原空行；只传平台目录时只移除对应块', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'unignore-'));
    tmpDirs.push(dir);
    const file = path.join(dir, '.gitignore');
    const traeBlock = buildPolarisUnignoreBlock(trae, [], []);
    const claudeBlock = buildPolarisUnignoreBlock(claude, [], []);
    await writeFile(file, `node_modules/\n\n${traeBlock}\n${claudeBlock}`, 'utf-8');

    expect(await removePolarisUnignoreBlocks(dir, '.trae')).toBe(1);
    let content = await readFile(file, 'utf-8');
    expect(content).not.toContain('.trae');
    expect(content).toContain(`${START_PREFIX}.claude >>>`);

    expect(await removePolarisUnignoreBlocks(dir)).toBe(1);
    content = await readFile(file, 'utf-8');
    expect(content).toBe('node_modules/\n\n');

    expect(await removePolarisUnignoreBlocks(dir)).toBe(0);
  });

  it('根 .gitignore 不存在时返回 0，不创建文件', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'unignore-'));
    tmpDirs.push(dir);

    expect(await removePolarisUnignoreBlocks(dir)).toBe(0);
    await expect(readFile(path.join(dir, '.gitignore'))).rejects.toThrow();
  });
});
