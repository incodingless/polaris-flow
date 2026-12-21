/**
 * 全局项目注册表（`~/.polaris/projects.json`）：登记「使用 polaris-flow 的项目」。
 * （runtime 层：带持久化 I/O 的运行时模块，纯领域类型归 domain 层。）
 *
 * 唯一真相在本文件；`src/dashboard/api/projects.ts` 只是传输层薄壳，把这里的能力
 * 暴露成 HTTP 接口。`polaris init`（project 范围、Polaris 装成）也会经由
 * `registerProject` 自动登记，免去用户再到 Dashboard 手动添加。
 *
 * 条目形状（持久化）：{ id, name, path, createdAt }，外加全局唯一的 defaultProjectId。
 * `stale` 是运行期判定，每次读时算、不落盘。
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';

import { getPolarisConfigPath } from '../assets/polaris-paths.js';

/** 注册表条目（持久化形状） */
export interface ProjectItem {
  id: string;
  name: string;
  path: string;
  createdAt: string;
}

/**
 * 面向界面的形状：在持久化字段上叠加运行期判定（不写回文件）。
 *
 * 为什么不把 stale 存进注册表：它是「当下这一刻成立与否」的事实，存下来就会变旧，
 * 而变旧的表现是「目录早就回来了、面板还标着失效」。每次读时算，永远准。
 */
export interface ProjectView extends ProjectItem {
  /** 目录不存在，或不再是 polaris-flow 项目 */
  stale: boolean;
  /** stale 的原因；正常时为空串 */
  reason: string;
}

interface ProjectsData {
  projects: ProjectItem[];
  /** 全局唯一的默认项目 ID */
  defaultProjectId?: string | null;
}

/**
 * 注册表文件位置。
 *
 * 支持 `POLARIS_PROJECTS_FILE` 覆盖：**单测必须用它**，否则会往用户真实的
 * `~/.polaris/projects.json` 里写测试数据。刻意做成函数而不是常量 ——
 * 常量在模块加载时求值，测试来不及设环境变量。
 */
function projectsFile(): string {
  return process.env.POLARIS_PROJECTS_FILE?.trim() || join(homedir(), '.polaris', 'projects.json');
}

function readProjects(): ProjectsData {
  const file = projectsFile();
  if (!existsSync(file)) {
    return { projects: [] };
  }
  try {
    const raw = readFileSync(file, 'utf8');
    return JSON.parse(raw) as ProjectsData;
  } catch {
    return { projects: [] };
  }
}

function writeProjects(data: ProjectsData): void {
  const file = projectsFile();
  const dir = dirname(file);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(file, JSON.stringify(data, null, 2));
}

/** 判定一项是否失效，并给出可读原因 */
function inspect(project: ProjectItem): ProjectView {
  if (!existsSync(project.path)) {
    return { ...project, stale: true, reason: '目录不存在' };
  }
  if (!existsSync(getPolarisConfigPath(project.path))) {
    return { ...project, stale: true, reason: '不是 polaris-flow 项目（缺 .polaris/config.yaml）' };
  }
  return { ...project, stale: false, reason: '' };
}

/**
 * 列出注册项目。**失效项照常返回并标记，不自动删除** —— 目录可能是临时移走的，
 * 自动清理会丢掉用户自己加进来的选择；删除只能是用户的动作。
 */
export function listProjects(_projectRoot: string): {
  projects: ProjectView[];
  defaultProjectId: string | null;
} {
  const store = readProjects();
  const defaultProjectId = store.defaultProjectId ?? null;
  const validDefault =
    defaultProjectId && store.projects.some((p) => p.id === defaultProjectId)
      ? defaultProjectId
      : null;
  return { projects: store.projects.map(inspect), defaultProjectId: validDefault };
}

/** 注册表共用的「目录是否为 polaris-flow 项目」判据（与 GET /api/check-initialized 同源） */
function isPolarisProject(projectPath: string): boolean {
  return existsSync(getPolarisConfigPath(projectPath));
}

/** 新增一个注册条目（dashboard 手动添加入口；带用户可读的校验错误信息） */
export function addProject(body: string): { project?: ProjectView; error?: string } {
  let data: { name?: string; path?: string };
  try {
    data = JSON.parse(body) as { name?: string; path?: string };
  } catch {
    return { error: '无效的 JSON 请求体' };
  }
  if (!data.name || !data.name.trim()) {
    return { error: '项目别名不能为空' };
  }
  if (!data.path || !data.path.trim()) {
    return { error: '项目路径不能为空' };
  }
  const projectPath = data.path.trim();
  if (!existsSync(projectPath)) {
    return { error: `目录不存在: ${projectPath}` };
  }
  // D4 的语义是「使用 polaris-flow 的项目」，所以这里必须校验已 init ——
  // 只校验「目录存在」会让任意目录都能进注册表，之后每个面板都展现空列表。
  if (!isPolarisProject(projectPath)) {
    return {
      error: `该目录不是 polaris-flow 项目（未找到 .polaris/config.yaml）: ${projectPath}。请先在该目录执行 polaris init`,
    };
  }

  const store = readProjects();
  if (store.projects.some((p) => p.path === projectPath)) {
    return { error: '该项目路径已存在' };
  }

  const project: ProjectItem = {
    id: randomUUID(),
    name: data.name.trim(),
    path: projectPath,
    createdAt: new Date().toISOString(),
  };

  store.projects.push(project);
  if (!store.defaultProjectId || !store.projects.some((p) => p.id === store.defaultProjectId)) {
    store.defaultProjectId = project.id;
  }
  writeProjects(store);

  return { project: inspect(project) };
}

