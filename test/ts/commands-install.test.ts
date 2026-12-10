/**
 * commands 安装的集成单测：落盘路径与 {{SKN_SPR}} 按平台布局展开。
 */
import path from 'path';
import { access, mkdtemp, readFile } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';

import { installPolarisForPlatform } from '../../src/core/install.js';
import {
  COMMAND_NAME_PREFIX_PLACEHOLDER,
  COMMAND_NAMESPACE_PLACEHOLDER,
  expandCommandNames,
  resolveCommandDest,
  resolveCommandNamespace,
} from '../../src/core/install/commands.js';
import { SKILL_NAME_PREFIX_PLACEHOLDER } from '../../src/core/install/skills.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const cursor = PLATFORMS.find((p) => p.id === 'cursor')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;

/** 菜单命令中引用的八个技能，按布局展开后的期望形态 */
const referencedSkills = {
  nested: [
    'polaris:coding:specify',
    'polaris:prd:discovery',
    'polaris:prd:userstory',
    'polaris:prd:readiness',
    'polaris:testing:discovery',
    'polaris:testing:acceptance',
    'polaris:testing:review',
    'polaris:debug:diagnose',
  ],
  flat: [
    'polaris-coding-specify',
    'polaris-prd-discovery',
    'polaris-prd-userstory',
    'polaris-prd-readiness',
    'polaris-testing-discovery',
    'polaris-testing-acceptance',
    'polaris-testing-review',
    'polaris-debug-diagnose',
  ],
} as const;

// installPolarisForPlatform 会拷贝全部资产（约 200+ 文件），单测需放宽默认 5s 超时
const INSTALL_TIMEOUT = 60_000;

