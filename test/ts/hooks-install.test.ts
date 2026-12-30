/**
 * installPolarisHooksForPlatform：Trae hooks.json / Cursor 原生 hooks.json / Claude settings 写入与合并测试。
 */
import path from 'path';
import { mkdtemp, readFile, writeFile, mkdir } from 'fs/promises';
import os from 'os';
import { describe, expect, it } from 'vitest';

import {
  installPolarisHooksForPlatform,
  removePolarisHooksForPlatform,
  resolveHooksConfigPath,
} from '../../src/core/platform/hooks.js';
import { readAssets } from '../../src/core/assets/manifest.js';
import { PLATFORMS } from '../../src/core/platform/platforms.js';

const claude = PLATFORMS.find((p) => p.id === 'claude')!;
const cursor = PLATFORMS.find((p) => p.id === 'cursor')!;
const trae = PLATFORMS.find((p) => p.id === 'trae')!;
const traeCn = PLATFORMS.find((p) => p.id === 'trae-cn')!;

async function loadAssets() {
  return readAssets('zh');
}

describe('resolveHooksConfigPath', () => {
  it('trae/cursor → hooks.json；claude project → settings.local.json', () => {
    expect(resolveHooksConfigPath('/tmp/.trae', trae, 'project')).toBe(
      path.join('/tmp/.trae', 'hooks.json'),
    );
    expect(resolveHooksConfigPath('/tmp/.claude', claude, 'project')).toBe(
      path.join('/tmp/.claude', 'settings.local.json'),
    );
    expect(resolveHooksConfigPath('/tmp/.claude', claude, 'global')).toBe(
      path.join('/tmp/.claude', 'settings.json'),
    );
    expect(resolveHooksConfigPath('/tmp/proj/.trae', traeCn, 'project', '/tmp/home')).toBe(
      path.join('/tmp/home', '.trae-cn', 'hooks.json'),
    );
  });

  it('cursor project/global 均为 context 下 hooks.json（Cursor 原生 hooks 位置）', () => {
    expect(resolveHooksConfigPath('/tmp/proj/.cursor', cursor, 'project')).toBe(
      path.join('/tmp/proj/.cursor', 'hooks.json'),
    );
    expect(resolveHooksConfigPath('/tmp/home/.cursor', cursor, 'global')).toBe(
      path.join('/tmp/home/.cursor', 'hooks.json'),
    );
  });
});

describe('installPolarisHooksForPlatform Trae', () => {
  it('不存在时写出完整 hooks.json，含 SessionStart', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-trae-'));
    const baseDir = path.join(tmpDir, '.trae');
    await mkdir(baseDir, { recursive: true });
    const asset = await loadAssets();

    const result = await installPolarisHooksForPlatform(baseDir, trae, 'project', asset, false);
    expect(result.installed).toBe(true);

    const raw = await readFile(path.join(baseDir, 'hooks.json'), 'utf-8');
    const parsed = JSON.parse(raw) as {
      hooks?: { SessionStart?: unknown[] };
      $schema?: string;
    };
    expect(parsed.$schema).toBeTruthy();
    expect(parsed.hooks?.SessionStart?.length).toBeGreaterThan(0);
    expect(raw).toContain('.trae/skills/polaris/hooks/session-start.mjs');
    expect(raw).not.toContain('CLAUDE_PLUGIN_ROOT');
  });

  it('已存在 + !overwrite：保留用户事件，合入 SessionStart 且 command 不重复', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-trae-merge-'));
    const baseDir = path.join(tmpDir, '.trae');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'hooks.json');
    await writeFile(
      dest,
      JSON.stringify(
        {
          hooks: {
            CustomEvent: [{ matcher: 'x', hooks: [{ type: 'command', command: 'echo user' }] }],
            SessionStart: [
              {
                matcher: 'startup|resume',
                hooks: [
                  {
                    type: 'command',
                    command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs"',
                  },
                ],
              },
            ],
          },
        },
        null,
        2,
      ),
      'utf-8',
    );

    const asset = await loadAssets();
    const result = await installPolarisHooksForPlatform(baseDir, trae, 'project', asset, false);
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      hooks: Record<string, Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>>;
    };
    expect(parsed.hooks.CustomEvent).toHaveLength(1);
    const session = parsed.hooks.SessionStart;
    expect(session.some((g) => g.matcher === 'startup|resume')).toBe(true);
    const commands = session.flatMap((g) => (g.hooks ?? []).map((h) => h.command));
    const polarisCmds = commands.filter((c) => c?.includes('session-start.mjs'));
    expect(polarisCmds).toHaveLength(1);
  });

  it('已存在 + overwrite：整文件替换为模板', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-trae-ow-'));
    const baseDir = path.join(tmpDir, '.trae');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'hooks.json');
    await writeFile(
      dest,
      JSON.stringify({ hooks: { CustomEvent: [{ matcher: 'keep-me' }] } }, null, 2),
      'utf-8',
    );

    const asset = await loadAssets();
    const result = await installPolarisHooksForPlatform(baseDir, trae, 'project', asset, true);
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      hooks: Record<string, unknown>;
    };
    expect(parsed.hooks.CustomEvent).toBeUndefined();
    expect(parsed.hooks.SessionStart).toBeTruthy();
  });
});

