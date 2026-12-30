/**
 * 全局配置 `~/.polaris/polaris.yaml` 的生成：基于 polaris.example.yaml 模板，
 * 只写框架级配置（version / install-time / 安装通道），不记录已装组件。
 */
import { fileExists } from '../../utils/file-system.js';
import { localIso } from '../../utils/time.js';
import { removeYamlTopLevelKeys, writeYamlFromTemplate } from '../../utils/yaml-io.js';
import { getGlobalPolarisConfigSrc } from '../assets/manifest.js';
import { localPathComponentIds } from '../deps/registry.js';
import { readInstallSectionFromFile } from '../deps/channels.js';

/** 全局配置里已废弃的顶层键：旧版本曾在此写已装组件，与项目级 install-state 重复且会冻结 */
const DEPRECATED_GLOBAL_CONFIG_KEYS = ['plugins'] as const;

/**
 * 基于 polaris.example.yaml 生成全局 `~/.polaris/polaris.yaml`。
 *
 * 只写**框架级配置**（version / install-time / 安装通道）。这里不记录已装组件——
 * 组件按作用域落在各项目，记录在项目的 `.polaris/install-state.json`；
 * 全局配置记项目级组件会造成「全局写一份、项目写一份」的假多源。
 *
 * @param polarisGlobalConfigPath 全局配置路径
 * @param overwrite 为 true 时即使文件已存在也按模板重写
 */
export async function generatePolarisGlobalConfig(
  polarisGlobalConfigPath: string,
  overwrite: boolean = false,
): Promise<void> {
  const existed = await fileExists(polarisGlobalConfigPath);
  if (!overwrite && existed) {
    // 旧版本写进去的 plugins 段会一直留在用户机器上（含 `superpowers: failed` 这类
    // 把状态当版本的数据），顺手清掉；其余内容与注释不动
    await removeYamlTopLevelKeys(polarisGlobalConfigPath, DEPRECATED_GLOBAL_CONFIG_KEYS);
    return;
  }

  // overwrite 重写时保留既有 install: 段（install.sh/ps1 预种或用户手配的镜像/本地目录，
  // 不能随模板重置而丢失）
  const existingInstall = existed
    ? await readInstallSectionFromFile(polarisGlobalConfigPath)
    : null;

  // 始终从模板读，避免 overwrite 时读到旧目标
  await writeYamlFromTemplate(getGlobalPolarisConfigSrc(), polarisGlobalConfigPath, {
    keepComments: true,
    transform: (doc) => {
      doc.set('version', '0.1.0');
      doc.set('install-time', localIso());
      // 模板已不含 plugins；旧文件重写时也一并抹掉残留
      for (const key of DEPRECATED_GLOBAL_CONFIG_KEYS) {
        if (doc.has(key)) doc.delete(key);
      }
      if (existingInstall) {
        doc.setIn(['install', 'github-mirror'], existingInstall.githubMirror ?? '');
        doc.setIn(['install', 'npm-registry'], existingInstall.npmRegistry ?? '');
        // 组件清单从登记表派生：新增依赖自动获得 install.local-paths.<id> 配置位
        for (const id of localPathComponentIds()) {
          doc.setIn(['install', 'local-paths', id], existingInstall.localPaths[id] ?? '');
        }
      }
    },
  });
}
