/**
 * SessionStart hook 核心逻辑：环境自检、依赖 WARN、session_id、评审 agent model 注入、
 * 工作目录映射（workDirs：task_id → worktree 感知工作根）推导。
 * 由 `polaris session-start` CLI 与 node 入口 session-start.mjs 调用。
 */
import { randomBytes } from 'crypto';
import { mkdir, readFile, writeFile, appendFile } from 'fs/promises';
import path from 'path';

import {
  getPolarisConfigPath,
  loadPolarisConfig,
  resolveReviewAgentModel,
} from '../config/polaris-project-config.js';
import {
  getLocksDir,
  getPolarisDir,
  getPolarisGitignorePath,
  getSessionIdPath,
  getSessionsDir,
  getWorkflowConfigPath,
} from '../assets/polaris-paths.js';
import { fileExists } from '../../utils/file-system.js';
import { writeYamlFromTemplate } from '../../utils/yaml-io.js';
import { createHookIo, type HookIo } from './hook-io.js';
import { getTaskList, loadWorkflowState, WORKFLOW_TASK_KINDS } from '../config/workflow-state.js';
import { loadTaskState } from '../config/task-state.js';
import {
  checkPluginPresence,
  getInstallHints,
  type PluginPresenceOptions,
} from '../integrations/detect.js';
import {
  PLATFORMS,
  Platform,
  getPlatformSkillsDir,
  normalizeHostForm,
  type HostForm,
} from '../platform/platforms.js';
import { getPolarisPluginRootPath } from '../assets/layout.js';

export { resolveReviewAgentModel } from '../config/polaris-project-config.js';

const GITIGNORE_ENTRIES = [
  '.cache/',
  '.locks/',
  'deepreads/',
  'metrics/',
  'workflow.yaml',
  'tasks/',
  'testcases/',
  'archive/',
  'overrides.log',
] as const;

/**
 * 需要按 `config` 的挑战者 / 评审模型注入 model 的**评审类** agent 清单。
 * 只放评审与挑战角色：撰写（`openspec-artifact-generate-agent`）与机械终检
 * （`openspec-artifact-mechanical-check-agent`）用各自 frontmatter 的撰写模型，
 * 注入挑战者模型会改错模型。
 * 名单必须与 `assets/zh/agents/` 下的实际文件名一一对应——多一个（已改名/删除）
 * 则每次会话报一条 warn，少一个则该 agent 永远吃硬编码 model。
 */
const REVIEW_AGENTS = [
  'openspec-artifact-review-agent',
  'detailed-design-review-agent',
  'tasks-review-agent',
  'openspec-ov-review-agent',
] as const;

/** SessionStart 解析出的仓库 / 平台路径（供 commands 注入 Agent，不自行拼接） */
export type SessionStartPaths = {
  repoRoot: string;
  platformId: string;
  contextDir: string;
  pluginRoot: string;
  /**
   * 技能安装根绝对路径（`<contextDir>/skills`）。
   * SKILL.md 内 `./` 相对引用的解析锚点：flat 布局下技能目录 = `${skillsRoot}/<frontmatter name>`。
   */
  skillsRoot: string;
  /**
   * 会话工作目录映射（worktree 感知）：key = 在途任务 `task_id`，value = 该任务的工作根——
   * 首选 state.yaml `work_dir`；为空回退游标 `worktree_path` 非空（已启用 worktree）→ worktree 根；
   * 仍空 → 主仓根。
   * 仅是启动时刻快照：任务交接的 `work_dir` / `worktree_path` / `state.yaml: git.isolation` 是唯一真相，冲突以任务为准。
   */
  workDirs: Record<string, string>;
  /**
   * 宿主形态（`ide` | `cli`）。来源于 `.polaris/config.yaml` 的 `host_form`；
   * 未声明或无法解析 → `null`（消费方降级为双形式压缩提示）。
   * 语义见 `docs/specs/2026-09-22-context-boundary-and-compaction-design.md` §5.6.3。
   */
  hostForm: HostForm | null;
};