describe('installPolarisHooksForPlatform Trae-CN', () => {
  it('项目级安装写入用户目录 hooks.json，command 指向 .trae 下的脚本', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-trae-cn-'));
    const baseDir = path.join(tmpDir, '.trae');
    const homeDir = path.join(tmpDir, 'home');
    await mkdir(baseDir, { recursive: true });
    const asset = await loadAssets();

    const result = await installPolarisHooksForPlatform(
      baseDir,
      traeCn,
      'project',
      asset,
      false,
      homeDir,
    );
    expect(result.installed).toBe(true);

    const dest = path.join(homeDir, '.trae-cn', 'hooks.json');
    const raw = await readFile(dest, 'utf-8');
    const parsed = JSON.parse(raw) as {
      version?: number;
      hooks?: { SessionStart?: Array<{ hooks?: Array<{ command?: string }> }> };
    };
    expect(parsed.version).toBe(1);
    expect(parsed.hooks?.SessionStart?.length).toBeGreaterThan(0);
    expect(raw).toContain('.trae/skills/polaris/hooks/session-start.mjs');
    expect(raw).not.toContain('.trae-cn/skills/');
    await expect(readFile(path.join(baseDir, 'settings.local.json'), 'utf-8')).rejects.toThrow();
  });

  it('已有用户 hooks 时合并 SessionStart，不删掉原事件', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-trae-cn-merge-'));
    const homeDir = path.join(tmpDir, 'home');
    const dest = path.join(homeDir, '.trae-cn', 'hooks.json');
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(
      dest,
      JSON.stringify({
        version: 1,
        hooks: {
          Stop: [{ hooks: [{ type: 'command', command: 'echo user' }] }],
        },
      }),
      'utf-8',
    );
    const asset = await loadAssets();

    const result = await installPolarisHooksForPlatform(
      path.join(tmpDir, '.trae'),
      traeCn,
      'project',
      asset,
      true,
      homeDir,
    );
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      version?: number;
      hooks: Record<string, unknown>;
    };
    expect(parsed.version).toBe(1);
    expect(parsed.hooks.Stop).toBeTruthy();
    expect(parsed.hooks.SessionStart).toBeTruthy();
  });
});

describe('installPolarisHooksForPlatform Claude settings', () => {
  it('settings 不存在时创建 settings.local.json，含 hooks.SessionStart', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-claude-'));
    const baseDir = path.join(tmpDir, '.claude');
    await mkdir(baseDir, { recursive: true });
    const asset = await loadAssets();

    const result = await installPolarisHooksForPlatform(baseDir, claude, 'project', asset, false);
    expect(result.installed).toBe(true);

    const raw = await readFile(path.join(baseDir, 'settings.local.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { hooks?: { SessionStart?: unknown[] } };
    expect(parsed.hooks?.SessionStart?.length).toBeGreaterThan(0);
    expect(raw).toContain('.claude/skills/polaris/hooks/session-start.mjs');
  });

  it('已有其它键 + !overwrite：其它键保留，hooks 合并', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-claude-merge-'));
    const baseDir = path.join(tmpDir, '.claude');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'settings.local.json');
    await writeFile(
      dest,
      JSON.stringify(
        {
          permissions: { allow: ['Bash'] },
          hooks: {
            PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre' }] }],
          },
        },
        null,
        2,
      ),
      'utf-8',
    );

    const asset = await loadAssets();
    const result = await installPolarisHooksForPlatform(baseDir, claude, 'project', asset, false);
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      permissions?: { allow?: string[] };
      hooks: Record<string, unknown[]>;
    };
    expect(parsed.permissions?.allow).toEqual(['Bash']);
    expect(parsed.hooks.PreToolUse).toHaveLength(1);
    expect(parsed.hooks.SessionStart).toBeTruthy();
  });

  it('overwrite：其它键保留，hooks 被模板替换', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-claude-ow-'));
    const baseDir = path.join(tmpDir, '.claude');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'settings.local.json');
    await writeFile(
      dest,
      JSON.stringify(
        {
          permissions: { allow: ['Bash'] },
          hooks: {
            PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo pre' }] }],
          },
        },
        null,
        2,
      ),
      'utf-8',
    );

    const asset = await loadAssets();
    const result = await installPolarisHooksForPlatform(baseDir, claude, 'project', asset, true);
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      permissions?: { allow?: string[] };
      hooks: Record<string, unknown>;
    };
    expect(parsed.permissions?.allow).toEqual(['Bash']);
    expect(parsed.hooks.PreToolUse).toBeUndefined();
    expect(parsed.hooks.SessionStart).toBeTruthy();
  });
});