/**
 * `polaris init` 成功后的自动登记入口。
 *
 * 与 `addProject` 的差别只在入参与幂等语义：别名取目录名（用户之后可在 Dashboard 改），
 * 路径已登记时视为成功（重复 init / 重装不该报错也不该改用户已改过的别名）。
 * 校验与 addProject 同源：目录必须存在且已是 polaris-flow 项目。
 */
export function registerProject(input: { path: string; name?: string }): {
  status: 'registered' | 'exists';
  project?: ProjectItem;
  error?: string;
} {
  const projectPath = input.path?.trim();
  if (!projectPath) {
    return { status: 'registered', error: '项目路径不能为空' };
  }
  if (!existsSync(projectPath)) {
    return { status: 'registered', error: `目录不存在: ${projectPath}` };
  }
  if (!isPolarisProject(projectPath)) {
    return {
      status: 'registered',
      error: `该目录不是 polaris-flow 项目（未找到 .polaris/config.yaml）: ${projectPath}`,
    };
  }

  const store = readProjects();
  const existing = store.projects.find((p) => p.path === projectPath);
  if (existing) {
    return { status: 'exists', project: existing };
  }

  const name = input.name?.trim() || basename(projectPath) || projectPath;
  const project: ProjectItem = {
    id: randomUUID(),
    name,
    path: projectPath,
    createdAt: new Date().toISOString(),
  };

  store.projects.push(project);
  if (!store.defaultProjectId || !store.projects.some((p) => p.id === store.defaultProjectId)) {
    store.defaultProjectId = project.id;
  }
  writeProjects(store);

  return { status: 'registered', project };
}

export function removeProjectById(id: string): { ok?: boolean; error?: string } {
  if (!id?.trim()) {
    return { error: '缺少项目 ID' };
  }

  const store = readProjects();
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { error: '项目不存在' };
  }

  const removedId = store.projects[idx]!.id;
  store.projects.splice(idx, 1);
  if (store.defaultProjectId === removedId) {
    store.defaultProjectId = store.projects[0]?.id ?? null;
  }
  writeProjects(store);

  return { ok: true };
}

/**
 * 路径归一：优先 realpath（穿透符号链接，如 macOS 的 /tmp → /private/tmp；
 * process.cwd() 返回的是真实路径而注册表里存的可能是链接形式），
 * 目录不存在（realpath 失败）时退回 path.resolve（只做规范化）。
 */
function normalizeProjectPath(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

/**
 * `polaris remove` 成功后的注销入口：按项目路径移除注册条目。
 *
 * 与 `registerProject` 对称：路径未登记时视为成功（幂等，重复 remove 不报错）。
 * 路径按 realpath/resolve 归一后比较（容忍软链形式、尾斜杠 / 相对形式的登记差异）；
 * 被移除条目若是 defaultProjectId，顺延到剩余首项（与 removeProjectById 同语义）。
 */
export function unregisterProject(input: { path: string }): {
  status: 'removed' | 'not-registered';
  error?: string;
} {
  const projectPath = input.path?.trim();
  if (!projectPath) {
    return { status: 'not-registered', error: '项目路径不能为空' };
  }

  const target = normalizeProjectPath(projectPath);
  const store = readProjects();
  const idx = store.projects.findIndex((p) => normalizeProjectPath(p.path) === target);
  if (idx === -1) {
    return { status: 'not-registered' };
  }

  const [removed] = store.projects.splice(idx, 1);
  if (removed && store.defaultProjectId === removed.id) {
    store.defaultProjectId = store.projects[0]?.id ?? null;
  }
  writeProjects(store);

  return { status: 'removed' };
}

export function deleteProject(body: string): { ok?: boolean; error?: string } {
  if (!body?.trim()) {
    return { error: '缺少项目 ID' };
  }

  let data: { id?: string };
  try {
    data = JSON.parse(body) as { id?: string };
  } catch {
    return { error: '无效的 JSON 请求体' };
  }

  if (!data.id) {
    return { error: '缺少项目 ID' };
  }

  return removeProjectById(data.id);
}

/** 设置默认项目（全局互斥） */
export function setDefaultProject(body: string): {
  ok?: boolean;
  defaultProjectId?: string;
  error?: string;
} {
  const data = JSON.parse(body) as { id?: string };
  if (!data.id) {
    return { error: '缺少项目 ID' };
  }

  const store = readProjects();
  if (!store.projects.some((p) => p.id === data.id)) {
    return { error: '项目不存在' };
  }

  store.defaultProjectId = data.id;
  writeProjects(store);

  return { ok: true, defaultProjectId: data.id };
}
