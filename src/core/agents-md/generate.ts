/**
 * AGENTS.md 内容生成：把 `detect-project.ts` 的画像渲染成项目级 AI 协作文档。
 *
 * 内容结构遵循通用 AGENTS.md 最佳实践（项目概述 → 常用命令 → 目录结构 → 编码规范 →
 * 测试规范 → 提交规范），各节只写「已探测到的事实」，探测不到的操作整节省略，
 * 不写空承诺。文案随 init 的语言选择输出中文 / 英文。
 */
import type { Languages } from '../config/polaris-project-config.js';
import type { ProjectProfile } from './detect-project.js';

/** 语言显示名：node → Node.js 等 */
const LANGUAGE_LABELS: Record<string, string> = {
  node: 'Node.js',
  python: 'Python',
  go: 'Go',
  rust: 'Rust',
  java: 'Java',
  unknown: '',
};

const PACKAGE_MANAGER_LABELS: Record<string, string> = {
  pnpm: 'pnpm',
  yarn: 'yarn',
  npm: 'npm',
  bun: 'bun',
};

/** 按语言取文案，未提供英文时回落到中文 */
function pick(zh: string, en: string, lang: Languages): string {
  return lang === 'en' ? en : zh;
}

/** 技术栈一句话：主语言 + TypeScript + 框架 */
function stackSummary(profile: ProjectProfile, lang: Languages): string {
  const parts: string[] = [];
  const langLabel = LANGUAGE_LABELS[profile.language] ?? '';
  if (profile.language === 'unknown') {
    return pick('未检测到明确的编程语言清单文件', 'no manifest file detected', lang);
  }
  if (profile.isTypeScript) {
    parts.push('TypeScript');
  } else if (langLabel) {
    parts.push(langLabel);
  }
  if (profile.framework) parts.push(profile.framework);
  if (profile.language === 'node' && profile.packageManager) {
    parts.push(PACKAGE_MANAGER_LABELS[profile.packageManager]);
  }
  return parts.join(' + ');
}

/** 渲染单条命令行 */
function cmdLine(label: string, value: string): string {
  return `- ${label}：\`${value}\``;
}

/** 渲染常用命令表；无任何命令时返回 null */
function renderCommands(profile: ProjectProfile, lang: Languages): string | null {
  const rows: string[] = [];
  const add = (label: string, value?: string) => {
    if (value) rows.push(cmdLine(label, value));
  };

  add(pick('安装依赖', 'Install', lang), profile.commands.install);
  add(pick('构建', 'Build', lang), profile.commands.build);
  add(pick('运行测试', 'Test', lang), profile.commands.test);
  add(pick('Lint', 'Lint', lang), profile.commands.lint);
  add(pick('格式化', 'Format', lang), profile.commands.format);
  add(pick('本地启动', 'Dev', lang), profile.commands.dev);

  if (rows.length === 0) return null;
  return rows.join('\n');
}

/** 渲染目录结构：顶层目录 + 关键文件（扁平列表，不伪造层级） */
function renderStructure(profile: ProjectProfile, lang: Languages): string | null {
  const dirs = profile.topLevelDirs;
  const files = profile.topLevelFiles;
  if (dirs.length === 0 && files.length === 0) return null;

  const lines: string[] = ['```'];
  for (const dir of dirs) lines.push(`${dir}/`);
  for (const file of files) lines.push(file);
  lines.push('```');
  lines.push(pick('（以上为项目根目录关键条目）', '(key entries at project root)', lang));
  return lines.join('\n');
}

