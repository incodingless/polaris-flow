/**
 * assets/manifest.json 解析、语言资产路径解析，以及发布包 `assets/` 源路径助手。
 *
 * manifest 采用声明式映射（schema 见 assets/manifest.json）：
 * - `langContentDirs` / `sharedDirs` 每项为 `{source, target, routes?}`：source=源目录，target=抽象目标路径；
 * - target 支持 `skills`（技能树）、`skills/polaris/<rest>`（插件根子路径）、`skills/{$SKILL$}/<sub>`（每叶技能注入）、
 *   `agents` / `commands`（专用步骤 token）、`$PROGRAM$`（目标由程序代码指定，配置不描述）；
 * - `routes` 为目录级默认分发的精确覆写：列出的文件仅按 routes.target 发（`skills/<族>/<技能>`），
 *   未列出的文件按目录级 target 全量分发。
 */
import path from 'path';
import { fileURLToPath } from 'url';

import { fileExists, walkFilesSafe } from '../../utils/file-system.js';
import { readJson } from '../../utils/json-io.js';
import type { Languages } from '../config/project-config.js';
import { DEFAULT_LANGUAGE } from '../domain/languages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

//---------------------------------
//         发布包 assets 源
//---------------------------------

/** 返回发布包/仓库根下的 assets 目录 */
export function getAssetsDir(): string {
  return path.resolve(__dirname, '..', '..', '..', 'assets');
}

/** 返回 `assets/shared` */
export function getSharedDir(): string {
  return path.join(getAssetsDir(), 'shared');
}

/** 返回 `assets/shared/templates` */
export function getSharedTemplatesDir(): string {
  return path.join(getSharedDir(), 'templates');
}

/** 返回全局 polaris 模板源：`assets/shared/templates/polaris.example.yaml` */
export function getGlobalPolarisConfigSrc(): string {
  return path.join(getSharedTemplatesDir(), 'polaris.example.yaml');
}

/** 返回项目 config 模板源：`assets/shared/templates/config.example.yaml` */
export function getConfigExampleYamlSrc(): string {
  return path.join(getSharedTemplatesDir(), 'config.example.yaml');
}

/** 返回 workflow 模板源：`assets/shared/templates/workflow-template.yaml` */
export function getWorkflowTemplateYamlSrc(): string {
  return path.join(getSharedTemplatesDir(), 'workflow-template.yaml');
}

/** 返回任务 state 模板源：`assets/shared/templates/<filename>` */
export function getTaskStateTemplateSrc(filename: string): string {
  return path.join(getSharedTemplatesDir(), filename);
}

/**
 * 返回 shared .gitignore 模板源：`assets/shared/gitignore.template`。
 * 不直接叫 `.gitignore`：npm 发布永远剔除 .gitignore 文件，且全局 gitignore 也会把它挡在版本库外；
 * 安装时由调用方写出为 `.polaris/.gitignore`。
 */
export function getSharedGitignoreSrc(): string {
  return path.join(getSharedDir(), 'gitignore.template');
}

//---------------------------------
//         Manifest target 语法
//---------------------------------

/** 每技能注入占位符：target 中出现即表示逐叶技能分发 */
export const SKILL_SLOT = '{$SKILL$}';

/** 程序指定目标：安装器不做通用拷贝，由程序化处理器按源名直读（如 hooks 注册、MCP 合并） */
export const PROGRAM_TARGET = '$PROGRAM$';

/** 目录条目 target 的解析结果 */
export type DirTarget =
  | { kind: 'plugin-root'; rest: string }
  | { kind: 'per-skill'; sub: string }
  | { kind: 'skills-tree' }
  | { kind: 'dedicated'; name: 'agents' | 'commands' }
  | { kind: 'program' };

/**
 * 解析目录条目的抽象 target。
 * - `$PROGRAM$` → program
 * - `agents` / `commands` → dedicated（专用安装步骤自行按平台布局解析）
 * - `skills` → skills-tree（技能树，nested/flat 布局感知）
 * - `skills/polaris/<rest>` → plugin-root（插件根子路径，两种布局一致）
 * - `skills/{$SKILL$}/<sub>` → per-skill（逐叶技能注入，sub 为技能根下子目录）
 * 其余写法抛错（fail-fast，不做兜底）。
 */
