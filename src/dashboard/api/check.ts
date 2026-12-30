/**
 * 环境诊断 API（`GET /api/check`）：直接复用 `src/core/doctor.ts`。
 *
 * 只做一处映射：doctor 的 `'fail'` → 面板认的 `'error'`。
 * **不把 `'fail'` 透穿给前端** —— 面板侧的状态枚举是 `ok|warn|error`，
 * 两套词表在前端混用会静默错渲染。
 *
 * 旧实现是 5 条硬编码的 `existsSync`（检查 `polaris.meta.yaml` / `polaris.record.yaml` /
 * `openspec/polaris.yaml` 等）。那些路径已失实，整块替换。
 */
import type { InstallScope } from '../../core/domain/types.js';
import { DEFAULT_LANGUAGE } from '../../core/domain/languages.js';
import { loadPolarisConfig, type Languages } from '../../core/config/project-config.js';
import { runDiagnostics, type DiagnosticStatus } from '../../core/doctor.js';

export type CheckStatus = 'ok' | 'warn' | 'error';

export type CheckItem = {
  name: string;
  status: CheckStatus;
  description: string;
};

export type CheckResponse = {
  checks: CheckItem[];
  summary: { ok: number; warn: number; error: number };
};

/** doctor 状态 → 面板状态 */
function toCheckStatus(status: DiagnosticStatus): CheckStatus {
  if (status === 'fail') return 'error';
  // 'skip'（optional 依赖未装）面板无对应态，归入 ok —— 它按设计不构成问题，
  // 映射成 warn 会让可选组件缺失变成常态告警，反而淹掉真正的降级项
  if (status === 'skip') return 'ok';
  return status;
}

/** 取项目配置里的安装作用域与语言（影响 doctor 检查哪一套 skills、诊断文案输出语言） */
async function resolveCheckContext(projectRoot: string): Promise<{
  scope: InstallScope;
  lang: Languages;
}> {
  try {
    const config = await loadPolarisConfig(projectRoot);
    return {
      scope: config?.scope === 'global' ? 'global' : 'project',
      lang: config?.language ?? DEFAULT_LANGUAGE,
    };
  } catch {
    return { scope: 'project', lang: DEFAULT_LANGUAGE };
  }
}

/** 运行诊断 */
export async function runChecks(projectRoot: string): Promise<CheckResponse> {
  const { scope, lang } = await resolveCheckContext(projectRoot);
  const items = await runDiagnostics(projectRoot, scope, lang);
  const checks: CheckItem[] = items.map((item) => ({
    name: item.name,
    status: toCheckStatus(item.status),
    description: item.message,
  }));

  return {
    checks,
    summary: {
      ok: checks.filter((c) => c.status === 'ok').length,
      warn: checks.filter((c) => c.status === 'warn').length,
      error: checks.filter((c) => c.status === 'error').length,
    },
  };
}