describe('installPolarisForPlatform commands', () => {
  it(
    'claude nested：菜单命令落盘且技能名展开为冒号分隔',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-cmd-claude-'));
      await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');

      const command = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/flow.md'),
        'utf-8',
      );

      expect(command).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);
      for (const skill of referencedSkills.nested) {
        expect(command).toContain(skill);
      }
      // 路由表编号齐全（P01–P02 / R / T + 可用的 M01 / M02 / M11；M12 标「暂不可用」不作断言）
      for (const code of [
        'P01',
        'P02',
        'M01',
        'M02',
        'M11',
        'R01',
        'R02',
        'R03',
        'T01',
        'T02',
        'T03',
      ]) {
        expect(command).toContain(`**${code}**`);
      }

      // 分类子目录原样保留：coding/ prd/ maintance/
      const nestedNormal = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/coding/normal.md'),
        'utf-8',
      );
      expect(nestedNormal).toContain('polaris:coding:normal');
      // nested 平台命令名从路径推导，{{CMD_NS}} 展开为空，name 保持裸 stem
      expect(nestedNormal).toContain('name: normal');
      expect(nestedNormal).not.toContain(COMMAND_NAMESPACE_PLACEHOLDER);
      expect(
        await readFile(path.join(tmpDir, '.claude/commands/psfl/prd/readiness.md'), 'utf-8'),
      ).toContain('polaris:prd:readiness');
      // prd 族级命令与同族子目录命令同级共存（同 prototype 形态）
      const prdEntry = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/prd.md'),
        'utf-8',
      );
      expect(prdEntry).toContain('polaris:prd:discovery');
      expect(prdEntry).toContain('/psfl:prd');
      // discovery 已迁移为族级命令，原分类子目录文件不得再落盘
      await expect(
        access(path.join(tmpDir, '.claude/commands/psfl/prd/discovery.md')),
      ).rejects.toThrow();
      expect(
        await readFile(path.join(tmpDir, '.claude/commands/psfl/maintance/hotfix.md'), 'utf-8'),
      ).toContain('psfl:maintance:hotfix');
      // M01 / M02 两个入口命令都交出到 debug 族入口技能：{{SKN_SPR}} 按 skillsLayout 展开为冒号
      expect(
        await readFile(path.join(tmpDir, '.claude/commands/psfl/maintance/bugfix.md'), 'utf-8'),
      ).toContain('polaris:debug:diagnose');

      // 原型族两个独立入口：族级命令 prototype.md 与分类子目录 prototype/review.md 同级共存
      // （全仓首例，故显式断言落盘路径未被目录吞掉）
      const prototypeEntry = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/prototype.md'),
        'utf-8',
      );
      expect(prototypeEntry).toContain('polaris:prototype:blueprint');
      // 命令名占位符展开为冒号：/psfl:prototype（不是 /psfl:prototype:prototype）
      expect(prototypeEntry).toContain('/psfl:prototype');
      expect(
        await readFile(path.join(tmpDir, '.claude/commands/psfl/prototype/review.md'), 'utf-8'),
      ).toContain('polaris:prototype:review');

      // 测试用例设计：testing 族命令 create-testcase.md 交出到 testing 族入口技能
      const testcaseEntry = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/testing/create-testcase.md'),
        'utf-8',
      );
      expect(testcaseEntry).toContain('polaris:testing:discovery');
      expect(testcaseEntry).toContain('/psfl:testing:create-testcase');

      // 验收标准编写：testing 族命令 acceptance.md 交出到 acceptance 技能（同 flow 菜单 T02）
      const acceptanceEntry = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/testing/acceptance.md'),
        'utf-8',
      );
      expect(acceptanceEntry).toContain('polaris:testing:acceptance');
    },
  );

  it(
    'trae namespaced-flat：落 psfl/ 一层，name 补回分类命名空间，命令名全冒号',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-cmd-trae-'));
      await installPolarisForPlatform(tmpDir, trae, true, 'zh', 'project');

      // 命名空间目录保留；入口命令落到 psfl/flow.md
      const command = await readFile(
        path.join(tmpDir, '.trae/commands/psfl/flow.md'),
        'utf-8',
      );

      expect(command).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);
      expect(command).not.toContain(COMMAND_NAME_PREFIX_PLACEHOLDER);
      expect(command).not.toContain(COMMAND_NAMESPACE_PLACEHOLDER);
      // 技能布局仍是 flat → 正文技能名展开为连字符形态
      for (const skill of referencedSkills.flat) {
        expect(command).toContain(skill);
      }
      // 顶层命令：菜单显示 psfl:flow，triggers 与 name 必须一致
      expect(command).toContain('/psfl:flow');
      expect(command).toContain('name: flow'); // 顶层无分类，{{CMD_NS}} 展开为空
      expect(command).not.toContain('/psfl/');
      // 0.9.1 的 flat 顶层文件不得残留
      await expect(
        access(path.join(tmpDir, '.trae/commands/psfl-flow.md')),
      ).rejects.toThrow();

      // 分类压进文件名、psfl/ 下不建子目录；{{CMD_NS}} 把分类带回 name
      const normal = await readFile(
        path.join(tmpDir, '.trae/commands/psfl/coding-normal.md'),
        'utf-8',
      );
      expect(normal).toContain('name: coding:normal');
      expect(normal).toContain('polaris-coding-normal');
      expect(normal).toContain('/psfl:coding:normal');
      expect(normal).not.toContain('/psfl:coding-normal');
      expect(normal).not.toContain(COMMAND_NAMESPACE_PLACEHOLDER);
      await expect(access(path.join(tmpDir, '.trae/commands/psfl/coding'))).rejects.toThrow();
      await expect(
        access(path.join(tmpDir, '.trae/commands/psfl-coding-normal.md')),
      ).rejects.toThrow();
      // 跨族命令同样：name 带分类、命令名全冒号、落盘仍是一层平铺
      const testcase = await readFile(
        path.join(tmpDir, '.trae/commands/psfl/testing-create-testcase.md'),
        'utf-8',
      );
      expect(testcase).toContain('name: testing:create-testcase');
      expect(testcase).toContain('/psfl:testing:create-testcase');
      expect(
        await readFile(path.join(tmpDir, '.trae/commands/psfl/prd-readiness.md'), 'utf-8'),
      ).toContain('/psfl:prd:readiness');
    },
  );

  it(
    'trae-cn namespaced-flat：与 trae 共用 .trae/commands/psfl/，name 同样补回分类',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const traeCn = PLATFORMS.find((p) => p.id === 'trae-cn')!;
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-cmd-trae-cn-'));
      await installPolarisForPlatform(tmpDir, traeCn, true, 'zh', 'project');

      const command = await readFile(
        path.join(tmpDir, '.trae/commands/psfl/flow.md'),
        'utf-8',
      );
      expect(command).toContain('/psfl:flow');
      expect(command).toContain('name: flow');
      expect(command).toContain('polaris-coding-specify');
      expect(command).not.toContain('/psfl/');
      const hotfix = await readFile(
        path.join(tmpDir, '.trae/commands/psfl/maintance-hotfix.md'),
        'utf-8',
      );
      expect(hotfix).toContain('name: maintance:hotfix');
      expect(hotfix).toContain('/psfl:maintance:hotfix');
    },
  );

  it(
    'cursor flat：命令扁平落到 commands/ 顶层，命令名分隔符展开为连字符',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-cmd-cursor-'));
      await installPolarisForPlatform(tmpDir, cursor, true, 'zh', 'project');

      // 入口命令：Cursor CLI 只读 .cursor/commands/ 顶层 .md，故落盘为 psfl-flow.md
      const command = await readFile(
        path.join(tmpDir, '.cursor/commands/psfl-flow.md'),
        'utf-8',
      );
      expect(command).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);
      expect(command).not.toContain(COMMAND_NAME_PREFIX_PLACEHOLDER);
      // cursor 的 skillsLayout 仍是 nested → 正文里的技能名仍展开为冒号形式
      for (const skill of referencedSkills.nested) {
        expect(command).toContain(skill);
      }
      // 命令名按 commandLayout=flat 展开为连字符
      expect(command).toContain('/psfl-flow');
      // 不得再存在 polaris 命名空间目录（对 CLI 多一层就完全读不到）
      await expect(access(path.join(tmpDir, '.cursor/commands/psfl'))).rejects.toThrow();

      // 分类子目录被扁平化为 psfl-<路径>；flat 平台同样不注入命名空间
      const flatNormal = await readFile(
        path.join(tmpDir, '.cursor/commands/psfl-coding-normal.md'),
        'utf-8',
      );
      expect(flatNormal).toContain('/psfl-coding-normal');
      expect(flatNormal).toContain('name: normal');
      expect(flatNormal).not.toContain(COMMAND_NAMESPACE_PLACEHOLDER);
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-prd-readiness.md'), 'utf-8'),
      ).toContain('/psfl-prd-readiness');
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-maintance-hotfix.md'), 'utf-8'),
      ).toContain('/psfl-maintance-hotfix');
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-maintance-bugfix.md'), 'utf-8'),
      ).toContain('/psfl-maintance-bugfix');
      // testing 族命令 create-testcase.md 扁平化为 psfl-testing-create-testcase.md
      expect(
        await readFile(
          path.join(tmpDir, '.cursor/commands/psfl-testing-create-testcase.md'),
          'utf-8',
        ),
      ).toContain('/psfl-testing-create-testcase');
      // acceptance.md 同样扁平化，testing 族三个命令（create-testcase / acceptance / review-testcase）互不覆盖
      expect(
        await readFile(
          path.join(tmpDir, '.cursor/commands/psfl-testing-acceptance.md'),
          'utf-8',
        ),
      ).toContain('/psfl-testing-acceptance');
      // 族级命令 prototype.md 扁平化为 psfl-prototype.md，与子目录命令互不覆盖
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-prototype.md'), 'utf-8'),
      ).toContain('/psfl-prototype');
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-prototype-review.md'), 'utf-8'),
      ).toContain('/psfl-prototype-review');
      // prd 族级命令同理：psfl-prd.md 与 psfl-prd-readiness.md 并存
      expect(
        await readFile(path.join(tmpDir, '.cursor/commands/psfl-prd.md'), 'utf-8'),
      ).toContain('/psfl-prd');
      await expect(
        access(path.join(tmpDir, '.cursor/commands/psfl-prd-discovery.md')),
      ).rejects.toThrow();
    },
  );
});