export function parseDirTarget(target: string): DirTarget {
  const t = normalizeManifestPath(target);
  if (t === PROGRAM_TARGET) return { kind: 'program' };
  if (t === 'agents' || t === 'commands') return { kind: 'dedicated', name: t };
  if (t === 'skills') return { kind: 'skills-tree' };
  if (t === 'skills/polaris' || t.startsWith('skills/polaris/')) {
    return { kind: 'plugin-root', rest: t.slice('skills/polaris/'.length) };
  }
  const slotPath = `skills/${SKILL_SLOT}`;
  if (t === slotPath || t.startsWith(`${slotPath}/`)) {
    return { kind: 'per-skill', sub: t.slice(slotPath.length).replace(/^\//, '') };
  }
  throw new Error(
    `无法识别的 manifest target「${target}」：支持 $PROGRAM$ / agents / commands / skills / skills/polaris/<子路径> / skills/{$SKILL$}/<子路径>`,
  );
}

/**
 * 从 routes.target（`skills/<key>` 习语）取出叶技能 key。
 * `skills/` 为平台 skills 目录锚点，实际技能根由安装器按布局展开
 * （nested → `<ctx>/skills/polaris/<key>`；flat → `<ctx>/skills/polaris-<key>`）。
 */
export function skillKeyFromRouteTarget(target: string): string {
  const t = normalizeManifestPath(target);
  return t.startsWith('skills/') ? t.slice('skills/'.length) : t;
}

//---------------------------------
//         Manifest 解析
//---------------------------------

/** Manifest 中单个 hook 条目 */
export type HookConfig = {
  matcher: string;
  description: string;
};

/** 目录条目内的单文件路由：列出的文件仅按 target 清单分发（覆写目录级默认 target） */
export type RouteEntry = {
  source: string;
  target: string[];
};

/** `langContentDirs` / `sharedDirs` 条目：source 源目录，target 抽象目标，routes 可选精确覆写 */
export type ContentDirEntry = {
  source: string;
  target: string;
  routes?: RouteEntry[];
};

/** `sharedFiles` 条目：单文件声明（当前均为 `$PROGRAM$`，由程序化处理器直读） */
export type SharedFileEntry = {
  source: string;
  target: string;
};

/** assets/manifest.json 结构（原始声明，未装配） */
export type AssetManifest = {
  version: string;
  languages?: Array<{ id: string; name: string }>;
  langContentDirs: ContentDirEntry[];
  langFiles: string[];
  sharedDirs: ContentDirEntry[];
  sharedFiles?: SharedFileEntry[];
  /** 安装时跳过的路径：精确、`dir/name` 树下同名、或纯 basename（如 `README.md`） */
  ignoredFiles?: string[];
};

/**
 * 将 manifest 路径规范为 posix（trim、反斜杠→`/`、去首尾 `/`）。
 */
function normalizeManifestPath(raw: string): string {
  return raw.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

/**
 * 将 ignoredFiles 规范为 posix 路径集合（trim、反斜杠→`/`、去空）。
 */
export function normalizeIgnoredFiles(list: string[] | undefined): Set<string> {
  const out = new Set<string>();
  if (!list) return out;
  for (const raw of list) {
    const normalized = raw.trim().replace(/\\/g, '/');
    if (normalized) out.add(normalized);
  }
  return out;
}

/**
 * 归一化 routes：source/target posix 化，target 去重排序（指纹确定性）。
 * 空 target 清单合法（显式声明该文件不分发，压制默认全量复制）。
 */
export function normalizeRoutes(routes: RouteEntry[] | undefined): RouteEntry[] {
  if (!routes) return [];
  const out: RouteEntry[] = [];
  for (const route of routes) {
    const source = normalizeManifestPath(route.source ?? '');
    if (!source) continue;
    const targets = [
      ...new Set((route.target ?? []).map((t) => normalizeManifestPath(t)).filter(Boolean)),
    ].sort();
    out.push({ source, target: targets });
  }
  return out;
}

/**
 * 判断相对语言根 / shared 根的路径是否应忽略。
 * - 精确匹配：`skills/README.md`
 * - 仅 basename：`README.md` / `.DS_Store` → 任意目录下同名文件
 * - `dir/name`：该 dir 树下任意同名 basename（如 `skills/.DS_Store` → `skills/prd/.DS_Store`）
 */
export function isIgnoredAssetPath(relFromRoot: string, ignored: Set<string>): boolean {
  const rel = relFromRoot.replace(/\\/g, '/');
  if (!rel || ignored.size === 0) return false;
  if (ignored.has(rel)) return true;

  const base = rel.includes('/') ? rel.slice(rel.lastIndexOf('/') + 1) : rel;

  for (const pattern of ignored) {
    if (!pattern.includes('/')) {
      if (base === pattern) return true;
      continue;
    }
    const slash = pattern.lastIndexOf('/');
    const prefix = pattern.slice(0, slash);
    const patternBase = pattern.slice(slash + 1);
    if (base !== patternBase) continue;
    if (rel === pattern || rel.startsWith(`${prefix}/`)) return true;
  }
  return false;
}

export type AssetDir = {
  /** 源目录名（manifest 条目 source） */
  dir: string;
  /** 抽象目标（manifest 条目 target，经 posix 归一化） */
  target: string;
  /** 归一化后的文件级路由（覆写目录级默认分发） */
  routes: RouteEntry[];
  files: AssetFile[];
};

export type AssetFile = {
  shortPath: string;
  fullPath: string;
};

export type Assets = {
  langDirAssets: AssetDir[];
  langFileAssets: AssetFile[];
  sharedAssets: AssetDir[];
  sharedFileAssets: AssetFile[];
};

export async function loadManifestConfig(assetsDir: string): Promise<AssetManifest> {
  const manifestPath = path.join(assetsDir, 'manifest.json');
  if (!(await fileExists(manifestPath))) {
    throw new Error(`Manifest not found at ${manifestPath}`);
  }
  const manifest = await readJson<AssetManifest>(manifestPath);
  return manifest;
}

/** 读取 assets/manifest.json，按语言装配完整 assets（声明条目 + 已解析文件清单） */
export async function readAssets(lang: Languages = DEFAULT_LANGUAGE): Promise<Assets> {
  const assetsDir = getAssetsDir();
  const manifest = await loadManifestConfig(assetsDir);
  const ignored = normalizeIgnoredFiles(manifest.ignoredFiles);
  const langDirAssets = await collectDirAssets(
    path.join(assetsDir, lang),
    manifest.langContentDirs,
    ignored,
  );
  const langFileAssets = await collectFilePaths(
    path.join(assetsDir, lang),
    manifest.langFiles,
    ignored,
  );
  const sharedAssets = await collectDirAssets(getSharedDir(), manifest.sharedDirs, ignored);
  const sharedFileAssets = await collectFilePaths(
    getSharedDir(),
    (manifest.sharedFiles ?? []).map((entry) => entry.source),
    ignored,
  );
  return {
    langDirAssets,
    langFileAssets,
    sharedAssets,
    sharedFileAssets,
  };
}

/**
 * 按 manifest 条目收集源目录下的文件，返回带 target/routes 元数据的目录资产。
 * 源目录在当前语言包缺失时产出空 files（en 无 adapters/policies/agents 等属正常）。
 */
async function collectDirAssets(
  rootDir: string,
  entries: ContentDirEntry[],
  ignored: Set<string> = new Set(),
): Promise<AssetDir[]> {
  const dirs = new Array<AssetDir>();
  for (const entry of entries) {
    const source = normalizeManifestPath(entry.source);
    const scanRoot = path.join(rootDir, source);
    const files = new Array<AssetFile>();
    for (const file of await walkFilesSafe(scanRoot, scanRoot)) {
      const shortPath = file.replace(/\\/g, '/');
      if (isIgnoredAssetPath(`${source}/${shortPath}`, ignored)) {
        continue;
      }
      files.push({
        shortPath: file,
        fullPath: path.join(rootDir, source, file),
      });
    }
    dirs.push({
      dir: source,
      target: normalizeManifestPath(entry.target),
      routes: normalizeRoutes(entry.routes),
      files,
    });
  }
  return dirs;
}

/**
 * 收集根目录下的单文件资产；命中 ignored 的 shortPath 跳过。
 */
async function collectFilePaths(
  rootDir: string,
  files: string[],
  ignored: Set<string> = new Set(),
): Promise<AssetFile[]> {
  const assetFiles = new Array<AssetFile>();
  for (const file of files) {
    const shortPath = file.replace(/\\/g, '/');
    if (isIgnoredAssetPath(shortPath, ignored)) {
      continue;
    }
    assetFiles.push({
      shortPath: file,
      fullPath: path.join(rootDir, file),
    });
  }
  return assetFiles;
}
