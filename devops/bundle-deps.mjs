#!/usr/bin/env node
/**
 * 把 npm tgz 的运行时依赖闭包打进包内（bundledDependencies），产出自包含 tgz。
 *
 * 定位：纯离线安装包（package.sh --full-offline）的构建工具。官方 tgz 只含本体，
 * `npm i -g <tgz>` 会为传递依赖实时查 registry——这是原 bundle「不是纯离线件」的根源。
 * 本工具把闭包物化进包内，使安装端 `npm i -g <tgz>` 完全不需要 npm registry（已实测
 * 以死端口 registry + `--offline` 断网安装 openspec / 运行成功验证）。
 *
 * 原理：解包 → `npm install --omit=dev --ignore-scripts` 物化闭包（构建机联网，可用
 * vendor 缓存与 npm 缓存兜底）→ package.json 写 bundledDependencies = dependencies ∪
 * optionalDependencies（声明面；npm pack 自动带上闭包子树）→ `npm pack --ignore-scripts`
 * 重打包 → 校验包内确含全部 bundled 依赖。bundledDependencies 不受 files 白名单限制。
 *
 * codegraph 的平台二进制是 optionalDependencies：物化闭包只装当前平台（单平台 ~300MB，
 * 六平台全打不可行），因此产物仅保证打包机同平台可用；异平台由 init 按 recommended
 * 级降级，不阻断。
 *
 * 用法:
 *   node devops/bundle-deps.mjs <in.tgz> --out <out.tgz> [--registry <url>]
 *
 * 退出码：0 成功；1 失败（stderr 说明）。
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** 脚本失败：打印原因并退出 1 */
function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

/** 解析命令行：位置参数 <in.tgz>，--out / --registry 选项 */
function parseArgs(argv) {
  const out = { registry: '', positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') out.outPath = argv[++i];
    else if (a === '--registry') out.registry = argv[++i] ?? '';
    else if (a === '--help' || a === '-h') out.help = true;
    else out.positional.push(a);
  }
  return out;
}

const parsed = parseArgs(process.argv.slice(2));
if (parsed.help || !parsed.outPath || parsed.positional.length !== 1) {
  console.log(
    [
      '用法: node devops/bundle-deps.mjs <in.tgz> --out <out.tgz> [--registry <url>]',
      '',
      '  <in.tgz>       输入 npm 包（官方 tgz 或本地 npm pack 产物）',
      '  --out <path>   输出自包含 tgz 的完整路径',
      '  --registry     物化闭包时的 npm 源（缺省用机器默认 ~/.npmrc）',
    ].join('\n'),
  );
  process.exit(parsed.help ? 0 : 1);
}

const inTgz = path.resolve(parsed.positional[0]);
const outTgz = path.resolve(parsed.outPath);
if (!fs.existsSync(inTgz)) fail(`输入不存在: ${inTgz}`);
if (!fs.statSync(inTgz).isFile()) fail(`输入不是文件: ${inTgz}`);

/** 按平台返回 npm 可执行名（Windows 用 .cmd，spawn 需经 shell） */
function npmExecutable() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

/**
 * 在 cwd 执行 npm 子命令。
 * win32 下 npm 是 .cmd，必须 shell:true 启动（与 src/core/deps/npm.ts 同一约束）。
 * @returns {string} stdout（capture 模式下）
 */
function runNpm(args, { cwd, capture = false }) {
  const res = spawnSync(npmExecutable(), args, {
    cwd,
    shell: process.platform === 'win32',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  });
  if (res.status !== 0) {
    fail(`npm ${args.join(' ')} 失败（exit ${res.status}）——检查网络/registry 后重试`);
  }
  return res.stdout ?? '';
}

/** 列出 node_modules 顶层包名，@scope 目录展开为 @scope/name */
function listTopLevelPackages(nodeModulesDir) {
  const names = [];
  for (const entry of fs.readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    if (entry.name.startsWith('@')) {
      for (const sub of fs.readdirSync(path.join(nodeModulesDir, entry.name), { withFileTypes: true })) {
        if (sub.isDirectory()) names.push(`${entry.name}/${sub.name}`);
      }
    } else {
      names.push(entry.name);
    }
  }
  return names;
}

