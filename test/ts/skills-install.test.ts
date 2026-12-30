/**
 * installPolarisForPlatform / skills 布局的集成单测。
 */
import path from 'path';
import { mkdir, mkdtemp, access, readFile, writeFile } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';

import {
  copyPolarisSkillsForPlatform,
  installPolarisForPlatform,
} from '../../src/core/lifecycle/install/index.js';
import {
  applySkillNamePrefix,
  findSkillAssetRefViolations,
  resolveSkillNamePrefix,
  SKILL_NAME_PREFIX_PLACEHOLDER,
  validateManifestTargets,
  validateSkillAssetsNoCrossSkillParentRefs,
} from '../../src/core/platform/skills.js';
import { readAssets, type Assets } from '../../src/core/assets/manifest.js';
import { isBundledSkillPresent } from '../../src/core/integrations/bundled-skills.js';
import {
  githubCopyDependencies,
  pinExpectation,
  type GithubCopyDependency,
} from '../../src/core/deps/registry.js';
import { parseSkillAssetPath } from '../../src/core/assets/layout.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;

// 安装类用例会拷贝全部资产（约 200+ 文件），单测需放宽默认 5s 超时
const INSTALL_TIMEOUT = 60_000;

/**
 * 技能族解析。
 * 回归背景：2026-09-14 原型技能从 `prd/prototype*` 迁为独立族 `prototype/{build,review}`，
 * 若 `prototype` 未登记为族，会被降级识别成「顶层叶技能 prototype」，
 * 导致两技能塌缩为同一技能根、policies 注入层级错位。
 */
describe('parseSkillAssetPath 技能族识别', () => {
  it('prototype 是技能族，其下 blueprint / build / review / ship 各为独立叶技能', () => {
    const bp = parseSkillAssetPath('prototype/blueprint/SKILL.md');
    expect(bp).toEqual({ family: 'prototype', skill: 'blueprint', underSkill: 'SKILL.md' });

    const gen = parseSkillAssetPath('prototype/build/SKILL.md');
    expect(gen).toEqual({ family: 'prototype', skill: 'build', underSkill: 'SKILL.md' });

    const rev = parseSkillAssetPath('prototype/review/SKILL.md');
    expect(rev).toEqual({ family: 'prototype', skill: 'review', underSkill: 'SKILL.md' });

    const ship = parseSkillAssetPath('prototype/ship/SKILL.md');
    expect(ship).toEqual({ family: 'prototype', skill: 'ship', underSkill: 'SKILL.md' });
  });

  it('debug 是技能族，其下 diagnose 为独立叶技能', () => {
    expect(parseSkillAssetPath('debug/diagnose/SKILL.md')).toEqual({
      family: 'debug',
      skill: 'diagnose',
      underSkill: 'SKILL.md',
    });

    expect(parseSkillAssetPath('debug/diagnose/templates/rca-report-template.md')).toEqual({
      family: 'debug',
      skill: 'diagnose',
      underSkill: 'templates/rca-report-template.md',
    });
  });

  it('既有族不受影响；未登记目录降级为顶层叶技能', () => {
    expect(parseSkillAssetPath('coding/specify/SKILL.md')?.family).toBe('coding');
    expect(parseSkillAssetPath('prd/discovery/SKILL.md')?.family).toBe('prd');
    expect(parseSkillAssetPath('subagent-probe/SKILL.md')?.family).toBeNull();
  });
});

describe('resolveSkillNamePrefix / applySkillNamePrefix', () => {
  it('nested 用冒号，flat 用连字符', () => {
    expect(resolveSkillNamePrefix('nested')).toBe(':');
    expect(resolveSkillNamePrefix('flat')).toBe('-');
  });

  it('替换全部占位符', () => {
    const raw = `name: polaris${SKILL_NAME_PREFIX_PLACEHOLDER}flow${SKILL_NAME_PREFIX_PLACEHOLDER}specify`;
    expect(applySkillNamePrefix(raw, ':')).toBe('name: polaris:flow:specify');
    expect(applySkillNamePrefix(raw, '-')).toBe('name: polaris-flow-specify');
  });
});

