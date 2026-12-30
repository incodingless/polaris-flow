/**
 * 点路径对象读写工具：`'a.b.c'` 形式的取值 / 赋值。
 * 供 task-state-entry 的 --set / 阶段块写入等「字段路径由 CLI 字符串给定」的场景使用。
 */

/** 按点路径读取嵌套对象字段；任一层非对象或缺失返回 undefined */
export function getByPath(obj: Record<string, unknown>, dotPath: string): unknown {
  let current: unknown = obj;
  for (const key of dotPath.split('.')) {
    if (!current || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** 按点路径写入嵌套对象字段（就地修改），中间层缺失时创建空对象 */
export function setByPath(obj: Record<string, unknown>, dotPath: string, value: unknown): void {
  const keys = dotPath.split('.');
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!current[key] || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key] as Record<string, unknown>;
  }
  current[keys[keys.length - 1]] = value;
}