describe('resolveCommandDest', () => {
  it('nested 原样保留子目录；flat 加 psfl- 前缀并以 - 连接路径段', () => {
    expect(resolveCommandDest('flow.md', 'nested')).toBe('flow.md');
    expect(resolveCommandDest('coding/normal.md', 'nested')).toBe('coding/normal.md');
    expect(resolveCommandDest('flow.md', 'flat')).toBe('psfl-flow.md');
    expect(resolveCommandDest('coding/normal.md', 'flat')).toBe('psfl-coding-normal.md');
    expect(resolveCommandDest('maintance/hotfix.md', 'flat')).toBe('psfl-maintance-hotfix.md');
    expect(resolveCommandDest('maintance/bugfix.md', 'flat')).toBe('psfl-maintance-bugfix.md');
    // 族级命令与同族子目录命令并存：前者不得被后者吞并（全仓首例）
    expect(resolveCommandDest('prototype.md', 'flat')).toBe('psfl-prototype.md');
    expect(resolveCommandDest('prototype/review.md', 'flat')).toBe('psfl-prototype-review.md');
    expect(resolveCommandDest('prd.md', 'flat')).toBe('psfl-prd.md');
    expect(resolveCommandDest('prd/readiness.md', 'flat')).toBe('psfl-prd-readiness.md');
    expect(resolveCommandDest('testing/create-testcase.md', 'flat')).toBe(
      'psfl-testing-create-testcase.md',
    );
    expect(resolveCommandDest('testing/acceptance.md', 'flat')).toBe(
      'psfl-testing-acceptance.md',
    );
  });

  it('namespaced-flat：分类压进文件名，但不带 psfl- 前缀（命名空间由命令根提供）', () => {
    expect(resolveCommandDest('flow.md', 'namespaced-flat')).toBe('flow.md');
    expect(resolveCommandDest('coding/normal.md', 'namespaced-flat')).toBe('coding-normal.md');
    expect(resolveCommandDest('prd/readiness.md', 'namespaced-flat')).toBe('prd-readiness.md');
    expect(resolveCommandDest('testing/create-testcase.md', 'namespaced-flat')).toBe(
      'testing-create-testcase.md',
    );
    // 族级命令与同族子目录命令压平后仍互不覆盖
    expect(resolveCommandDest('prd.md', 'namespaced-flat')).not.toBe(
      resolveCommandDest('prd/readiness.md', 'namespaced-flat'),
    );
  });
});