describe('installPolarisForPlatform layout', () => {
  it(
    'claude nested：子 skill 进入 polaris/{coding,prd,testing}/，公共内容与 hooks/scripts 落盘',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-copy-claude-'));
      const result = await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');

      expect(result.skills.copied).toBeGreaterThan(0);

      await access(path.join(tmpDir, '.claude/skills/polaris/coding/specify/SKILL.md'));
      await access(path.join(tmpDir, '.claude/skills/polaris/prd/discovery/SKILL.md'));
      await access(path.join(tmpDir, '.claude/skills/polaris/testing/discovery/SKILL.md'));
      await access(path.join(tmpDir, '.claude/skills/polaris/adapters'));
      await access(path.join(tmpDir, '.claude/skills/polaris/hooks/session-start.mjs'));
      await access(path.join(tmpDir, '.claude/skills/polaris/scripts/workflow-entry.mjs'));
      await access(path.join(tmpDir, '.claude/skills/polaris/scripts/_polaris-cli.mjs'));
      await access(path.join(tmpDir, '.polaris'));

      if (result.agents.copied > 0) {
        await access(path.join(tmpDir, '.claude/agents'));
      }

      const specify = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/coding/specify/SKILL.md'),
        'utf-8',
      );
      expect(specify).toMatch(/^name: polaris:coding:specify$/m);
      expect(specify).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const probe = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/subagent-probe/SKILL.md'),
        'utf-8',
      );
      expect(probe).toMatch(/^name: polaris:subagent-probe$/m);
      expect(probe).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      // prototype 独立族：蓝图 / 建造 / 评审为三个平级叶技能，各自有独立名称
      const bp = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/prototype/blueprint/SKILL.md'),
        'utf-8',
      );
      expect(bp).toMatch(/^name: polaris:prototype:blueprint$/m);
      expect(bp).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const gen = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/prototype/build/SKILL.md'),
        'utf-8',
      );
      expect(gen).toMatch(/^name: polaris:prototype:build$/m);
      expect(gen).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const rev = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/prototype/review/SKILL.md'),
        'utf-8',
      );
      expect(rev).toMatch(/^name: polaris:prototype:review$/m);
      expect(rev).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const ship = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/prototype/ship/SKILL.md'),
        'utf-8',
      );
      expect(ship).toMatch(/^name: polaris:prototype:ship$/m);
      expect(ship).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      // policies 注入到叶技能（prototype 四技能各自收到，而非注入到族根）
      await access(
        path.join(tmpDir, '.claude/skills/polaris/coding/specify/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.claude/skills/polaris/prototype/blueprint/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.claude/skills/polaris/prototype/build/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.claude/skills/polaris/prototype/review/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.claude/skills/polaris/prototype/ship/policies/decision-point.md'),
      );
      await expect(
        access(path.join(tmpDir, '.claude/skills/polaris/prototype/policies/decision-point.md')),
      ).rejects.toThrow();

      // routes 覆写：hard-stops 仅 coding/build + testing/discovery；review-dispatch 仅 coding/tasks
      await access(path.join(tmpDir, '.claude/skills/polaris/coding/build/policies/hard-stops.md'));
      await access(
        path.join(tmpDir, '.claude/skills/polaris/testing/discovery/policies/hard-stops.md'),
      );
      await expect(
        access(path.join(tmpDir, '.claude/skills/polaris/coding/specify/policies/hard-stops.md')),
      ).rejects.toThrow();
      await access(
        path.join(tmpDir, '.claude/skills/polaris/coding/tasks/policies/review-dispatch.md'),
      );
      await expect(
        access(
          path.join(tmpDir, '.claude/skills/polaris/coding/build/policies/review-dispatch.md'),
        ),
      ).rejects.toThrow();
      await access(
        path.join(tmpDir, '.claude/skills/polaris/constitution/policies/constitution-audit.md'),
      );

      // 未列入 routes 的文件走默认全量分发：decision-point 落到每个叶技能（probe 除外）
      await access(
        path.join(tmpDir, '.claude/skills/polaris/coding/retro/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.claude/skills/polaris/constitution/policies/decision-point.md'),
      );
      await expect(
        access(
          path.join(tmpDir, '.claude/skills/polaris/subagent-probe/policies/decision-point.md'),
        ),
      ).rejects.toThrow();
    },
  );

  it(
    'trae flat：叶技能扁平为 polaris-<family>-<skill>，公共内容在 polaris',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-copy-trae-'));
      const result = await installPolarisForPlatform(tmpDir, trae, true, 'zh', 'project');

      expect(result.skills.copied).toBeGreaterThan(0);

      await access(path.join(tmpDir, '.trae/skills/polaris-coding-specify/SKILL.md'));
      await access(path.join(tmpDir, '.trae/skills/polaris-prd-discovery/SKILL.md'));
      await access(path.join(tmpDir, '.trae/skills/polaris-testing-discovery/SKILL.md'));
      await access(path.join(tmpDir, '.trae/skills/polaris/hooks/session-start.mjs'));
      await access(path.join(tmpDir, '.trae/skills/polaris/scripts/workflow-entry.mjs'));
      await access(path.join(tmpDir, '.trae/skills/polaris/scripts/_polaris-cli.mjs'));
      await expect(access(path.join(tmpDir, '.trae/skills/polaris-README.md'))).rejects.toThrow();

      const specify = await readFile(
        path.join(tmpDir, '.trae/skills/polaris-coding-specify/SKILL.md'),
        'utf-8',
      );
      expect(specify).toMatch(/^name: polaris-coding-specify$/m);
      expect(specify).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const probe = await readFile(
        path.join(tmpDir, '.trae/skills/polaris-subagent-probe/SKILL.md'),
        'utf-8',
      );
      expect(probe).toMatch(/^name: polaris-subagent-probe$/m);
      expect(probe).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      // flat 布局下 prototype 两技能平铺为各自的 polaris-prototype-* 目录
      const gen = await readFile(
        path.join(tmpDir, '.trae/skills/polaris-prototype-build/SKILL.md'),
        'utf-8',
      );
      expect(gen).toMatch(/^name: polaris-prototype-build$/m);
      expect(gen).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const rev = await readFile(
        path.join(tmpDir, '.trae/skills/polaris-prototype-review/SKILL.md'),
        'utf-8',
      );
      expect(rev).toMatch(/^name: polaris-prototype-review$/m);
      expect(rev).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      const ship = await readFile(
        path.join(tmpDir, '.trae/skills/polaris-prototype-ship/SKILL.md'),
        'utf-8',
      );
      expect(ship).toMatch(/^name: polaris-prototype-ship$/m);
      expect(ship).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);

      // 族目录本身不应被当作技能安装
      await expect(
        access(path.join(tmpDir, '.trae/skills/polaris-prototype/SKILL.md')),
      ).rejects.toThrow();

      await access(
        path.join(tmpDir, '.trae/skills/polaris-coding-specify/policies/decision-point.md'),
      );
      await access(
        path.join(tmpDir, '.trae/skills/polaris-prototype-build/policies/decision-point.md'),
      );

      // routes 覆写（flat）：risk-signals 仅 coding 的 build/intake/plan/ship/specify/verify
      await access(
        path.join(tmpDir, '.trae/skills/polaris-coding-intake/policies/risk-signals.md'),
      );
      await expect(
        access(path.join(tmpDir, '.trae/skills/polaris-coding-design/policies/risk-signals.md')),
      ).rejects.toThrow();
    },
  );
});