export type SessionStartResult = {
  warnCount: number;
  failCount: number;
  /** 与 hook 契约一致：有 WARN/FAIL 则为 1 */
  exitCode: number;
  /** 已解析到平台且算出 pluginRoot 时给出 */
  paths?: SessionStartPaths;
};

export type SessionStartOptions = {
  /** 平台 ID，如：claude、trae、cursor等；由 commands 层 resolve 后传入，缺省则 FAIL */
  platformId?: string;
  /** 项目根目录，默认 process.cwd() */
  projectPath?: string;
  /** 宿主 stdin 提供的 session_id；缺省则本地生成 */
  sessionId?: string;
  /** 可注入 IO，便于测试 */
  io?: HookIo;
  /** 可注入 PPID，便于测试 */
  ppid?: number;
  /** 透传给 plugin 探测（隔离 HOME / PATH CLI） */
  pluginPresence?: PluginPresenceOptions;
};

/**
 * 生成 session_id：UTC ISO 秒级时间戳 + 6 位 hex。
 */
export function createSessionId(now: Date = new Date()): string {
  const utc = now.toISOString().slice(0, 19);
  const suffix = randomBytes(3).toString('hex');
  return `${utc}-${suffix}`;
}

/**
 * 检查 superpowers；缺失记 ERROR。
 */
async function checkSuperpowers(
  io: HookIo,
  platform: Platform,
  repoRoot: string,
  presenceOpts?: PluginPresenceOptions,
): Promise<boolean> {
  const presence = await checkPluginPresence(platform, 'superpowers', repoRoot, presenceOpts);
  if (presence.ok) {
    io.ok('superpowers found');
    return true;
  }
  io.warn(
    'superpowers plugin not found — polaris-flow 多数 skill 依赖 superpowers 的 subagent 派发能力',
  );
  io.hint('要求版本：superpowers >= 4.0.0');
  io.hint('安装方式（宿主 plugin，hook 不代为安装）：');
  for (const line of getInstallHints(platform.id, 'superpowers')) {
    io.hint(line);
  }
  return false;
}

/**
 * 检查 openspec；缺失记 ERROR。
 */
async function checkOpenspec(
  io: HookIo,
  platform: Platform,
  repoRoot: string,
  presenceOpts?: PluginPresenceOptions,
): Promise<boolean> {
  const presence = await checkPluginPresence(platform, 'openspec', repoRoot, presenceOpts);
  if (presence.ok) {
    io.ok('openspec found');
    return true;
  }
  if (presence.found && presence.result?.variant === 'openspec') {
    io.ok(`openspec found (${presence.result.path})`);
    io.hint('注意：下游 skill 调用裸名 openspec；请将 openspec 软链/别名为 openspec');
    return false;
  }
  io.warn('openspec CLI not found — polaris-flow 的 plan/design/build/ship 依赖 openspec 命令');
  for (const line of getInstallHints(platform.id, 'openspec')) {
    io.hint(line);
  }
  return false;
}

/**
 * 检查 .polaris 目录、config、gitignore、workflow 骨架、.locks。
 * @param pluginRoot 插件根绝对路径（`$RepoRoot/.<platform>/skills/polaris`）
 */