describe('expandCommandNames', () => {
  const raw = [
    'triggers: ["/psfl{{CMD_SPR}}coding{{CMD_SPR}}normal"]',
    '入口 `/psfl{{CMD_SPR}}flow`',
    '退出 `/psfl{{CMD_SPR}}maintance{{CMD_SPR}}hotfix`',
  ].join('\n');

  it('nested 全部展开为冒号', () => {
    expect(expandCommandNames(raw, 'nested')).toContain('/psfl:coding:normal');
    expect(expandCommandNames(raw, 'nested')).toContain('/psfl:flow');
  });

  it('flat 全部展开为连字符', () => {
    expect(expandCommandNames(raw, 'flat')).toContain('/psfl-coding-normal');
    expect(expandCommandNames(raw, 'flat')).toContain('/psfl-flow');
  });

  it('namespaced-flat 同样全部展开为冒号（分类命名空间由 name 承担）', () => {
    const out = expandCommandNames(raw, 'namespaced-flat');
    expect(out).toContain('/psfl:coding:normal');
    expect(out).toContain('/psfl:flow');
    expect(out).toContain('/psfl:maintance:hotfix');
    expect(out).not.toContain('/psfl:coding-normal');
    expect(out).not.toContain(COMMAND_NAME_PREFIX_PLACEHOLDER);
  });

  it('孤立占位符也会被展开', () => {
    expect(expandCommandNames('{{CMD_SPR}}', 'flat')).toBe('-');
    expect(expandCommandNames('{{CMD_SPR}}', 'namespaced-flat')).toBe(':');
  });
});