describe('copyPolarisSkillsForPlatform', () => {
  it('仅拷贝 skills/公共内容，不安装 agents', { timeout: INSTALL_TIMEOUT }, async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-skills-only-'));
    const skillsDir = path.join(tmpDir, '.claude', 'skills', 'polaris');
    const asset = await readAssets('zh');
    await copyPolarisSkillsForPlatform(
      skillsDir,
      path.join(tmpDir, '.claude', 'skills'),
      'nested',
      true,
      asset,
      'claude',
    );

    await access(path.join(tmpDir, '.claude/skills/polaris/coding/specify/SKILL.md'));
    await access(path.join(tmpDir, '.claude/skills/polaris/scripts/workflow-entry.mjs'));
    const workflowTpl = await readFile(
      path.join(skillsDir, 'templates', 'workflow-template.yaml'),
      'utf-8',
    );
    expect(workflowTpl).not.toMatch(/^\s*#/m);
    expect(workflowTpl).toContain('coding_tasks:');
    expect(workflowTpl).toContain('debug_tasks:');
    const stateTpl = await readFile(
      path.join(skillsDir, 'templates', 'state.example.yaml'),
      'utf-8',
    );
    expect(stateTpl).toContain('# 单 change 业务档案模板');
    await expect(
      access(path.join(tmpDir, '.claude/agents/tasks-review-agent.md')),
    ).rejects.toThrow();
  });

  it(
    '{{TOOL:x}} 与 {{TOOL_MAP}} 按宿主展开，落盘后不残留占位符',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const readAll = async (dir: string): Promise<{ full: string; text: string }[]> => {
        const { readdir } = await import('node:fs/promises');
        const walk = async (current: string): Promise<{ full: string; text: string }[]> =>
          (
            await Promise.all(
              (await readdir(current, { withFileTypes: true })).map(async (entry) => {
                const full = path.join(current, entry.name);
                if (entry.isDirectory()) {
                  return walk(full);
                }
                return entry.name.endsWith('.md')
                  ? [{ full, text: await readFile(full, 'utf-8') }]
                  : [];
              }),
            )
          ).flat();
        return walk(dir);
      };

      // trae：流程工具都有登记，直接调用
      const traeDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-tool-trae-'));
      await installPolarisForPlatform(traeDir, trae, true, 'zh', 'project');
      const traeFlow = await readFile(path.join(traeDir, '.trae/commands/psfl/flow.md'), 'utf-8');
      expect(traeFlow).toContain('询问工具：`AskUserQuestion`，直接调用');
      const traeVerify = await readFile(
        path.join(traeDir, '.trae/skills/polaris-coding-verify/SKILL.md'),
        'utf-8',
      );
      expect(traeVerify).toContain('`Skill`，直接调用');
      expect(traeVerify).toContain('`Agent`，直接调用');
      const traeProbe = await readFile(
        path.join(traeDir, '.trae/skills/polaris-subagent-probe/references/platform-probe.md'),
        'utf-8',
      );
      expect(traeProbe).toContain('`Read`→`read_file`');
      // adapters/ 是维护者文档，里面举例时会原样写出宿主工具名，不在断言范围内
      const installed = (await readAll(path.join(traeDir, '.trae/skills'))).filter(
        ({ full }) => !full.includes(`${path.sep}adapters${path.sep}`),
      );
      expect(installed.length).toBeGreaterThan(50);
      for (const { text } of [...installed, { full: traeFlow, text: traeFlow }]) {
        expect(text).not.toContain('{{TOOL');
        expect(text).not.toContain('use_skill(');
      }
      // 询问工具两条通道并存：会话注入的变量名 + 安装时展开的兜底说明
      const traeAskPolicy = await readFile(
        path.join(traeDir, '.trae/skills/polaris-coding-verify/policies/ask-question-react.md'),
        'utf-8',
      );
      expect(traeAskPolicy.indexOf('`ASK_TOOL_NAME`')).toBeLessThan(
        traeAskPolicy.indexOf('`AskUserQuestion`，直接调用'),
      );

      // qoder：询问与派发明确不可用，展开成降级说法
      const qoderDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-tool-qoder-'));
      await installPolarisForPlatform(
        qoderDir,
        PLATFORMS.find((p) => p.id === 'qoder')!,
        true,
        'zh',
        'project',
      );
      const qoderFlow = await readFile(
        path.join(qoderDir, '.qoder/commands/psfl/flow.md'),
        'utf-8',
      );
      expect(qoderFlow).toContain('询问工具：本宿主不提供，走文本降级模式');
    },
  );

  it(
    '注入落盘总数守恒：routes 覆写 + 默认全量分发（probe 除外）',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-inject-count-'));
      const asset = await readAssets('zh');
      await copyPolarisSkillsForPlatform(
        path.join(tmpDir, '.claude', 'skills', 'polaris'),
        path.join(tmpDir, '.claude', 'skills'),
        'nested',
        true,
        asset,
        'claude',
      );

      // 期望值随资产动态推导：路由目标数 + 全量文件数 ×（叶技能数 − probe 2 个）
      const skillsAsset = asset.langDirAssets.find((a) => a.dir === 'skills')!;
      const leafKeys = new Set<string>();
      for (const file of skillsAsset.files) {
        const parsed = parseSkillAssetPath(file.shortPath);
        if (parsed) {
          leafKeys.add(parsed.family ? `${parsed.family}/${parsed.skill}` : parsed.skill);
        }
      }
      const policyAsset = asset.langDirAssets.find((a) => a.dir === 'policies')!;
      const routedCount = policyAsset.routes.reduce((sum, route) => sum + route.target.length, 0);
      const fullCopyFiles = policyAsset.files.length - policyAsset.routes.length;
      const expected = routedCount + fullCopyFiles * (leafKeys.size - 2);

      const { readdir } = await import('node:fs/promises');
      const topLevelNames = new Set(policyAsset.files.map((f) => f.shortPath));
      let injected = 0;
      const walk = async (dir: string): Promise<void> => {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            await walk(full);
          } else if (
            path.basename(path.dirname(full)) === 'policies' &&
            topLevelNames.has(entry.name)
          ) {
            injected += 1;
          }
        }
      };
      await walk(path.join(tmpDir, '.claude', 'skills', 'polaris'));

      expect(injected).toBe(expected);
      // 当前资产快照：路由 14 + 全量 4 文件 × 34 技能 = 150（技能树变化时前一条守恒断言兜底）
      expect(expected).toBe(150);
    },
  );
});

