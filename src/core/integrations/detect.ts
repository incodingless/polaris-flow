/**
 * 插件级探测：superpowers / openspec 在各平台的插件缓存、skills 目录与 CLI 落点查找，
 * 以及缺失时的安装提示（getInstallHints）。
 * 平台粒度的探测（detectPlatforms / hasSkills / getBaseDir / findInstalledPlatforms）
 * 已下沉至 `core/platform/detect.ts`，本文件只回答「插件以什么形态装在哪」。
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

import { fileExists, readDir } from '../../utils/file-system.js';
import { type Platform } from '../platform/platforms.js';
import { SUPERPOWERS_MARKERS } from '../deps/registry.js';

export type PluginName = 'superpowers' | 'openspec';

export type PluginFindResult = {
  scope: 'global' | 'project';
  kind: 'plugin' | 'plugin-cache' | 'skills' | 'cli';
  path: string;
  variant?: string;
  version?: string;
  /** openspec 等需别名提示时为 true */
  warn?: boolean;
};

export type PluginPresenceResult = {
  ok: boolean;
  /** 找到但有告警（如仅 openspec）时 ok 仍为 false，与 shell 退出语义一致 */
  found: boolean;
  result?: PluginFindResult;
};

export type PluginPresenceOptions = {
  /** 可注入 HOME，便于单测隔离本机全局插件 */
  homeDir?: string;
  /** 可注入 which 探测，便于单测隔离本机 PATH 上的 CLI */
  isCommandAvailable?: (command: string) => boolean;
};

/**
 * 在 skills 目录中查找 superpowers marker skill，命中则返回路径。
 */
async function findSuperpowersSkillsInDir(skillsDir: string): Promise<string | null> {
  if (!(await fileExists(skillsDir))) {
    return null;
  }
  for (const marker of SUPERPOWERS_MARKERS) {
    const markerPath = path.join(skillsDir, marker);
    const skillMd = path.join(markerPath, 'SKILL.md');
    if ((await fileExists(markerPath)) || (await fileExists(skillMd))) {
      return markerPath;
    }
  }
  return null;
}

/**
 * 在 skills 目录中查找 openspec-* 条目，命中则返回路径。
 */
async function findOpenspecSkillsInDir(skillsDir: string): Promise<string | null> {
  if (!(await fileExists(skillsDir))) {
    return null;
  }
  const entries = await readDir(skillsDir);
  const hit = entries.find((e) => e.startsWith('openspec-'));
  return hit ? path.join(skillsDir, hit) : null;
}

/**
 * 返回首个存在的目录。pattern 中至多一个星号，表示展开该层子目录。
 */
