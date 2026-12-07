#!/usr/bin/env node
/**
 * 发版前验证准备：对目标项目执行 `polaris update`，但跑的是**当前仓库**这份代码。
 *
 * 为什么需要它：验证要同时满足三件事——① 跑的是本地这份代码而不是全局已发布版；
 * ② `src/` 改动已编译进 `dist/`（`bin/polaris.js` 只加载 `dist/cli/index.js`）；
 * ③ `dist/commands/i18n/messages.yaml` 与 `src/` 一致（它由 `devops/build.js` 复制，
 * 只跑 `tsc` 不会更新，漏了会打出旧文案甚至 `i18n not loaded`）。手工敲容易漏其中一条。
 *
 * 用法:
 *   node devops/verify-prep.mjs <目标项目路径> [选项]
 *
 * 选项（除 --build / --no-build / --dry-run 外，全部原样透传给 `polaris update`）:
 *   --build              强制构建（默认仅在 dist 缺失或 src 比 dist 新时构建）
 *   --no-build           跳过构建（只改了 assets/ 时可用；dist 缺失则报错）
 *   --dry-run            只打印将执行的命令，不动任何文件
 *   --force              忽略资产指纹，全量重写
 *   --prune              删掉已不在资产清单里的陈旧产物（需与 --force 同用才生效）
 *   --only <items>       只更新这些项（framework | deps | all | openspec | superpowers | codegraph）
 *   --skip <items>       跳过这些项（不能与 --only 同用）
 *   --lang <zh|en>       透传 `--lang`
 *   --scope <scope>      透传 `--scope`（project | global）
 *   -h, --help           显示本说明
 *
 * 行为：等价于在目标项目上执行 `polaris update`。
 *   - 默认范围 `framework` = 程序本体 + 资产（skills / commands / agents / rules / hooks）；
 *     第三方依赖（openspec / superpowers / codegraph）默认不动，要更得显式 `--only deps`。
 *   - 目标项目没装过 Polaris 时，`update` 会跳过资产层 —— 这就是 `polaris update` 的真实行为，
 *     本脚本不代跑 `init` 兜底（那不是 update 的效果）。要首次安装请直接 `polaris init`。
 *
 * 设计约束:
 *   - 永远用 `node <仓库>/bin/polaris.js` 调用本地构建，不调用全局 `polaris` 命令 ——
 *     全局那份可能是已发布版本，验证它没有意义。
 *   - 前置只做两件不影响 update 效果的事：① `src/` 比 `dist/` 新时构建；
 *     ② `dist/commands/i18n/messages.yaml` 与 `src/` 不一致时补同步（它由 `devops/build.js` 复制，
 *     只跑 `tsc` 不会更新，漏了会打出旧文案甚至 `i18n not loaded`）。
 *   - 不代建目标目录、不代跑 `git flow init`（交互式分支模型配置，由人决定）。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(REPO_ROOT, 'bin', 'polaris.js');
const DIST_ENTRY = path.join(REPO_ROOT, 'dist', 'cli', 'index.js');
const I18N_SRC = path.join(REPO_ROOT, 'src', 'commands', 'i18n', 'messages.yaml');
const I18N_DIST = path.join(REPO_ROOT, 'dist', 'commands', 'i18n', 'messages.yaml');

/** 打印用法说明 */
function printUsage() {
  const header = readFileSync(fileURLToPath(import.meta.url), 'utf-8')
    .split('\n')
    .filter((line) => line.startsWith(' *'))
    .map((line) => line.replace(/^ \* ?/, ''))
    .join('\n');
  console.log(header);
}

/** 解析 argv：位置参数 + 具名选项；未知选项直接报错，不静默忽略 */
function parseArgs(argv) {
  const options = {
    target: '',
    build: 'auto',
    dryRun: false,
    /** 原样透传给 `polaris update` 的参数（已按 update 的选项名归一） */
    passthrough: [],
  };

  /** 取值型透传选项：脚本只做「有没有跟值」的校验，语义交给 update */
  const VALUE_OPTS = new Set(['--only', '--skip', '--lang', '--scope']);
  /** 布尔型透传选项 */
  const FLAG_OPTS = new Set(['--force', '--prune', '--json']);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        fail(`选项 ${arg} 缺少取值`);
      }
      i += 1;
      return value;
    };

    if (VALUE_OPTS.has(arg)) {
      options.passthrough.push(arg, next());
      continue;
    }
    if (FLAG_OPTS.has(arg)) {
      options.passthrough.push(arg);
      continue;
    }

    switch (arg) {
      case '-h':
      case '--help':
        printUsage();
        process.exit(0);
        break;
      case '--build':
        options.build = 'always';
        break;
      case '--no-build':
        options.build = 'never';
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      default:
        if (arg.startsWith('-')) fail(`未知选项 ${arg}`);
        if (options.target) fail(`只能指定一个目标项目（已有 ${options.target}）`);
        options.target = arg;
    }
  }

  if (!options.target) fail('缺少目标项目路径');
  return options;
}