describe('validateSkillAssetsNoCrossSkillParentRefs', () => {
  function makeAssets(shortPath: string, fullPath: string): Assets {
    return {
      langDirAssets: [
        { dir: 'skills', target: 'skills', routes: [], files: [{ shortPath, fullPath }] },
      ],
      langFileAssets: [],
      sharedAssets: [],
      sharedFileAssets: [],
    };
  }

  it(
    '当前 zh 技能资产无跨技能 ../ 引用、无幽灵占位符、无写死的宿主工具写法、无未登记的工具占位符',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const asset = await readAssets('zh');
      const violations = await findSkillAssetRefViolations(asset);
      expect(violations).toEqual([]);
      await expect(validateSkillAssetsNoCrossSkillParentRefs(asset)).resolves.toBeUndefined();
    },
  );

  it(
    '执行层节点技能不调用 task-entry 原语（不得绕过 intake 被直接调用）',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const asset = await readAssets('zh');
      const skills = asset.langDirAssets.find((d) => d.dir === 'skills');
      expect(skills).toBeDefined();
      const read = async (shortPath: string): Promise<string> => {
        const hit = skills!.files.find((f) => f.shortPath.replace(/\\/g, '/') === shortPath);
        expect(hit, shortPath).toBeDefined();
        return readFile(hit!.fullPath, 'utf-8');
      };

      // 机械类清理守卫：coding 的 templates / references 与各技能 description 不得出现"技能名加斜杠"
      // （技能名前缀是 `polaris`，带斜杠就成了不存在的命令 —— 命令前缀只有 `psfl`）
      const assetFiles = skills!.files.map((f) => f.shortPath.replace(/\\/g, '/'));
      for (const shortPath of assetFiles.filter(
        (p) => p.startsWith('coding/') && (p.includes('/templates/') || p.includes('/references/')),
      )) {
        expect(await read(shortPath), `${shortPath} 不得出现技能名加斜杠`).not.toContain(
          '/polaris',
        );
      }
      for (const name of [
        'specify',
        'plan',
        'design',
        'tasks',
        'build',
        'verify',
        'ship',
        'intake',
      ]) {
        const content = await read(`coding/${name}/SKILL.md`);
        const frontmatter = content.split('---')[1] ?? '';
        expect(
          frontmatter,
          `coding/${name}/SKILL.md 的 description 不得出现技能名加斜杠`,
        ).not.toContain('/polaris');
      }

      // 执行层：入口只有一个 = intake ⇒ 正文不得出现原语，且 Step 1 必须是「接收交接」
      for (const name of ['specify', 'plan', 'design', 'tasks', 'build', 'verify', 'ship']) {
        const content = await read(`coding/${name}/SKILL.md`);
        expect(content, `coding/${name}/SKILL.md 不得调用 task-entry`).not.toContain('task-entry');
        expect(content, `coding/${name}/SKILL.md 的入口应为「接收 intake 交接」`).toContain(
          '接收 `intake` 交接',
        );
      }

      // 调度层：原语的唯一调用方；细则随 intake 安装（顶层 policies 已不再注入它）
      expect(await read('coding/intake/SKILL.md')).toContain('task-entry.mjs');
      expect(await read('coding/intake/policies/task-entry.md')).toContain('task-entry.mjs');

      // 链外例外：retro 由**用户直接调用** —— 不经 intake、不被自动转交、不读任务游标
      // ⚠️ 断言覆盖 retro **整个技能目录**（含 templates / policies），不只是 SKILL.md
      const retroFiles = skills!.files
        .map((f) => f.shortPath.replace(/\\/g, '/'))
        .filter((p) => p.startsWith('coding/retro/'));
      expect(retroFiles.length, 'retro 技能目录应有多份资产').toBeGreaterThan(1);
      for (const shortPath of retroFiles) {
        const content = await read(shortPath);
        expect(content, `${shortPath} 不得调用 task-entry 原语`).not.toContain('task-entry');
        expect(content, `${shortPath} 不得自行枚举在途任务`).not.toContain('get-active-changes');
        // 技能名加斜杠（`/polaris:…`）= 不存在的命令；命令名（`/psfl…`）技能域更拿不到拼写
        expect(content, `${shortPath} 不得引用命令名`).not.toContain('/polaris');
        expect(content, `${shortPath} 不得引用命令名`).not.toContain('/psfl');
      }
      const retro = await read('coding/retro/SKILL.md');
      expect(retro, 'retro 必须声明由用户直接调用').toContain('由用户直接调用');
      expect(retro, 'retro 必须声明不经 intake').toContain('不经 `intake`');
    },
  );

  it('跨技能 ../ 引用被检出', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-cross-'));
    const fullPath = path.join(tmpDir, 'SKILL.md');
    await writeFile(fullPath, 'read_file ../specify/policies/task-split-precheck.md\n', 'utf-8');

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tweak/SKILL.md', fullPath),
    );
    expect(violations.length).toBe(1);
    expect(violations[0]).toContain('coding/tweak/SKILL.md');
    expect(violations[0]).toContain('../specify/policies/task-split-precheck.md');
  });

  it('跨层 ../../../../policies/ 引用被检出', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-layer-'));
    const fullPath = path.join(tmpDir, 'exit-check.md');
    await writeFile(fullPath, '按 `../../../../policies/decision-point.md` 暂停\n', 'utf-8');

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tweak/policies/exit-check.md', fullPath),
    );
    expect(violations.length).toBe(1);
    expect(violations[0]).toContain('../../../../policies/decision-point.md');
  });

  it('技能内 ../references/ 与省略号 .../ 不误报', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-within-'));
    const fullPath = path.join(tmpDir, 'scope-challenge.md');
    await writeFile(
      fullPath,
      '详见 `../references/test-review-methodology.md`；路径形如 `openspec/.../tasks.md`\n',
      'utf-8',
    );

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tasks/policies/scope-challenge.md', fullPath),
    );
    expect(violations).toEqual([]);
  });

  it('幽灵占位符 {{SKILL_NAME_PREFIX}} 被检出', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-ghost-'));
    const fullPath = path.join(tmpDir, 'SKILL.md');
    await writeFile(fullPath, '使用 {{SKILL_NAME_PREFIX}}tweak 技能\n', 'utf-8');

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tweak/SKILL.md', fullPath),
    );
    expect(violations.length).toBe(1);
    expect(violations[0]).toContain('{{SKILL_NAME_PREFIX}}');
  });

  it('写死的宿主工具写法被检出（use_skill / 询问工具名 / 派发工具名）', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-host-'));
    const fullPath = path.join(tmpDir, 'SKILL.md');
    await writeFile(
      fullPath,
      ['派发前 `use_skill("x")`；发问调 `AskUserQuestion`；', '再调宿主原生 Task / AgentTool'].join(
        '\n',
      ),
      'utf-8',
    );

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tweak/SKILL.md', fullPath),
    );
    expect(violations).toHaveLength(4);
    for (const literal of ['use_skill(', 'AskUserQuestion', 'AgentTool', '宿主原生 Task']) {
      expect(
        violations.some((v) => v.includes(`\`${literal}\``)),
        literal,
      ).toBe(true);
    }
  });

  it('宿主工具写法的 lint 不误伤更长的标识符与通用英文词', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-host-ok-'));
    const fullPath = path.join(tmpDir, 'SKILL.md');
    await writeFile(
      fullPath,
      '见 `normalizeAgentToolNames`；用 Read 工具读、用 Task 派发；统一工具 `load_skill`（{{TOOL:load_skill}}）\n',
      'utf-8',
    );

    expect(
      await findSkillAssetRefViolations(makeAssets('coding/tweak/SKILL.md', fullPath)),
    ).toEqual([]);
  });

  it('{{TOOL:x}} 用了未登记的名字被检出', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-tool-'));
    const fullPath = path.join(tmpDir, 'SKILL.md');
    await writeFile(fullPath, '调用统一工具 `nope`（{{TOOL:nope}}）\n', 'utf-8');

    const violations = await findSkillAssetRefViolations(
      makeAssets('coding/tweak/SKILL.md', fullPath),
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('{{TOOL:nope}}');
  });

  it('顶层 policies 与 commands 也在 lint 范围内', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-ref-policy-'));
    const policyPath = path.join(tmpDir, 'hard-stops.md');
    const commandPath = path.join(tmpDir, 'flow.md');
    await writeFile(policyPath, '发问调 `AskUserQuestion`\n', 'utf-8');
    await writeFile(commandPath, '调用 `{{TOOL:not_a_tool}}`\n', 'utf-8');

    const assets: Assets = {
      langDirAssets: [
        {
          dir: 'policies',
          target: 'skills/{$SKILL$}/policies',
          routes: [],
          files: [{ shortPath: 'hard-stops.md', fullPath: policyPath }],
        },
        {
          dir: 'commands',
          target: 'commands',
          routes: [],
          files: [{ shortPath: 'flow.md', fullPath: commandPath }],
        },
      ],
      langFileAssets: [],
      sharedAssets: [],
      sharedFileAssets: [],
    };
    const violations = await findSkillAssetRefViolations(assets);
    expect(violations).toEqual([
      'hard-stops.md: 写死宿主工具写法 `AskUserQuestion`（改用统一工具名 + `{{TOOL:x}}` 占位符）',
      'flow.md: `{{TOOL:not_a_tool}}` 不是已登记的统一工具名',
    ]);
  });
});