describe('installPolarisHooksForPlatform Cursor 原生格式', () => {
  it('不存在时写 .cursor/hooks.json：version=1 + sessionStart 扁平条目（无 Claude 分组嵌套/$schema）', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-cursor-'));
    const baseDir = path.join(tmpDir, '.cursor');
    await mkdir(baseDir, { recursive: true });
    const asset = await loadAssets();

    const result = await installPolarisHooksForPlatform(baseDir, cursor, 'project', asset, false);
    expect(result.installed).toBe(true);

    const dest = path.join(baseDir, 'hooks.json');
    const raw = await readFile(dest, 'utf-8');
    const parsed = JSON.parse(raw) as {
      version?: number;
      hooks?: { sessionStart?: Array<{ type?: string; command?: string }>; SessionStart?: unknown };
    };
    expect(parsed.version).toBe(1);
    expect(parsed.hooks?.SessionStart).toBeUndefined();
    expect(parsed.hooks?.sessionStart?.length).toBeGreaterThan(0);
    expect(parsed.hooks?.sessionStart?.[0]?.command).toContain(
      '.cursor/skills/polaris/hooks/session-start.mjs',
    );
    expect(raw).not.toContain('CLAUDE_PLUGIN_ROOT');
    expect(raw).not.toContain('$schema');
    await expect(readFile(path.join(baseDir, 'settings.local.json'), 'utf-8')).rejects.toThrow();
  });

  it('已有用户原生事件 + !overwrite：用户事件保留，sessionStart 合入且旧托管 command 被替换', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-cursor-merge-'));
    const baseDir = path.join(tmpDir, '.cursor');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'hooks.json');
    await writeFile(
      dest,
      JSON.stringify({
        version: 1,
        hooks: {
          beforeShellExecution: [{ command: 'echo user-shell' }],
          sessionStart: [
            { type: 'command', command: 'node "/old/path/skills/polaris/hooks/session-start.mjs"' },
          ],
        },
      }),
      'utf-8',
    );

    const asset = await loadAssets();
    const result = await installPolarisHooksForPlatform(baseDir, cursor, 'project', asset, false);
    expect(result.installed).toBe(true);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      version?: number;
      hooks: Record<string, Array<{ command?: string }>>;
    };
    expect(parsed.version).toBe(1);
    expect(parsed.hooks.beforeShellExecution?.map((e) => e.command)).toEqual(['echo user-shell']);
    const commands = (parsed.hooks.sessionStart ?? []).map((e) => e.command ?? '');
    expect(commands).toHaveLength(1);
    expect(commands[0]).toContain('.cursor/skills/polaris/hooks/session-start.mjs');
  });

  it('同 command 重复安装不重复追加；overwrite 整文件替换', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-cursor-dup-'));
    const baseDir = path.join(tmpDir, '.cursor');
    await mkdir(baseDir, { recursive: true });
    const asset = await loadAssets();

    await installPolarisHooksForPlatform(baseDir, cursor, 'project', asset, false);
    await installPolarisHooksForPlatform(baseDir, cursor, 'project', asset, false);
    const first = JSON.parse(
      await readFile(path.join(baseDir, 'hooks.json'), 'utf-8'),
    ) as { hooks: Record<string, Array<{ command?: string }>> };
    expect(first.hooks.sessionStart).toHaveLength(1);

    await writeFile(
      path.join(baseDir, 'hooks.json'),
      JSON.stringify({ version: 1, hooks: { stop: [{ command: 'echo user' }] } }),
      'utf-8',
    );
    await installPolarisHooksForPlatform(baseDir, cursor, 'project', asset, true);
    const overwritten = JSON.parse(
      await readFile(path.join(baseDir, 'hooks.json'), 'utf-8'),
    ) as { hooks: Record<string, unknown> };
    expect(overwritten.hooks.stop).toBeUndefined();
    expect(overwritten.hooks.sessionStart).toBeTruthy();
  });

  it('removePolarisHooksForPlatform：剔除托管条目，用户自有条目与其它事件保留', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'polaris-hooks-cursor-rm-'));
    const baseDir = path.join(tmpDir, '.cursor');
    await mkdir(baseDir, { recursive: true });
    const dest = path.join(baseDir, 'hooks.json');
    await writeFile(
      dest,
      JSON.stringify({
        version: 1,
        hooks: {
          sessionStart: [
            { type: 'command', command: 'echo user-session' },
            {
              type: 'command',
              command: 'node ".cursor/skills/polaris/hooks/session-start.mjs"',
            },
          ],
          beforeShellExecution: [{ command: 'echo user-shell' }],
        },
      }),
      'utf-8',
    );

    const result = await removePolarisHooksForPlatform(baseDir, cursor, 'project');
    expect(result.removed).toBe(1);

    const parsed = JSON.parse(await readFile(dest, 'utf-8')) as {
      version?: number;
      hooks: Record<string, Array<{ command?: string }>>;
    };
    expect(parsed.version).toBe(1);
    expect(parsed.hooks.sessionStart?.map((e) => e.command)).toEqual(['echo user-session']);
    expect(parsed.hooks.beforeShellExecution?.map((e) => e.command)).toEqual(['echo user-shell']);
  });
});