/** 主流程：解包 → 物化闭包 → 标记 bundled → 重打包 → 校验 */
function main() {
  // ---- 1. 解包到临时目录 ----
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'polaris-bundle-'));
  try {
    const extract = spawnSync('tar', ['-xzf', inTgz, '-C', workRoot], { stdio: 'pipe' });
    if (extract.status !== 0) fail(`解包失败: ${inTgz}`);
    const pkgDir = path.join(workRoot, 'package');
    if (!fs.existsSync(path.join(pkgDir, 'package.json'))) {
      fail('tgz 内没有 package/package.json，不是 npm pack 产物');
    }

    // ---- 2. 物化运行时依赖闭包（--ignore-scripts：构建期不执行上游生命周期脚本；用户安装时照常执行） ----
    console.log(`==> 物化依赖闭包: ${path.basename(inTgz)}`);
    // 先删 root 的 devDependencies / peerDependencies 再安装：闭包只从 dependencies ∪
    // optionalDependencies 出发，这些字段对物化毫无贡献；保留反而会踩 npm arborist 的
    // peer-set 崩溃（--omit=dev + optional peer 组合下 buildIdealTree 抛
    // "Cannot read properties of null (reading 'edgesOut')"，vitest 的 peerOptional 可稳定复现）。
    const manifestPath = path.join(pkgDir, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    delete manifest.devDependencies;
    delete manifest.peerDependencies;
    delete manifest.peerDependenciesMeta;
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const installArgs = ['install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'];
    if (parsed.registry) installArgs.push('--registry', parsed.registry);
    runNpm(installArgs, { cwd: pkgDir });

    // ---- 3. bundledDependencies = 声明依赖 ∩ 物理安装 ----
    // 声明面取 dependencies ∪ optionalDependencies；再与 node_modules 物理安装求交集：
    // npm pack 对 bundled 列表里「声明了但未装上」的包会静默 exit 1（如 codegraph 异平台
    // 的 optional 二进制，物化时只装当前平台）。未物化的 optional 跳过后，异平台用户端
    // 安装时 npm 会自行尝试拉取并按 optional 语义容忍失败 —— 与「仅当前平台离线可用」的
    // 设计一致。也不做 node_modules 全量枚举：peerOptional / dev 残留物（如 @types/node）
    // 不在任何运行时闭包里，pack 会静默排除 → 校验必炸。
    const nodeModulesDir = path.join(pkgDir, 'node_modules');
    const declared = [
      ...new Set([
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.optionalDependencies ?? {}),
      ]),
    ];
    const installed = new Set(
      fs.existsSync(nodeModulesDir) ? listTopLevelPackages(nodeModulesDir) : [],
    );
    const bundled = declared.filter((name) => installed.has(name));
    const skipped = declared.filter((name) => !installed.has(name));
    if (skipped.length > 0) {
      console.log(`==> 跳过未物化的声明依赖（异平台 optional 二进制等）: ${skipped.join(', ')}`);
    }
    if (bundled.length === 0) {
      console.log('==> 无可打入的运行时依赖，原样复制');
      fs.copyFileSync(inTgz, outTgz);
      return;
    }
    manifest.bundledDependencies = [
      ...new Set([...(manifest.bundledDependencies ?? []), ...bundled]),
    ];
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    // scratch install 的 lock 不进包：它描述的是构建机闭包形态，用户端以 bundled 目录为准
    fs.rmSync(path.join(pkgDir, 'package-lock.json'), { force: true });

    // ---- 4. 重打包并落位 --out ----
    console.log(`==> 重打包（bundled ${bundled.length} 个直接依赖）...`);
    const packed = runNpm(['pack', '--ignore-scripts'], { cwd: pkgDir, capture: true })
      .split('\n')
      .filter(Boolean)
      .pop()
      ?.trim();
    if (!packed) fail('npm pack 没有输出 tarball 文件名');
    fs.mkdirSync(path.dirname(outTgz), { recursive: true });
    fs.renameSync(path.join(pkgDir, packed), outTgz);

    // ---- 5. 校验：tarball 必须包含全部 bundled 依赖的 package.json ----
    // bundledDependencies 不受 files 白名单限制是 npm 的文档行为，但上游若哪天改了
    // packlist 规则，缺一个依赖就等于离线安装悄悄破功——宁可在这里显式断言。
    const entries = new Set(
      execFileSync('tar', ['-tzf', outTgz], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
        .split('\n'),
    );
    const missing = bundled.filter((name) => !entries.has(`package/node_modules/${name}/package.json`));
    if (missing.length > 0) {
      fail(`重打包后包内缺少 bundled 依赖（files 白名单或 packlist 变更？）: ${missing.join(', ')}`);
    }

    const sizeMb = (fs.statSync(outTgz).size / 1024 / 1024).toFixed(1);
    console.log(`==> 完成: ${outTgz}（${sizeMb} MB，bundled ${bundled.length} 个直接依赖，断网可装）`);
  } finally {
    fs.rmSync(workRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

main();