describe('validateManifestTargets', () => {
  /** 构造最小 Assets：技能叶由 skills 条目文件推导（内容不参与 target 校验） */
  function mkAssets(entries: Assets['langDirAssets']): Assets {
    return { langDirAssets: entries, langFileAssets: [], sharedAssets: [], sharedFileAssets: [] };
  }
  const skillsLeaf = (leafPath: string): Assets['langDirAssets'][number] => ({
    dir: 'skills',
    target: 'skills',
    routes: [],
    files: [{ shortPath: `${leafPath}/SKILL.md`, fullPath: '/tmp/unused.md' }],
  });

  it('未知 target 模式抛错', () => {
    const assets = mkAssets([{ ...skillsLeaf('coding/build'), target: 'templates/foo' }]);
    expect(() => validateManifestTargets(assets)).toThrow(/无法识别的 manifest target/);
  });

  it('routes 不允许出现在非 {$SKILL$} 条目上', () => {
    const assets = mkAssets([
      skillsLeaf('coding/build'),
      {
        dir: 'adapters',
        target: 'skills/polaris/adapters',
        routes: [{ source: 'x.md', target: ['skills/coding/build'] }],
        files: [],
      },
    ]);
    expect(() => validateManifestTargets(assets)).toThrow(/允许 routes/);
  });

  it('routes 引用不存在的文件抛错', () => {
    const assets = mkAssets([
      skillsLeaf('coding/build'),
      {
        dir: 'policies',
        target: 'skills/{$SKILL$}/policies',
        routes: [{ source: 'nope.md', target: ['skills/coding/build'] }],
        files: [{ shortPath: 'real.md', fullPath: '/tmp/real.md' }],
      },
    ]);
    expect(() => validateManifestTargets(assets)).toThrow(/引用不存在的文件/);
  });

  it('routes 目标不是已存在的叶技能抛错（含缺 skills/ 前缀）', () => {
    const assets = mkAssets([
      skillsLeaf('coding/build'),
      {
        dir: 'policies',
        target: 'skills/{$SKILL$}/policies',
        routes: [
          { source: 'real.md', target: ['skills/coding/nonexistent'] },
          { source: 'real.md', target: ['coding/build'] },
        ],
        files: [{ shortPath: 'real.md', fullPath: '/tmp/real.md' }],
      },
    ]);
    expect(() => validateManifestTargets(assets)).toThrow(/不是已存在的叶技能/);
  });

  it('当前 zh 真实资产通过 target 校验', async () => {
    const asset = await readAssets('zh');
    expect(() => validateManifestTargets(asset)).not.toThrow();
  });

  it('引用已路由但未发到本技能的注入文件被检出', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-route-cov-'));
    const skillPath = path.join(tmpDir, 'SKILL.md');
    const policyPath = path.join(tmpDir, 'hard-stops.md');
    await writeFile(skillPath, '按 `./policies/hard-stops.md` 拦截\n', 'utf-8');
    await writeFile(policyPath, '硬停止\n', 'utf-8');

    const assets: Assets = {
      langDirAssets: [
        {
          dir: 'skills',
          target: 'skills',
          routes: [],
          files: [{ shortPath: 'coding/tweak/SKILL.md', fullPath: skillPath }],
        },
        {
          dir: 'policies',
          target: 'skills/{$SKILL$}/policies',
          routes: [{ source: 'hard-stops.md', target: ['skills/coding/build'] }],
          files: [{ shortPath: 'hard-stops.md', fullPath: policyPath }],
        },
      ],
      langFileAssets: [],
      sharedAssets: [],
      sharedFileAssets: [],
    };
    const violations = await findSkillAssetRefViolations(assets);
    expect(
      violations.some((v) => v.includes('coding/tweak/SKILL.md') && v.includes('未路由到本技能')),
    ).toBe(true);
  });

  it('引用未路由（默认全量分发）的注入文件不违规', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-route-ok-'));
    const skillPath = path.join(tmpDir, 'SKILL.md');
    const policyPath = path.join(tmpDir, 'hard-stops.md');
    await writeFile(skillPath, '按 `./policies/hard-stops.md` 拦截\n', 'utf-8');
    await writeFile(policyPath, '硬停止\n', 'utf-8');

    const assets: Assets = {
      langDirAssets: [
        {
          dir: 'skills',
          target: 'skills',
          routes: [],
          files: [{ shortPath: 'coding/tweak/SKILL.md', fullPath: skillPath }],
        },
        {
          dir: 'policies',
          target: 'skills/{$SKILL$}/policies',
          routes: [],
          files: [{ shortPath: 'hard-stops.md', fullPath: policyPath }],
        },
      ],
      langFileAssets: [],
      sharedAssets: [],
      sharedFileAssets: [],
    };
    expect(await findSkillAssetRefViolations(assets)).toEqual([]);
  });
});

