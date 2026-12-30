/**
 * init 结果汇总分类：按依赖重要度（required / recommended / optional）与 Polaris 自身
 * 安装状态分组，供终端摘要与 JSON 输出共用。纯函数，无 IO。
 */
import {
  DEPENDENCIES,
  type DependencyRequiredness,
  type DependencySpec,
} from '../../deps/registry.js';

export type InstallStatus = 'installed' | 'skipped' | 'failed';

/** init 单个平台的安装结果 */
export type InitPlatformResult = {
  baseDir: string;
  platformId: string;
  platformName: string;
  /**
   * 外部依赖的安装状态，键为 registry 的 depId。
   * Polaris 自身不在此列——它按平台分发资产，状态见 `polaris` 字段。
   */
  dependencies: Record<string, InstallStatus>;
  polaris: InstallStatus;
  skills: { copied: number; skipped: number };
  commands: { copied: number; skipped: number };
  agents: { copied: number; skipped: number };
  rules: { copied: number; skipped: number };
  hooks: { installed: boolean; reason?: string };
};

/**
 * 汇总分类。
 *
 * 失败按依赖重要度分组：`required` 缺失视为安装失败，`recommended` / `optional`
 * 缺失只提示——这个分级来自登记表，不再藏在各组件自己的代码分支里。
 */
export function classifyInitSummary(results: InitPlatformResult[]): {
  installed: InitPlatformResult[];
  skipped: InitPlatformResult[];
  requiredFailed: DependencySpec[];
  recommendedFailed: DependencySpec[];
  optionalFailed: DependencySpec[];
  polarisFailed: InitPlatformResult[];
} {
  const failedIds = new Set<string>();
  for (const result of results) {
    for (const [id, status] of Object.entries(result.dependencies)) {
      if (status === 'failed') failedIds.add(id);
    }
  }

  const byLevel = (level: DependencyRequiredness): DependencySpec[] =>
    DEPENDENCIES.filter((dep) => dep.requiredness === level && failedIds.has(dep.id));

  return {
    installed: results.filter(
      (r) =>
        r.polaris === 'installed' ||
        Object.values(r.dependencies).some((status) => status === 'installed'),
    ),
    skipped: results.filter(
      (r) =>
        r.polaris === 'skipped' &&
        Object.values(r.dependencies).every((status) => status === 'skipped'),
    ),
    requiredFailed: byLevel('required'),
    recommendedFailed: byLevel('recommended'),
    optionalFailed: byLevel('optional'),
    polarisFailed: results.filter((r) => r.polaris === 'failed'),
  };
}
