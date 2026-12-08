#!/usr/bin/env node
/**
 * boundary-scan.mjs — 模块边界越界引用粗筛（语言无关）
 *
 * 机械提取变更文件的 import / require / use / include 语句，按 out_of_scope 的
 * 目录名片段粗筛可疑越界引用，输出 JSON 供 LLM 复核确认。
 *
 * 用法：
 *   node boundary-scan.mjs \
 *     --out-of-scope "legacy,experimental" \
 *     --files src/module-a/foo.js src/module-b/bar.py
 *
 * 输出（JSON 单行到 stdout）：
 *   {"suspicious":[{"file":"src/module-a/foo.js","line":3,"import":"import {x} from '../legacy/old'","matched":"legacy"}]}
 *
 * 说明：本脚本是**粗筛**——import 提取按语言无关正则、路径映射按 out_of_scope 的
 * 目录名片段做字面匹配，不做语言级语义解析；可能漏报（相对路径、别名、动态加载）
 * 也可能误报（同名目录）。结果必须由 LLM 复核确认后再记结论。
 */

import { readFileSync } from 'node:fs';

const IMPORT_PATTERNS = [
  // Java: import com.foo.Bar; / import static com.foo.Bar.*;
  /^\s*import\s+(?:static\s+)?([\w.*]+)\s*;/,
  // Python: from foo.bar import X
  /^\s*from\s+([\w.]+)\s+import\s+/,
  // Python: import foo.bar（裸模块路径，行尾无分号）
  /^\s*import\s+([\w.]+)\s*$/,
  // JS/TS: import X from 'foo' / import {X} from 'foo' / import * as X from 'foo'
  /^\s*import\s+[\w{},*\s]+?\s*from\s*['"]([^'"]+)['"]/,
  // JS: import 'foo'（副作用导入）
  /^\s*import\s+['"]([^'"]+)['"]/,
  // JS: const x = require('foo')
  /^\s*(?:const|let|var)\s+[\w{},*\s]+=\s*require\(['"]([^'"]+)['"]\)/,
  // Go: import "foo"（单行）
  /^\s*import\s+['"]([^'"]+)['"]/,
  // Rust: use foo::bar;
  /^\s*use\s+([\w:]+)::/,
  // C/C++: #include "foo.h" / #include <foo/bar.h>
  /^\s*#include\s+[<"]([^>"]+)[>"]/,
];

/** 从源码内容提取 import 目标（去重保持顺序，返回 {line, raw, target}[]） */
function extractImports(content) {
  const out = [];
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const re of IMPORT_PATTERNS) {
      const m = line.match(re);
      if (m && m[1]) {
        out.push({ line: i + 1, raw: line.trim(), target: m[1] });
        break;
      }
    }
  }
  return out;
}

function parseArgs(argv) {
  const args = { outOfScope: [], files: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out-of-scope') {
      args.outOfScope = (argv[++i] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (argv[i] === '--files') {
      for (i += 1; i < argv.length && !argv[i].startsWith('--'); i += 1) {
        args.files.push(argv[i]);
      }
      i -= 1;
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.outOfScope.length === 0 || args.files.length === 0) {
    console.error('Usage: boundary-scan.mjs --out-of-scope "a,b" --files <file...>');
    process.exit(1);
  }

  const suspicious = [];
  for (const file of args.files) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue; // 文件读不到则跳过（删除的文件不算越界引用）
    }
    for (const imp of extractImports(content)) {
      for (const prefix of args.outOfScope) {
        if (imp.target.includes(prefix)) {
          suspicious.push({ file, line: imp.line, import: imp.raw, matched: prefix });
          break;
        }
      }
    }
  }

  process.stdout.write(`${JSON.stringify({ suspicious })}\n`);
}

try {
  main();
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
