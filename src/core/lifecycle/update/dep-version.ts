/**
 * 第三方依赖（openspec / superpowers / codegraph）的单包更新决策：记录中的已装版本 vs 上游最新版本
 * → `skip`（含原因）或 `install`。`update` 的依赖层据此决定是否重复安装 —— 判定本身无 IO，纯函数。
 */
import { isConcreteVersion, compareVersions } from '../../domain/version.js';

/** 单个依赖的更新决策 */
export type DepUpdateAction =
  | { kind: 'skip'; reason: 'up-to-date' | 'unreachable'; version: string | null }
  | { kind: 'install'; version: string | null };

/**
 * 更新决策：`--force` 一律安装；上游版本探不到或非具体 semver（占位符）→ 不可达跳过；
 * 已装版本不低于上游最新 → 幂等跳过；其余安装。
 */
export function resolveDepUpdateAction(
  installed: string | null,
  latest: string | null,
  force: boolean,
): DepUpdateAction {
  if (force) {
    return { kind: 'install', version: latest };
  }

  if (latest === null || !isConcreteVersion(latest)) {
    return { kind: 'skip', reason: 'unreachable', version: installed };
  }

  if (
    installed !== null &&
    isConcreteVersion(installed) &&
    compareVersions(latest, installed) <= 0
  ) {
    return { kind: 'skip', reason: 'up-to-date', version: installed };
  }

  return { kind: 'install', version: latest };
}