async function checkConfig(
  io: HookIo,
  projectPath: string,
  pluginRoot: string | undefined,
): Promise<boolean> {
  let ok = true;
  const polarisDir = getPolarisDir(projectPath);

  if (!(await fileExists(polarisDir))) {
    io.fail(".polaris/ directory not found, please run 'polaris init' to create it");
    return false;
  }
  io.ok('.polaris/ directory found');

  const configPath = getPolarisConfigPath(projectPath);
  if (!(await fileExists(configPath))) {
    io.fail(".polaris/config.yaml not found, please run 'polaris init' to create it");
    ok = false;
  } else {
    io.ok('config.yaml found');
  }

  const gitignore = getPolarisGitignorePath(projectPath);
  let existing = '';
  if (await fileExists(gitignore)) {
    existing = await readFile(gitignore, 'utf-8');
  }
  const existingLines = new Set(
    existing
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  );
  for (const entry of GITIGNORE_ENTRIES) {
    if (!existingLines.has(entry)) {
      try {
        await appendFile(gitignore, `${entry}\n`, 'utf-8');
        existingLines.add(entry);
      } catch {
        io.warn(`could not append '${entry}' to ${gitignore}`);
      }
    }
  }

  const workflowDst = getWorkflowConfigPath(projectPath);
  if (!(await fileExists(workflowDst))) {
    if (pluginRoot) {
      const workflowSrc = path.join(pluginRoot, 'templates', 'workflow-template.yaml');
      if (await fileExists(workflowSrc)) {
        try {
          await writeYamlFromTemplate(workflowSrc, workflowDst, { keepComments: false });
          io.ok('materialized .polaris/workflow.yaml (from template)');
        } catch {
          io.warn(`failed to write ${workflowDst} (skills will lazily create it on first write)`);
        }
      } else {
        io.warn(`plugin template missing: ${workflowSrc}`);
      }
    }
  }

  try {
    await mkdir(getLocksDir(projectPath), { recursive: true });
  } catch {
    io.warn('could not create .polaris/.locks (ship lock will fail)');
  }

  return ok;
}

/**
 * 写入按 PPID 隔离的 session_id 文件。
 * @param providedSessionId 宿主 stdin 已给时优先使用，否则本地生成
 */
async function initSessionId(
  io: HookIo,
  projectPath: string,
  ppid: number,
  providedSessionId?: string,
): Promise<boolean> {
  const sessionsDir = getSessionsDir(projectPath);
  try {
    await mkdir(sessionsDir, { recursive: true });
  } catch {
    io.fail(`failed to create ${sessionsDir} (permission denied?)`);
    return false;
  }

  const sessionId = providedSessionId?.trim() || createSessionId();
  const sessionFile = getSessionIdPath(projectPath, ppid);
  try {
    await writeFile(sessionFile, `${sessionId}\n`, 'utf-8');
  } catch {
    io.fail(`failed to write ${sessionFile}`);
    return false;
  }
  io.ok(`subagent-probe session_id: ${sessionId} (PPID=${ppid})`);
  return true;
}

/**
 * 向单个 review agent 文件注入 model 行。
 */
export async function injectReviewAgentModel(
  io: HookIo,
  projectPath: string,
  platform: Platform,
  name: string,
  model: string,
): Promise<boolean> {
  const dst = path.join(projectPath, platform.contextDir, 'agents', `${name}.md`);
  if (!(await fileExists(dst))) {
    io.warn(`${name} 未安装到 ${dst}（请先 polaris-flow init/update）`);
    return false;
  }
  try {
    const raw = await readFile(dst, 'utf-8');
    const updated = raw.replace(/^model:.*$/m, `model: ${model}`);
    await writeFile(dst, updated, 'utf-8');
    io.ok(`${name} model → ${model} (${dst})`);
    return true;
  } catch {
    io.warn(`注入 ${name} model 失败`);
    return false;
  }
}

/**
 * 对当前平台同步四个评审 agent 的 model。
 */
async function syncReviewAgents(
  io: HookIo,
  projectPath: string,
  platform: Platform,
  model: string,
): Promise<boolean> {
  let ok = true;
  for (const name of REVIEW_AGENTS) {
    const injected = await injectReviewAgentModel(io, projectPath, platform, name, model);
    if (!injected) ok = false;
  }
  return ok;
}

/**
 * 推导会话工作目录映射（`workDirs`）：对每个在途任务（全部 kind）独立取值——
 * 首选 state.yaml 顶层 `work_dir`（worktree-create / specify 5.5.2 写入的唯一真相）；
 * 为空（历史任务 / specify 未到 5.5.2）回退主仓 workflow.yaml 游标 `worktree_path`
 * 非空 → 该 worktree 根；仍空 → 主仓根。返回 `{ task_id: workDir }`；
 * 游标读取或解析失败 → 空 map（非致命，SessionStart 不因此失败）。
 */
