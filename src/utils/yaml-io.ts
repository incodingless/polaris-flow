/**
 * YAML 文件读写：对象落盘、按模板渲染后分发、保注释就地 patch。
 * 模板分发统一走 `renderYamlTemplate` / `writeYamlFromTemplate`，由 `keepComments` 决定是否保留源注释。
 */
import { readFile, writeFile } from 'fs/promises';
import { readFileSync } from 'fs';
import path from 'path';
import { parse, parseDocument, stringify as stringifyYaml, type Document } from 'yaml';

import { ensureDir, fileExists } from './file-system.js';

/**
 * 读 YAML 文件为对象；文件缺失、解析失败或顶层不是普通对象时返回 fallback。
 * 统一「exists → readFile → parseYaml → 校验 → catch → fallback」样板，全仓 YAML 读点收敛于此。
 */
export async function readYamlObjectOrEmpty<T>(filePath: string, fallback: T): Promise<T> {
  if (!(await fileExists(filePath))) {
    return fallback;
  }
  try {
    const parsed: unknown = parse(await readFile(filePath, 'utf-8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

/**
 * `readYamlObjectOrEmpty` 的同步变体（dashboard 扫描链路 / 锁文件等同步读点使用）。
 */
export function readYamlObjectOrEmptySync<T>(filePath: string, fallback: T): T {
  let text: string;
  try {
    text = readFileSync(filePath, 'utf-8');
  } catch {
    return fallback;
  }
  try {
    const parsed: unknown = parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

/**
 * 读 YAML 文件为对象；文件缺失返回 `{}`，解析失败**抛错**。
 * 与 `readYamlObjectOrEmpty` 的差异：损坏文件不允许静默变空 —— 调用方（如
 * task-state-entry 的 RMW 写链路）需要把「读不出」显式报给用户，而不是拿空对象覆盖写回。
 */
export async function readYamlObjectOrThrow(filePath: string): Promise<Record<string, unknown>> {
  if (!(await fileExists(filePath))) {
    return {};
  }
  const text = await readFile(filePath, 'utf-8');
  const parsed: unknown = parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  return parsed as Record<string, unknown>;
}

/**
 * 把对象写回 YAML：文件存在且可解析时走保注释 patch（`patchYamlFile`），未涉及字段的
 * 注释原样保留；否则（新建 / 原文损坏）退化为普通序列化，不掩盖错误（读端的检测逻辑负责报）。
 * 写前确保父目录存在。
 */
export async function writeYamlObjectPreservingComments(
  filePath: string,
  value: Record<string, unknown>,
): Promise<void> {
  await ensureDir(path.dirname(filePath));
  const patched =
    (await fileExists(filePath)) &&
    (await patchYamlFile(filePath, (doc) => {
      for (const { path: p, value: v } of flattenLeafPaths(value)) {
        if (p.length > 0) doc.setIn(p, v);
      }
    }));
  if (!patched) {
    await writeYamlFile(filePath, value);
  }
}

/**
 * 把嵌套对象摊平成「叶子路径 → 值」列表（对象递归下钻，数组/标量视为叶子）。
 * 供保注释 patch 写回（patchYamlFile 的 setIn 序列）等场景使用。
 */
export function flattenLeafPaths(
  value: unknown,
  prefix: string[] = [],
  out: Array<{ path: string[]; value: unknown }> = [],
): Array<{ path: string[]; value: unknown }> {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      flattenLeafPaths(child, [...prefix, key], out);
    }
    return out;
  }
  out.push({ path: prefix, value });
  return out;
}

/**
 * 就地 patch YAML 文件并保留注释：读 Document → mutator 改数据节点 → 整文写回。
 * mutator 通过 `setIn` 修改 `Document`（点路径写法见 `utils/dotted-path.ts` 的对象变体）。
 * @returns 是否写回了文件（文件不存在或解析失败时不写）
 */
export async function patchYamlFile(
  filePath: string,
  mutator: (doc: Document) => void,
): Promise<boolean> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf-8');
  } catch {
    return false;
  }

  let doc: Document;
  try {
    doc = parseDocument(text, { keepSourceTokens: true });
  } catch {
    return false;
  }

  mutator(doc);
  const out = String(doc);
  await writeFile(filePath, out.endsWith('\n') ? out : `${out}\n`, 'utf-8');
  return true;
}

/**
 * 从 YAML 模板渲染落盘内容时的选项 */
export type YamlTemplateOptions = {
  /** 为 true 时保留模板注释；为 false 时只写出数据节点 */
  keepComments: boolean;
  /** 写出前改文档（设字段、删键）。保留注释时，注释仍锚在原节点上 */
  transform?: (doc: Document) => void;
};

/**
 * 将对象序列化为 YAML 并写入文件（末尾保证换行），必要时创建父目录。
 */
export async function writeYamlFile(filePath: string, value: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  const text = stringifyYaml(value, { lineWidth: 0 });
  await writeFile(filePath, text.endsWith('\n') ? text : `${text}\n`, 'utf-8');
}

/**
 * 把 YAML 模板文本渲染成待写入字符串。
 * 保留注释且不改文档时原样返回（注释和空白都不动）。
 * 需要改字段时解析成 Document：`keepComments` 为 true 则序列化时留下注释，为 false 则只输出数据。
 */
export function renderYamlTemplate(templateText: string, options: YamlTemplateOptions): string {
  if (options.keepComments && !options.transform) {
    return templateText.endsWith('\n') ? templateText : `${templateText}\n`;
  }
  const doc = parseDocument(
    templateText,
    options.keepComments ? { keepSourceTokens: true } : undefined,
  );
  options.transform?.(doc);
  const text = options.keepComments ? String(doc) : stringifyYaml(doc.toJS(), { lineWidth: 0 });
  return text.endsWith('\n') ? text : `${text}\n`;
}

/**
 * 读取 YAML 模板，按 `keepComments` 渲染后写入目标路径，并创建父目录。
 */
export async function writeYamlFromTemplate(
  srcPath: string,
  destPath: string,
  options: YamlTemplateOptions,
): Promise<void> {
  const templateText = await readFile(srcPath, 'utf-8');
  const text = renderYamlTemplate(templateText, options);
  await ensureDir(path.dirname(destPath));
  await writeFile(destPath, text, 'utf-8');
}

/**
 * 就地删除 YAML 文件里的顶层键，保留注释与其余内容。
 *
 * 用于清理已废弃的配置键。只在目标键确实存在时才写回——避免无谓改写用户文件
 * （改写会动 mtime，也可能让编辑器里的未保存改动产生冲突）。
 *
 * @returns 是否发生了写入
 */
export async function removeYamlTopLevelKeys(
  filePath: string,
  keys: readonly string[],
): Promise<boolean> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf-8');
  } catch {
    return false;
  }

  let doc: Document;
  try {
    doc = parseDocument(text, { keepSourceTokens: true });
  } catch {
    // 用户手改坏了：交给 doctor 报，不在这里掩盖
    return false;
  }

  const present = keys.filter((key) => doc.has(key));
  if (present.length === 0) return false;

  for (const key of present) {
    doc.delete(key);
  }
  const out = String(doc);
  await writeFile(filePath, out.endsWith('\n') ? out : `${out}\n`, 'utf-8');
  return true;
}