/** 报错退出：统一前缀，退出码 2 表示用法问题 */
function fail(message) {
  console.error(`✗ ${message}`);
  console.error(
    '  用法: node devops/verify-prep.mjs <目标项目路径> [--build|--no-build] [--prune] ...',
  );
  process.exit(2);
}

/** 递归取目录内最新 mtime（毫秒）；目录不存在返回 0 */
function newestMtime(dir) {
  if (!existsSync(dir)) return 0;
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const mtime = entry.isDirectory() ? newestMtime(full) : statSync(full).mtimeMs;
    if (mtime > newest) newest = mtime;
  }
  return newest;
}

/** 执行命令并继承 stdio；失败即中止（退出码 1） */
function run(command, args, { dryRun }) {
  const line = [command, ...args].join(' ');
  if (dryRun) {
    console.log(`  [dry-run] ${line}`);
    return;
  }
  console.log(`→ ${line}`);
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    // Windows 上 pnpm 是 pnpm.cmd，必须经 shell 才能解析
    shell: process.platform === 'win32',
  });
  if (result.error) fail(`执行失败：${result.error.message}`);
  if (result.status !== 0) {
    console.error(`✗ 命令退出码 ${result.status}：${line}`);
    process.exit(1);
  }
}

const options = parseArgs(process.argv.slice(2));
const target = path.resolve(options.target);

if (!existsSync(target) || !statSync(target).isDirectory()) {
  fail(`目标项目目录不存在：${target}（本脚本不代建目录）`);
}
if (!existsSync(BIN)) fail(`找不到 ${BIN}，仓库结构不对？`);

console.log(`仓库: ${REPO_ROOT}`);
console.log(`目标: ${target}\n`);

// ---- 1. 构建判定 ----
const distExists = existsSync(DIST_ENTRY);
const srcNewest = newestMtime(path.join(REPO_ROOT, 'src'));
const distBuilt = distExists ? statSync(DIST_ENTRY).mtimeMs : 0;

let needBuild;
if (options.build === 'always') needBuild = true;
else if (options.build === 'never') needBuild = false;
else needBuild = !distExists || srcNewest > distBuilt;

if (options.build === 'never' && !distExists) {
  fail('指定了 --no-build，但 dist/cli/index.js 不存在，必须先构建');
}

if (needBuild) {
  const reason =
    options.build === 'always' ? '指定 --build' : distExists ? 'src 比 dist 新' : 'dist 缺失';
  console.log(`构建（原因：${reason}）`);
  run('pnpm', ['run', 'build'], { dryRun: options.dryRun });
} else {
  console.log('跳过构建（dist 不比 src 旧；只改 assets/ 时无需构建）');
}

// ---- 2. i18n 副本同步 ----
// build.js 会复制它，但 --no-build / 只跑 tsc 的场景不会；内容不一致就补一次。
if (existsSync(I18N_SRC) && existsSync(path.dirname(I18N_DIST))) {
  const same =
    existsSync(I18N_DIST) && readFileSync(I18N_DIST, 'utf-8') === readFileSync(I18N_SRC, 'utf-8');
  if (!same) {
    console.log('同步 dist/commands/i18n/messages.yaml（与 src 不一致）');
    if (!options.dryRun) {
      mkdirSync(path.dirname(I18N_DIST), { recursive: true });
      writeFileSync(I18N_DIST, readFileSync(I18N_SRC));
    }
  }
}

// ---- 3. 执行 polaris update ----
console.log('\n执行 polaris update（程序本体 + 资产，等效直接敲 `polaris update`）');
run(process.execPath, [BIN, 'update', target, ...options.passthrough], {
  dryRun: options.dryRun,
});

// ---- 4. 人工待办 ----
console.log('\n剩下需要人做的：');
console.log('  1. 为目标项目初始化 git flow（推荐用 Sourcetree）—— 不做的话 task-entry 会 exit 3');
console.log('  2. 核对安装结果：');
console.log(`     node ${BIN} doctor ${target}`);
console.log(`     node ${BIN} status ${target}`);
console.log(
  '  3. 端到端：在目标项目里跑一次入口技能，看 task-entry / state next / hooks 是否按新逻辑走',
);