describe('resolveCommandNamespace', () => {
  it('namespaced-flat：分类目录展开为 <分类>:，顶层命令为空', () => {
    expect(resolveCommandNamespace('coding/normal.md', 'namespaced-flat')).toBe('coding:');
    expect(resolveCommandNamespace('testing/create-testcase.md', 'namespaced-flat')).toBe(
      'testing:',
    );
    expect(resolveCommandNamespace('prd/readiness.md', 'namespaced-flat')).toBe('prd:');
    expect(resolveCommandNamespace('flow.md', 'namespaced-flat')).toBe('');
    expect(resolveCommandNamespace('prd.md', 'namespaced-flat')).toBe('');
  });

  it('nested / flat 一律为空（命令名从路径或文件名推导）', () => {
    expect(resolveCommandNamespace('coding/normal.md', 'nested')).toBe('');
    expect(resolveCommandNamespace('coding/normal.md', 'flat')).toBe('');
  });

  it('多级目录以 : 连接', () => {
    expect(resolveCommandNamespace('a/b/c.md', 'namespaced-flat')).toBe('a:b:');
  });
});

describe('testing 族技能安装', () => {
  it(
    'claude nested：四个阶段技能 + 服务型 review 进入 polaris/testing/，已退休的 case 不再落盘',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-testingfam-'));
      await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');

      // 四个阶段技能（discovery/draft/refine/ship）+ 一个服务型技能（review，不进相位表）
      // 均独立安装，name 正确且占位符已展开
      for (const skill of ['discovery', 'draft', 'refine', 'review', 'ship']) {
        const stage = await readFile(
          path.join(tmpDir, '.claude/skills/polaris/testing', skill, 'SKILL.md'),
          'utf-8',
        );
        expect(stage).toMatch(new RegExp(`^name: polaris:testing:${skill}$`, 'm'));
        expect(stage).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);
      }

      // 已退休的 case 不得再随安装落盘（职责由 draft 承接）
      await expect(
        access(path.join(tmpDir, '.claude/skills/polaris/testing/case/SKILL.md')),
      ).rejects.toThrow();

      // acceptance 保留为上游技能（产出 GWT 验收标准，供 discovery 作输入）
      const acceptanceSkill = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/testing/acceptance/SKILL.md'),
        'utf-8',
      );
      expect(acceptanceSkill).toMatch(/^name: polaris:testing:acceptance$/m);
    },
  );
});