/**
 * 附带技能（第三方工具，如 archify / diagram-design）。
 *
 * 它们是「交付图」工具，不是 Polaris 工作流的一环：落 skills 根目录的独立目录、
 * 不改写 {{SKN_SPR}}、不做 policies 注入、维护者文档不下发。
 *
 * 源目录由 `POLARIS_BUNDLED_SKILLS_SOURCE` 指向。真实源在 `devops/vendor/bundled-skills`，
 * 那是开发态资产（不入 git、不入 npm 包），因此这里用 fixture —— 测试不依赖仓库里有没有真实技能。
 */
describe('bundled skills 安装（第三方工具，不进技能族）', () => {
  it('附带技能全部钉死版本（否则同一 polaris 版本在不同日期装出不同内容）', () => {
    for (const { spec, method } of githubCopyDependencies()) {
      expect(
        Boolean('version' in method.pin || 'commit' in method.pin),
        `${spec.id} 未钉版本（pin.track = default-branch），会随上游默认分支漂移`,
      ).toBe(true);
    }
  });
  /** 造一个最小源目录：两个技能各含 SKILL.md、references/ 与 PROVENANCE.md */
  async function makeBundledSource(): Promise<string> {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'polaris-bundled-src-'));
    for (const name of ['archify', 'diagram-design']) {
      await mkdir(path.join(dir, name, 'references'), { recursive: true });
      await writeFile(
        path.join(dir, name, 'SKILL.md'),
        `---\nname: ${name}\n---\n\n# ${name}\n`,
        'utf-8',
      );
      await writeFile(path.join(dir, name, 'references', 'note.md'), 'ref\n', 'utf-8');
      await writeFile(path.join(dir, name, 'PROVENANCE.md'), '# 来源\n', 'utf-8');
    }
    return dir;
  }

  /** 用指定源目录跑一次安装，返回安装根目录 */
  async function installWithSource(source: string, platform = claude): Promise<string> {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-bundled-'));
    const previous = process.env.POLARIS_BUNDLED_SKILLS_SOURCE;
    process.env.POLARIS_BUNDLED_SKILLS_SOURCE = source;
    try {
      await installPolarisForPlatform(tmpDir, platform, true, 'zh', 'project');
    } finally {
      if (previous === undefined) {
        delete process.env.POLARIS_BUNDLED_SKILLS_SOURCE;
      } else {
        process.env.POLARIS_BUNDLED_SKILLS_SOURCE = previous;
      }
    }
    return tmpDir;
  }

  it('版本标记与钉值不一致时视为缺失（否则改了钉值老用户永远不更新）', async () => {
    const source = await makeBundledSource();
    const dep = githubCopyDependencies().find((item) => item.spec.id === 'archify')!;
    const pinned = pinExpectation(dep.method);

    // 没有标记文件（历史副本）→ 按缺失处理，宁可重拉一次
    expect(await isBundledSkillPresent(source, dep)).toBe(false);

    await writeFile(path.join(source, 'archify', '.polaris-bundled-ref'), `${pinned}\n`, 'utf-8');
    expect(await isBundledSkillPresent(source, dep)).toBe(true);

    // 钉值升了 → 再次视为缺失，触发重新拉取
    const bumped: GithubCopyDependency = {
      ...dep,
      method: { ...dep.method, pin: { version: '9.9.10' } },
    };
    expect(await isBundledSkillPresent(source, bumped)).toBe(false);
  });

  it(
    'claude：落 skills 根目录独立目录，维护者文档不下发',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const source = await makeBundledSource();
      const tmpDir = await installWithSource(source);

      await access(path.join(tmpDir, '.claude/skills/archify/SKILL.md'));
      await access(path.join(tmpDir, '.claude/skills/archify/references/note.md'));
      await access(path.join(tmpDir, '.claude/skills/diagram-design/SKILL.md'));

      // 不得被当成技能族成员：不进 polaris/，也不注入 policies
      await expect(access(path.join(tmpDir, '.claude/skills/polaris/archify'))).rejects.toThrow();
      await expect(access(path.join(tmpDir, '.claude/skills/archify/policies'))).rejects.toThrow();

      // PROVENANCE 只服务维护者，不随安装下发
      await expect(
        access(path.join(tmpDir, '.claude/skills/archify/PROVENANCE.md')),
      ).rejects.toThrow();
    },
  );

  it('本地源缺失时跳过，不阻断安装', { timeout: INSTALL_TIMEOUT }, async () => {
    const emptySource = await mkdtemp(path.join(os.tmpdir(), 'polaris-bundled-empty-'));
    const tmpDir = await installWithSource(emptySource);

    // 安装照常完成：polaris 技能在，附带技能不在
    await access(path.join(tmpDir, '.claude/skills/polaris/coding/specify/SKILL.md'));
    await expect(access(path.join(tmpDir, '.claude/skills/archify'))).rejects.toThrow();
  });

  it(
    'flat 布局下同样落 skills 根目录（不扁平成 polaris- 前缀）',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const source = await makeBundledSource();
      const tmpDir = await installWithSource(source, trae);

      const skillsRoot = path.join(tmpDir, '.trae/skills');
      await access(path.join(skillsRoot, 'archify/SKILL.md'));
      await expect(access(path.join(skillsRoot, 'polaris-archify'))).rejects.toThrow();
    },
  );
});
