/**
 * polaris-paths 路径助手单测：`~/.polaris` 解析与 sudo 家目录语义。
 *
 * sudo 下 `os.homedir()` 是 root 的家目录；`getPolarisHomeDir` 设有 SUDO_USER 时
 * 按 /etc/passwd 解析真实发起用户的家目录 —— 否则 `sudo polaris uninstall`
 * 删 root 的 `.polaris`、用户的原样留下。/etc/passwd 缺该用户（LDAP 等非常规
 * 环境）回落 `os.homedir()`，行为与无 sudo 一致。
 */
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  findUserHomeInPasswd,
  getPolarisHomeDir,
} from '../../src/core/assets/polaris-paths.js';

const PASSWD_SAMPLE = [
  'root:x:0:0:root:/var/root:/bin/sh',
  '_www:x:70:70:Web Server:/Library/WebServer:/usr/bin/false',
  'nohome:x:1000:1000:::',
  '',
].join('\n');

const savedSudoUser = process.env.SUDO_USER;
const savedHomeDir = process.env.POLARIS_HOME_DIR;

afterEach(() => {
  if (savedSudoUser === undefined) delete process.env.SUDO_USER;
  else process.env.SUDO_USER = savedSudoUser;
  if (savedHomeDir === undefined) delete process.env.POLARIS_HOME_DIR;
  else process.env.POLARIS_HOME_DIR = savedHomeDir;
});

describe('findUserHomeInPasswd', () => {
  it('命中用户返回第 6 字段（家目录）', () => {
    expect(findUserHomeInPasswd(PASSWD_SAMPLE, 'root')).toBe('/var/root');
    expect(findUserHomeInPasswd(PASSWD_SAMPLE, '_www')).toBe('/Library/WebServer');
  });

  it('家目录字段为空返回 null；用户不存在返回 null', () => {
    expect(findUserHomeInPasswd(PASSWD_SAMPLE, 'nohome')).toBeNull();
    expect(findUserHomeInPasswd(PASSWD_SAMPLE, 'no-such-user')).toBeNull();
    expect(findUserHomeInPasswd('', 'root')).toBeNull();
  });
});

describe('getPolarisHomeDir', () => {
  it('POLARIS_HOME_DIR 覆盖优先于一切（含 SUDO_USER）', () => {
    process.env.SUDO_USER = 'root';
    process.env.POLARIS_HOME_DIR = '/tmp/polaris-home-override';
    expect(getPolarisHomeDir()).toBe('/tmp/polaris-home-override');
  });

  it('SUDO_USER 指向不存在的用户 → 回落 os.homedir()（与无 sudo 一致）', () => {
    if (process.platform === 'win32') return;
    delete process.env.POLARIS_HOME_DIR;
    process.env.SUDO_USER = 'no-such-polaris-test-user';
    expect(getPolarisHomeDir()).toBe(path.join(os.homedir(), '.polaris'));
  });

  it('未 sudo（无 SUDO_USER）→ os.homedir()/.polaris', () => {
    delete process.env.POLARIS_HOME_DIR;
    delete process.env.SUDO_USER;
    expect(getPolarisHomeDir()).toBe(path.join(os.homedir(), '.polaris'));
  });
});
