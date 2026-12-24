/**
 * root 运行守卫：init / uninstall 共用的 uid 判定单点。
 *
 * init 以 root 运行会把 .polaris/ 与平台目录写成 root 归属（普通用户之后改不了）；
 * uninstall 的框架卸载则相反——必须 root 才能清理全局安装。两侧的「是否 root」判定
 * 同源（process.getuid，Windows 无此 API 恒为非 root），只在此处实现一份。
 */

/**
 * root 拦截判定（纯函数，便于单测）。
 * @param uid `process.getuid()` 的结果；Windows 上为 undefined
 * @param allowRoot `POLARIS_ALLOW_ROOT` 环境变量值
 * @returns 'block' 表示拒绝执行
 */
export function evaluateRootGuard(
  uid: number | undefined,
  allowRoot: string | undefined,
): 'allow' | 'block' {
  if (uid !== 0) return 'allow';
  return allowRoot === '1' ? 'allow' : 'block';
}

/** 当前进程是否以 root 运行（Windows 无 getuid，恒为 false） */
export function isRunningAsRoot(): boolean {
  return process.getuid?.() === 0;
}