describe('debug 族技能安装', () => {
  it(
    'claude nested：三个阶段技能 + 入口命令 + policies 随技能落盘',
    { timeout: INSTALL_TIMEOUT },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-debugfam-'));
      await installPolarisForPlatform(tmpDir, claude, true, 'zh', 'project');

      // 三个阶段技能均独立安装，name 正确且占位符已展开
      for (const phase of ['diagnose', 'patch', 'closeout']) {
        const stage = await readFile(
          path.join(tmpDir, '.claude/skills/polaris/debug', phase, 'SKILL.md'),
          'utf-8',
        );
        expect(stage).toMatch(new RegExp(`^name: polaris:debug:${phase}$`, 'm'));
        expect(stage).not.toContain(SKILL_NAME_PREFIX_PLACEHOLDER);
      }

      // 已合并掉的入口技能与 prove 阶段不得再随安装落盘
      for (const gone of ['bugfix', 'hotfix', 'prove']) {
        await expect(
          access(path.join(tmpDir, '.claude/skills/polaris/debug', gone, 'SKILL.md')),
        ).rejects.toThrow();
      }

      // 入口在命令层：两个 maintance 命令都交出到 debug:diagnose，各自只声明预期通道
      for (const entry of ['bugfix', 'hotfix']) {
        const cmd = await readFile(
          path.join(tmpDir, '.claude/commands/psfl/maintance', `${entry}.md`),
          'utf-8',
        );
        expect(cmd).toContain('polaris:debug:diagnose');
        expect(cmd).toContain(`预期通道 = \`${entry}\``);
        // 入口命令只声明通道与交出目标，不内联阶段执行细节
        expect(cmd).not.toContain('git diff');
      }

      // 族未登记为 SKILL_FAMILIES 时，debug 会塌缩成单个顶层叶技能 polaris/debug
      await expect(
        access(path.join(tmpDir, '.claude/skills/polaris/debug/SKILL.md')),
      ).rejects.toThrow();

      // 语言包顶层 policies 注入到叶技能
      await expect(
        access(
          path.join(tmpDir, '.claude/skills/polaris/debug/diagnose/policies/decision-point.md'),
        ),
      ).resolves.toBeUndefined();

      // 族级 `_shared/` 分发已于 2026-09-17 取消：族策略不再由安装器跨技能分发，
      // 具体落点（各技能自带 policies/ 或 references/）不在此钉死——见 README「共享约定」。
      // 这里只守一条：族专属策略不得泄漏到其他族。
      await expect(
        access(
          path.join(tmpDir, '.claude/skills/polaris/coding/tweak/policies/capability-tiers.md'),
        ),
      ).rejects.toThrow();

      // 产物改名：explore-brief → diagnose-brief；新增 rca-report（均归 diagnose 技能）
      const diagnose = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/debug/diagnose/SKILL.md'),
        'utf-8',
      );
      expect(diagnose).toContain('diagnose-brief.md');
      expect(diagnose).toContain('rca-report.md');
      expect(diagnose).not.toContain('explore-brief.md');

      // 模板迁移：tasks 归 diagnose、report 归 closeout
      await expect(
        access(
          path.join(tmpDir, '.claude/skills/polaris/debug/diagnose/templates/tasks-template.md'),
        ),
      ).resolves.toBeUndefined();
      await expect(
        access(
          path.join(
            tmpDir,
            '.claude/skills/polaris/debug/closeout/templates/bugfix-report-template.md',
          ),
        ),
      ).resolves.toBeUndefined();

      // 脚本调用带 $PLUGIN_ROOT 与文件参数（在 diagnose 模板内）
      const tasksTpl = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/debug/diagnose/templates/tasks-template.md'),
        'utf-8',
      );
      expect(tasksTpl).toContain('node "$PLUGIN_ROOT/scripts/tasks-lint.mjs"');

      // H14 已收窄为「需求内容非空」的准入检查（受理期不做需求预检；需求质量归 specify 澄清期）
      const hardStops = await readFile(
        path.join(tmpDir, '.claude/skills/polaris/debug/diagnose/policies/hard-stops.md'),
        'utf-8',
      );
      expect(hardStops).toContain('H14');
      expect(hardStops).toContain('polaris:coding:intake');
      expect(hardStops).toContain('准入检查');
      expect(hardStops).not.toContain('需求三要素'); // 旧口径不得回流
      const flowCmd = await readFile(
        path.join(tmpDir, '.claude/commands/psfl/flow.md'),
        'utf-8',
      );
      expect(flowCmd).toContain('不做**任何需求预检或质量判断');
    },
  );
});