function firstExistingDir(patterns: string[]): string | null {
  for (const pattern of patterns) {
    const star = pattern.indexOf('*');
    if (star < 0) {
      if (fs.existsSync(pattern) && fs.statSync(pattern).isDirectory()) {
        return pattern;
      }
      continue;
    }
    const before = pattern.slice(0, star);
    const after = pattern.slice(star + 1).replace(/^\//, '');
    const globParent =
      before.endsWith('/') || before.endsWith(path.sep) ? before.slice(0, -1) : before;
    if (!fs.existsSync(globParent)) {
      continue;
    }
    try {
      for (const mid of fs.readdirSync(globParent)) {
        const full = path.join(globParent, mid, after);
        if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
          return full;
        }
      }
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * 在 Claude plugin cache 中查找 superpowers skills。
 */
async function findSuperpowersInPluginCache(cacheRoot: string): Promise<string | null> {
  if (!(await fileExists(cacheRoot))) {
    return null;
  }
  const marketplaces = await readDir(cacheRoot);
  for (const marketplace of marketplaces) {
    const superpowersDir = path.join(cacheRoot, marketplace, 'superpowers');
    if (!(await fileExists(superpowersDir))) {
      continue;
    }
    const versions = await readDir(superpowersDir);
    for (const version of versions) {
      const skillsDir = path.join(superpowersDir, version, 'skills');
      const hit = await findSuperpowersSkillsInDir(skillsDir);
      if (hit) {
        return hit;
      }
    }
  }
  return null;
}

/** 探测命令是否在 PATH 中（POSIX 用内建 `command -v`，避免依赖最小化 Linux 缺失的外部 `which`） */
function commandAvailable(command: string): boolean {
  try {
    if (process.platform === 'win32') {
      execFileSync('where', [command], { stdio: 'ignore', timeout: 10_000 });
      return true;
    }
    execFileSync('sh', ['-c', 'command -v "$1"', 'sh', command], {
      stdio: 'ignore',
      timeout: 10_000,
    });
    return true;
  } catch {
    return false;
  }
}

/** 解析命令绝对路径（POSIX 用内建 `command -v` 输出路径，不依赖外部 `which`） */
function resolveCommandPath(command: string): string {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('where', [command], {
        encoding: 'utf-8',
        timeout: 10_000,
      });
      return out.split(/\r?\n/)[0]?.trim() || command;
    }
    const out = execFileSync('sh', ['-c', 'command -v "$1"', 'sh', command], {
      encoding: 'utf-8',
      timeout: 10_000,
    });
    return out.split(/\r?\n/)[0]?.trim() || command;
  } catch {
    return command;
  }
}

/** 读取 CLI --version 首行（供组件探测与 doctor 基线比对复用） */
export function readCliVersion(command: string): string {
  try {
    const out = execFileSync(command, ['--version'], {
      encoding: 'utf-8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.split(/\r?\n/)[0]?.trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function findSuperpowersGlobal(
  platform: Platform,
  home: string,
): Promise<PluginFindResult | null> {
  if (platform.id === 'claude') {
    const claudeConfig =
      home === os.homedir()
        ? process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')
        : path.join(home, '.claude');
    // Set 去重：home === homedir 且未设 CLAUDE_CONFIG_DIR 时两项相同，避免同路径判两次
    const pluginPath = firstExistingDir([
      ...new Set([
        path.join(claudeConfig, 'plugins', 'superpowers'),
        path.join(home, '.claude', 'plugins', 'superpowers'),
      ]),
    ]);
    if (pluginPath) {
      return { scope: 'global', kind: 'plugin', path: pluginPath };
    }
    const cacheHit = await findSuperpowersInPluginCache(
      path.join(claudeConfig, 'plugins', 'cache'),
    );
    if (cacheHit) {
      return { scope: 'global', kind: 'plugin-cache', path: cacheHit };
    }
  }

  if (platform.id === 'codebuddy') {
    const pluginPath = firstExistingDir([
      path.join(
        home,
        '.codebuddy',
        'plugins',
        'marketplaces',
        '*',
        'external_plugins',
        'superpowers',
      ),
    ]);
    if (pluginPath) {
      return { scope: 'global', kind: 'plugin', path: pluginPath };
    }
  }

  const configDir = platform.contextDir;
  const skillsHit = await findSuperpowersSkillsInDir(path.join(home, configDir, 'skills'));
  if (skillsHit) {
    return { scope: 'global', kind: 'skills', path: skillsHit };
  }
  return null;
}

async function findSuperpowersProject(
  platform: Platform,
  repoRoot: string,
): Promise<PluginFindResult | null> {
  const configDir = platform.contextDir;
  const skillsHit = await findSuperpowersSkillsInDir(path.join(repoRoot, configDir, 'skills'));
  if (skillsHit) {
    return { scope: 'project', kind: 'skills', path: skillsHit };
  }
  return null;
}

async function findOpenspecGlobal(
  platform: Platform,
  home: string,
  isCmdAvailable: (command: string) => boolean = commandAvailable,
): Promise<PluginFindResult | null> {
  if (isCmdAvailable('openspec')) {
    const cmdPath = resolveCommandPath('openspec');
    return {
      scope: 'global',
      kind: 'cli',
      path: cmdPath,
      variant: 'openspec',
      version: readCliVersion('openspec'),
    };
  }

  const configDir = platform.contextDir;
  const skillsHit = await findOpenspecSkillsInDir(path.join(home, configDir, 'skills'));
  if (skillsHit) {
    return { scope: 'global', kind: 'skills', path: skillsHit };
  }
  return null;
}

async function findOpenspecProject(
  platform: Platform,
  repoRoot: string,
): Promise<PluginFindResult | null> {
  const localOpenspec = path.join(repoRoot, 'node_modules', '.bin', 'openspec');
  if (await fileExists(localOpenspec)) {
    return {
      scope: 'project',
      kind: 'cli',
      path: localOpenspec,
      variant: 'openspec',
      version: readCliVersion(localOpenspec),
    };
  }

  const configDir = platform.contextDir;
  const skillsHit = await findOpenspecSkillsInDir(path.join(repoRoot, configDir, 'skills'));
  if (skillsHit) {
    return { scope: 'project', kind: 'skills', path: skillsHit };
  }
  return null;
}

/**
 * 查找指定平台下的 plugin（global → project）。
 */
export async function findPlugin(
  platform: Platform,
  pluginName: PluginName,
  repoRoot: string,
  options: PluginPresenceOptions = {},
): Promise<PluginFindResult | null> {
  const homeDir = options.homeDir ?? os.homedir();
  const isCmd = options.isCommandAvailable ?? commandAvailable;
  if (pluginName === 'superpowers') {
    return (
      (await findSuperpowersGlobal(platform, homeDir)) ?? findSuperpowersProject(platform, repoRoot)
    );
  }
  return (
    (await findOpenspecGlobal(platform, homeDir, isCmd)) ?? findOpenspecProject(platform, repoRoot)
  );
}

/**
 * 检测 plugin 是否就绪；openspec 仅找到时 found=true 但 ok=false（需别名告警）。
 */
export async function checkPluginPresence(
  platform: Platform,
  pluginName: PluginName,
  repoRoot: string,
  options: PluginPresenceOptions = {},
): Promise<PluginPresenceResult> {
  const result = await findPlugin(platform, pluginName, repoRoot, options);
  if (!result) {
    return { ok: false, found: false };
  }
  if (result.warn) {
    return { ok: false, found: true, result };
  }
  return { ok: true, found: true, result };
}
