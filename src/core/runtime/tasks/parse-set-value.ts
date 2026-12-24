/**
 * task-state-entry `--set` 参数的值语法解析（纯函数，无 IO）。
 *
 * CLI 值语法的唯一实现：`true/false/null/@now/数字/JSON 字面量/引号剥离`。
 * 技能传参的写法约定见 `assets/zh/skills/reference/` 的 task-state-entry 条目。
 */
import { localIso } from '../../../utils/time.js';

/** task-state-entry 参数错误（缺参 / 语法非法）；运行入口统一转 exitCode 3 */
export class TaskStateEntryParamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskStateEntryParamError';
  }
}

/**
 * 解析 --set 右侧值：true/false/null/数字/@now/其余当字符串。
 */
export function parseSetValue(raw: string): unknown {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  // `@now` → 当前本地时区 ISO 时间戳：技能无需再拼 `$(date …)`（bash 语法，Windows 原生终端不可用）
  if (raw === '@now') return localIso();
  if (raw === '') return '';
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (!Number.isNaN(n)) return n;
  }
  // JSON 字面量（数组 / 对象）：`--set 'workflow.signals=["D1","D3"]'`。
  // 缺此分支时数组只会被当字符串写入 —— 读端拿到 `'["D1","D3"]'` 而非数组。
  if ((raw.startsWith('[') && raw.endsWith(']')) || (raw.startsWith('{') && raw.endsWith('}'))) {
    try {
      return JSON.parse(raw);
    } catch {
      // 非法 JSON：继续按普通字符串处理（仍有下面的引号剥离）
    }
  }
  // 去掉一层引号
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }
  return raw;
}

/** 解析 path=value */
export function parseSetAssignment(raw: string): { path: string; value: unknown } {
  const eq = raw.indexOf('=');
  if (eq <= 0) {
    throw new TaskStateEntryParamError(`非法 --set（须为 path=value）: ${raw}`);
  }
  return { path: raw.slice(0, eq), value: parseSetValue(raw.slice(eq + 1)) };
}
