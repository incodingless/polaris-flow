/**
 * AGENTS.md 项目画像探测：读项目根目录下的关键清单文件（package.json / pyproject.toml /
 * go.mod / Cargo.toml / pom.xml 等）与顶层目录，提炼「技术栈 / 包管理器 / 常用命令 /
 * 目录结构」等画像，供 `generate.ts` 生成与项目内容匹配的 AGENTS.md。
 *
 * 定位：
 * - 纯探测 + 类型，不产出文案（文案在 `generate.ts`）。
 * - 只读项目根目录下的固定文件名，不递归扫描源码，避免在大型仓库上做无谓 I/O。
 */
import path from 'path';

import { fileExists, isDirectory, readDir } from '../../utils/file-system.js';
import { readJsonObjectOrEmpty } from '../../utils/json-io.js';

/** 支持的主语言；未知时回落到 unknown，文案走「通用」分支 */
export type ProjectLanguage = 'node' | 'python' | 'go' | 'rust' | 'java' | 'unknown';

/** 包管理器（仅 node 项目有意义） */
export type PackageManager = 'pnpm' | 'yarn' | 'npm' | 'bun' | null;

/** 常用命令：值为完整可执行命令，缺失代表该操作未探测到 */
export type ProjectCommands = {
  install?: string;
  build?: string;
  test?: string;
  lint?: string;
  format?: string;
  dev?: string;
};

/** 项目画像：AGENTS.md 生成所需的全部事实 */
export type ProjectProfile = {
  language: ProjectLanguage;
  /** TypeScript 项目（tsconfig.json 存在，或依赖 typescript） */
  isTypeScript: boolean;
  packageManager: PackageManager;
  /** 前端/后端框架提示（react / vue / next / nest / express 等） */
  framework: string | null;
  /** monorepo（package.json workspaces，或存在 packages/ apps/ 目录） */
  isMonorepo: boolean;
  commands: ProjectCommands;
  /** 是否为 git 仓库（存在 .git） */
  hasGit: boolean;
  /** 顶层关键目录名（过滤 node_modules 等噪声） */
  topLevelDirs: string[];
  /** 顶层关键文件（README / 清单 / 配置文件等） */
  topLevelFiles: string[];
};

/** 顶层目录忽略清单：与项目内容无关的产物 / 缓存 / 工具目录 */
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  'target',
  '__pycache__',
  '.polaris',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  'out',
  '.turbo',
  '.cache',
]);

/** 顶层文件白名单：值得写进 AGENTS.md 的清单 / 配置文件 */
const INTERESTING_FILES = new Set([
  'package.json',
  'tsconfig.json',
  'jsconfig.json',
  'pyproject.toml',
  'requirements.txt',
  'setup.py',
  'go.mod',
  'Cargo.toml',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'README.md',
  'README-zh.md',
  '.gitignore',
  'eslint.config.js',
  'eslint.config.mjs',
  'eslint.config.cjs',
  '.eslintrc.js',
  '.eslintrc.cjs',
  '.prettierrc',
  '.prettierrc.json',
  '.prettierrc.js',
  'vitest.config.ts',
  'jest.config.js',
  'jest.config.ts',
  'vite.config.ts',
  'next.config.js',
  'next.config.mjs',
]);

/** 包管理器锁文件 → 包管理器（存在即命中） */
const LOCKFILE_MANAGERS: Array<[string, PackageManager]> = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['package-lock.json', 'npm'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
];

/** 依赖名 → 框架提示（命中即写进画像） */
const FRAMEWORK_HINTS: Array<[string, string]> = [
  ['next', 'Next.js'],
  ['nuxt', 'Nuxt'],
  ['react', 'React'],
  ['vue', 'Vue'],
  ['svelte', 'Svelte'],
  ['angular', 'Angular'],
  ['nest', 'NestJS'],
  ['express', 'Express'],
  ['koa', 'Koa'],
  ['fastify', 'Fastify'],
  ['electron', 'Electron'],
];

/** package.json scripts 里的标准键 → 画像命令键（install 单独由包管理器派生） */
const SCRIPT_KEYS: Array<[keyof ProjectCommands, string[]]> = [
  ['build', ['build']],
  ['test', ['test', 'test:unit']],
  ['lint', ['lint']],
  ['format', ['format', 'format:check']],
  ['dev', ['dev', 'start', 'serve']],
];

/**
 * 探测项目画像。
 * @param projectPath 项目根目录
 */
export async function detectProjectProfile(projectPath: string): Promise<ProjectProfile> {
  const [pkg, hasGit, topLevel] = await Promise.all([
    readPackageJson(projectPath),
    fileExists(path.join(projectPath, '.git')),
    readTopLevel(projectPath),
  ]);

  const language = await detectLanguage(projectPath, pkg);
  const packageManager = await detectPackageManager(projectPath, pkg);
  const isTypeScript = await detectTypeScript(projectPath, pkg);
  const framework = detectFramework(pkg);
  const isMonorepo = detectMonorepo(projectPath, pkg, topLevel.dirs);
  const commands = detectCommands(language, packageManager, pkg);

  return {
    language,
    isTypeScript,
    packageManager,
    framework,
    isMonorepo,
    commands,
    hasGit,
    topLevelDirs: topLevel.dirs,
    topLevelFiles: topLevel.files,
  };
}

/** 读 package.json；缺失或解析失败返回空对象 */
async function readPackageJson(projectPath: string): Promise<Record<string, unknown>> {
  return readJsonObjectOrEmpty(path.join(projectPath, 'package.json'));
}

