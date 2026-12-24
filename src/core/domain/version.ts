/**
 * 版本串的合规判定、比较与提取（domain 层）：纯函数、无 I/O，供 update 判定、
 * doctor 基线比较、git tag 过滤、CLI 输出解析等场景公用。不含 Polaris 自身的
 * 版本读取与 registry 检查（那部分属 lifecycle/version）。
 */

/** 版本字符串可作 semver 比较（去掉 `v` 前缀、形如 x.y.z…；`local`/`HEAD`/`npx-latest` 均不可比） */
export function isConcreteVersion(version: string): boolean {
  return /^\d+\.\d+\.\d+/.test(version.trim().replace(/^v/, ''));
}

/**
 * 比较两个 semver 版本字符串。
 * 若 a > b 返回正数，a < b 返回负数，相等返回 0。
 */
export function compareVersions(a: string, b: string): number {
  const parseParts = (v: string): number[] =>
    v
      .replace(/^v/, '')
      .split('.')
      .map((part) => {
        const numeric = parseInt(part, 10);
        return Number.isNaN(numeric) ? 0 : numeric;
      });

  const partsA = parseParts(a);
  const partsB = parseParts(b);
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) {
      return numA - numB;
    }
  }

  return 0;
}

/**
 * 从命令行输出里取出第一个 semver。
 *
 * 不同 CLI 的 `--version` 输出格式不一（`1.7.0` / `openspec 1.7.0` / `v1.7.0-beta.1`），
 * 统一用正则抓取而不是按前缀切片。取不到返回 null —— 调用方必须据此放弃判断，
 * 不要猜一个版本来比较。
 */
export function extractSemver(raw: string): string | null {
  const match = raw.match(/\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/);
  return match ? match[0] : null;
}