/** 编码规范：按语言给约定；unknown 给通用约定 */
function renderCodeConventions(profile: ProjectProfile, lang: Languages): string {
  const items: string[] = [];
  const zh = lang === 'zh';

  if (profile.language === 'node' || profile.language === 'unknown') {
    items.push(
      zh
        ? '命名与代码风格以仓库内已配置的 ESLint / Prettier 为准，未配置时保持与周边代码一致。'
        : "Follow the repo's ESLint / Prettier config; if absent, match the surrounding code.",
    );
    if (profile.isTypeScript) {
      items.push(
        zh
          ? '使用 TypeScript，禁止 `any` 逃逸；类型定义与实现放同一模块，导出需显式标注类型。'
          : 'Use TypeScript; avoid `any`; keep types close to their implementation.',
      );
    }
  } else if (profile.language === 'python') {
    items.push(
      zh
        ? '遵循 PEP 8；命名用小写 + 下划线；类型注解建议标注在公开函数签名上。'
        : 'Follow PEP 8; snake_case names; annotate public function signatures.',
    );
  } else if (profile.language === 'go') {
    items.push(
      zh
        ? '遵循 `gofmt` / `go vet`；错误显式返回，不吞错误；导出符号写文档注释。'
        : 'Run gofmt / go vet; return errors explicitly; document exported symbols.',
    );
  } else if (profile.language === 'rust') {
    items.push(
      zh
        ? '遵循 `cargo fmt` / `cargo clippy`；不滥用 `unwrap`；公开 API 写文档注释。'
        : 'Run cargo fmt / clippy; avoid unwrap; document public APIs.',
    );
  } else if (profile.language === 'java') {
    items.push(
      zh
        ? '遵循 Java 命名惯例；公开类与方法写 Javadoc；构建以仓库内 Maven / Gradle 配置为准。'
        : 'Follow Java naming conventions; Javadoc public APIs.',
    );
  }

  items.push(
    zh
      ? '提交代码前确保构建、测试、Lint 全部通过，不提交调试残留（console.log / 临时代码）。'
      : 'Ensure build, tests and lint pass before committing; remove debug leftovers.',
  );
  return items.map((s) => `- ${s}`).join('\n');
}

/** 测试规范：有测试命令时写；否则给通用约定 */
function renderTestConventions(profile: ProjectProfile, lang: Languages): string {
  const zh = lang === 'zh';
  if (profile.commands.test) {
    return zh
      ? `- 用 \`${profile.commands.test}\` 跑全量测试；改动涉及行为变更时补对应用例。`
      : `- Run \`${profile.commands.test}\`; add cases for behavior changes.`;
  }
  return zh
    ? '- 未探测到测试命令；若项目有测试，请在此补上运行方式与覆盖约定。'
    : '- No test command detected; document how to run tests here if any exist.';
}

/** 提交规范：git 仓库时写 Conventional Commits */
function renderCommitConventions(profile: ProjectProfile, lang: Languages): string | null {
  if (!profile.hasGit) return null;
  const zh = lang === 'zh';
  return zh
    ? '- 提交信息遵循 Conventional Commits：`feat:` / `fix:` / `docs:` / `refactor:` / `test:` / `chore:`。'
    : '- Use Conventional Commits: `feat:` / `fix:` / `docs:` / `refactor:` / `test:` / `chore:`.';
}

/** 段落标题 + 内容拼接；内容为空则整段省略 */
function section(title: string, body: string | null): string {
  if (!body) return '';
  return `## ${title}\n\n${body}`;
}

/**
 * 生成 AGENTS.md 内容。
 * @param profile 项目画像
 * @param lang 内容语言（zh / en）
 */
export function generateAgentsMd(profile: ProjectProfile, lang: Languages): string {
  const zh = lang === 'zh';

  const header = zh
    ? '本文件由 `polaris init` 生成，供 AI 编码助手（CodeBuddy / Claude Code / Cursor 等）作为项目级指令读取。可按需编辑；重复运行 `polaris init --agents` 会覆盖。'
    : 'Generated by `polaris init` for AI coding assistants (CodeBuddy / Claude Code / Cursor, etc.). Edit freely; re-running `polaris init --agents` overwrites it.';

  const overviewParts = [`- ${pick('技术栈', 'Stack', lang)}：${stackSummary(profile, lang)}`];
  if (profile.isMonorepo) {
    overviewParts.push(
      `- ${pick('仓库形态', 'Layout', lang)}：${pick('monorepo（多包）', 'monorepo', lang)}`,
    );
  }
  if (profile.hasGit) {
    overviewParts.push(`- ${pick('版本控制', 'VCS', lang)}：Git`);
  }

  const overview = [
    `<!-- ${header} -->`,
    '',
    `# AGENTS.md`,
    '',
    pick('## 项目概述', '## Overview', lang),
    '',
    ...overviewParts,
  ].join('\n');

  const sections = [
    section(pick('常用命令', 'Common Commands', lang), renderCommands(profile, lang)),
    section(pick('目录结构', 'Directory Structure', lang), renderStructure(profile, lang)),
    section(pick('编码规范', 'Code Conventions', lang), renderCodeConventions(profile, lang)),
    section(pick('测试规范', 'Testing', lang), renderTestConventions(profile, lang)),
    section(pick('提交规范', 'Commits', lang), renderCommitConventions(profile, lang)),
  ].filter(Boolean);

  return [overview, ...sections].join('\n\n') + '\n';
}