/**
 * 探测主语言：按清单文件优先级判断，先命中先返回。
 * 无任何清单文件时回落到 unknown。
 */
async function detectLanguage(
  projectPath: string,
  pkg: Record<string, unknown>,
): Promise<ProjectLanguage> {
  if (Object.keys(pkg).length > 0) return 'node';
  if (await fileExists(path.join(projectPath, 'pyproject.toml'))) return 'python';
  if (await fileExists(path.join(projectPath, 'requirements.txt'))) return 'python';
  if (await fileExists(path.join(projectPath, 'setup.py'))) return 'python';
  if (await fileExists(path.join(projectPath, 'go.mod'))) return 'go';
  if (await fileExists(path.join(projectPath, 'Cargo.toml'))) return 'rust';
  if (await fileExists(path.join(projectPath, 'pom.xml'))) return 'java';
  if (
    (await fileExists(path.join(projectPath, 'build.gradle'))) ||
    (await fileExists(path.join(projectPath, 'build.gradle.kts')))
  ) {
    return 'java';
  }
  return 'unknown';
}

/** 探测包管理器：packageManager 字段 > 锁文件 > 缺省 npm */
async function detectPackageManager(
  projectPath: string,
  pkg: Record<string, unknown>,
): Promise<PackageManager> {
  const declared = typeof pkg.packageManager === 'string' ? pkg.packageManager : '';
  for (const manager of ['pnpm', 'yarn', 'npm', 'bun'] as const) {
    if (declared.startsWith(`${manager}@`)) return manager;
  }
  for (const [file, manager] of LOCKFILE_MANAGERS) {
    if (await fileExists(path.join(projectPath, file))) return manager;
  }
  // 有 package.json 但无锁文件 → 仍视作 npm（安装命令走 npm install 兜底）
  return Object.keys(pkg).length > 0 ? 'npm' : null;
}

/** 探测 TypeScript：tsconfig.json 存在，或 devDependencies/dependencies 含 typescript */
async function detectTypeScript(
  projectPath: string,
  pkg: Record<string, unknown>,
): Promise<boolean> {
  if (await fileExists(path.join(projectPath, 'tsconfig.json'))) return true;
  return hasDependency(pkg, 'typescript');
}

/** 依赖名是否出现在 dependencies / devDependencies */
function hasDependency(pkg: Record<string, unknown>, name: string): boolean {
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const deps = pkg[section];
    if (deps && typeof deps === 'object' && name in (deps as Record<string, unknown>)) {
      return true;
    }
  }
  return false;
}

/** 探测框架：命中任一已知依赖即返回其显示名 */
function detectFramework(pkg: Record<string, unknown>): string | null {
  for (const [name, label] of FRAMEWORK_HINTS) {
    if (hasDependency(pkg, name)) return label;
  }
  return null;
}

/** 探测 monorepo：package.json workspaces，或存在 packages/ apps/ 目录 */
function detectMonorepo(
  projectPath: string,
  pkg: Record<string, unknown>,
  dirs: string[],
): boolean {
  const workspaces = pkg.workspaces;
  if (Array.isArray(workspaces) && workspaces.length > 0) return true;
  return dirs.includes('packages') || dirs.includes('apps');
}

/** 从 package.json scripts 提取标准命令；非 node 项目走语言惯例 */
function detectCommands(
  language: ProjectLanguage,
  packageManager: PackageManager,
  pkg: Record<string, unknown>,
): ProjectCommands {
  if (language === 'node') {
    const scripts = pkg.scripts;
    const map: Record<string, string> =
      scripts && typeof scripts === 'object' ? (scripts as Record<string, string>) : {};
    const commands: ProjectCommands = {
      install: `${packageManager ?? 'npm'} install`,
    };
    for (const [key, candidates] of SCRIPT_KEYS) {
      const hit = candidates.find((c) => typeof map[c] === 'string');
      if (hit) commands[key] = `${packageManager ?? 'npm'} run ${hit}`;
    }
    return commands;
  }

  switch (language) {
    case 'python':
      return {
        install: 'pip install -r requirements.txt',
        test: 'pytest',
        lint: 'ruff check .',
      };
    case 'go':
      return { build: 'go build ./...', test: 'go test ./...' };
    case 'rust':
      return { build: 'cargo build', test: 'cargo test', lint: 'cargo clippy' };
    case 'java':
      // 无法确定 Maven/Gradle 时按 pom.xml 优先（detectLanguage 已保证两者至少其一）
      return { build: 'mvn package', test: 'mvn test' };
    default:
      return {};
  }
}

/** 读取顶层条目，拆分为目录与关键文件（过滤噪声） */
async function readTopLevel(projectPath: string): Promise<{
  dirs: string[];
  files: string[];
}> {
  const dirs: string[] = [];
  const files: string[] = [];
  let entries: string[];
  try {
    entries = await readDir(projectPath);
  } catch {
    return { dirs, files };
  }

  for (const entry of entries.sort()) {
    if (entry.startsWith('.')) continue;
    if (await isDirectory(path.join(projectPath, entry))) {
      if (!isIgnoredDir(entry)) dirs.push(entry);
    } else if (INTERESTING_FILES.has(entry)) {
      files.push(entry);
    }
  }
  return { dirs, files };
}

/** 目录噪声判定：命中忽略集，或命中常见的产物前缀（release- 等） */
function isIgnoredDir(entry: string): boolean {
  return IGNORED_DIRS.has(entry) || entry.startsWith('release-');
}