export async function resolveSessionWorkDirs(repoRoot: string): Promise<Record<string, string>> {
  const workDirs: Record<string, string> = {};
  try {
    const state = await loadWorkflowState(repoRoot);
    for (const kind of WORKFLOW_TASK_KINDS) {
      for (const entry of getTaskList(state, kind)) {
        const taskId = entry.task_id.trim();
        if (!taskId) {
          continue;
        }
        const taskState = await loadTaskState(repoRoot, taskId);
        const workDir = taskState?.work_dir?.trim();
        if (workDir) {
          workDirs[taskId] = workDir;
          continue;
        }
        workDirs[taskId] = entry.worktree_path.trim() || repoRoot;
      }
    }
  } catch {
    return {};
  }
  return workDirs;
}

/**
 * 执行 SessionStart 全流程；返回计数与建议 exitCode（不直接 process.exit）。
 */
export async function runSessionStart(
  options: SessionStartOptions = {},
): Promise<SessionStartResult> {
  const projectPath = path.resolve(options.projectPath ?? process.cwd());
  const io = options.io ?? createHookIo();
  const ppid = options.ppid ?? process.ppid;
  const platformId = options.platformId?.trim() || undefined;
  if (!platformId) {
    io.fail('platform not set — pass --platform or set platform/platforms in .polaris/config.yaml');
    return { warnCount: 1, failCount: 1, exitCode: 1 };
  }

  const platform = PLATFORMS.find((p) => p.id === platformId);
  if (!platform) {
    io.fail(`platform '${platformId}' not found — skip plugin presence checks`);
    return { warnCount: 1, failCount: 1, exitCode: 1 };
  }

  let warnCount = 0;
  let failCount = 0;

  io.tty('=== polaris-flow SessionStart Check ===');

  const pluginRoot = await getPolarisPluginRootPath(projectPath, platform);
  if (!pluginRoot || pluginRoot === null || pluginRoot === '') {
    io.fail(`polaris plugin root not found for platform '${platformId}'`);
    return { warnCount: 1, failCount: 1, exitCode: 1 };
  }

  const paths: SessionStartPaths = {
    repoRoot: projectPath,
    platformId,
    contextDir: platform.contextDir,
    pluginRoot,
    skillsRoot: getPlatformSkillsDir(platform, 'project', projectPath),
    workDirs: await resolveSessionWorkDirs(projectPath),
    hostForm: null,
  };

  const runWarn = async (fn: () => Promise<boolean>) => {
    if (!(await fn())) warnCount += 1;
  };
  const runFail = async (fn: () => Promise<boolean>) => {
    if (!(await fn())) failCount += 1;
  };

  const presenceOpts = options.pluginPresence;
  await runWarn(() => checkSuperpowers(io, platform, projectPath, presenceOpts));
  await runWarn(() => checkOpenspec(io, platform, projectPath, presenceOpts));

  await runFail(() => checkConfig(io, projectPath, pluginRoot));
  await runFail(() => initSessionId(io, projectPath, ppid, options.sessionId));

  const config = await loadPolarisConfig(projectPath);
  if (!config) {
    io.fail(`polaris config not found for platform '${platformId}'`);
    return { warnCount: 1, failCount: 1, exitCode: 1, paths };
  }
  // 宿主形态：显式声明优先；未声明 → null，消费方降级为双形式提示（探测增强见批 6）
  paths.hostForm = normalizeHostForm(config.host_form);
  const model = resolveReviewAgentModel(config, platformId);
  await runWarn(() => syncReviewAgents(io, projectPath, platform, model));

  if (failCount > 0 || warnCount > 0) {
    io.tty('');
    if (failCount > 0) {
      io.fail(
        `polaris-flow SessionStart finished with ${failCount} failure(s), ${warnCount} warning(s) — 见上方信息`,
      );
    } else {
      io.warn(
        `polaris-flow SessionStart finished with ${warnCount} dependency warning(s) — 见上方安装指引；会话可继续，但相关阶段可能失败`,
      );
    }
    return { warnCount, failCount, exitCode: 1, paths };
  }

  return { warnCount, failCount, exitCode: 0, paths };
}
