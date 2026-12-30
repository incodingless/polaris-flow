/**
 * install 域统一门面：编排入口 + 各子模块再导出。
 * 消费方一律 `from '.../core/lifecycle/install/index.js'` 导入，不再深路径混用。
 */
export {
  initPolarisConfig,
  installPolarisForPlatform,
  generatePolarisConfig,
  type PolarisInstallResult,
  type PolarisInstallOptions,
  type PlatformInstallResult,
} from './orchestrator.js';

export type { InstallState, InstallSourceEntry } from './install-state.js';
export { writeInstallState } from './install-state.js';
export { installSource } from './source-installer.js';

export { copyPolarisSkillsForPlatform } from '../../platform/skills.js';
export type { Assets } from '../../assets/manifest.js';
export { POLARIS_ASSET_KINDS } from '../../platform/types.js';
export type { CopyStats, PolarisAssetKind } from '../../platform/types.js';

export { copyPolarisRules, computeRuleDestPath } from '../../platform/rules.js';
export { copyPolarisAgents } from '../../platform/agents.js';
export { installPolarisHooksForPlatform, resolveHooksConfigPath } from '../../platform/hooks.js';
export { initializePolarisCommonLayout, initializeProjectLayout } from './layout.js';
export type { ProjectLayoutOption, CommonLayoutResult } from './layout.js';
export type { WorktreeContainerResult } from '../../runtime/worktree-container.js';
