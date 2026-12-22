/**
 * tasks-lint：tasks.md 合规检查 + 结构查询（--report）。
 */
import { readFile } from 'fs/promises';

import { fileExists } from '../../utils/file-system.js';

export type TasksLintResult = {
  exitCode: number;
  pass: boolean;
  violations: string[];
};

/** 单个顶层任务（N.M）的勾选状态 */
export type TaskReportItem = {
  /** 任务编号，如 1.2 */
  id: string;
  checked: boolean;
  /** 任务标题（编号后的文本，去注释） */
  label: string;
  /** 所在行（1-based，供标注类校验与消费者定位） */
  line: number;
};

/** 单个批次（## N. 任务组）的结构信息 */
export type TaskReportBatch = {
  num: number;
  /** 组标题文本（含编号前缀，如 "## 1. 搭建数据层"） */
  title: string;
  /** 是否 Documentation Sync 组（收尾文档同步，不参与派发 / 分批决策） */
  is_doc_sync: boolean;
  top_tasks: TaskReportItem[];
  top_checked: number;
  top_total: number;
  /** 本批顶层任务是否全部勾选 */
  done: boolean;
};

/** tasks.md 结构查询结果（build Step 2 / 4 / 6 的唯一计数来源） */
export type TasksReport = {
  file: string;
  batches: TaskReportBatch[];
  /** 实施任务组（排除 Documentation Sync）的顶层任务口径 */
  impl: {
    total_tasks: number;
    unchecked_tasks: number;
    unchecked_top_ids: string[];
  };
  /** 全部批次（含 Documentation Sync）的顶层任务合计口径 */
  top: {
    total: number;
    checked: number;
    unchecked: number;
  };
  /** Documentation Sync 组 */
  doc_sync: TaskReportBatch | null;
  /** 全文档复选框口径（含子步骤 N.M.k 与 Documentation Sync） */
  checkbox: {
    total: number;
    checked: number;
    unchecked: number;
    unchecked_top: number;
    unchecked_subtasks: number;
    unchecked_items: Array<{ id: string; kind: 'task' | 'subtask'; label: string }>;
  };
  /** 所有复选框（含子步骤）均已勾选 */
  all_done: boolean;
};

/** 顶层任务行：`- [x] 1.2 标题`（编号后必须跟空白或行尾，避免吃进 N.M.k 子步骤） */
const TOP_TASK_RE = /^\s*-\s*\[([ xX])\]\s*(\d+\.\d+)(?:\s+(.*))?$/;
/** 子步骤行：`- [x] 1.2.3 标题` */
const SUBTASK_RE = /^\s*-\s*\[([ xX])\]\s*(\d+\.\d+\.\d+)(?:\s+(.*))?$/;
/** 批次组头：`## 1. xxx` */
const BATCH_HEADER_RE = /^##\s+(\d+)\.\s*(.*)$/;

/**
 * 解析 tasks.md 的批次与复选框结构（lint 与 --report 共用）。
 */
function parseStructure(lines: string[]): {
  batches: TaskReportBatch[];
  checkbox: TasksReport['checkbox'];
} {
  const headers: Array<{ num: number; title: string; lineIdx: number }> = [];
  lines.forEach((l, i) => {
    const m = BATCH_HEADER_RE.exec(l);
    if (m) headers.push({ num: Number(m[1]), title: `## ${m[1]}. ${m[2]}`.trim(), lineIdx: i });
  });

  const batches: TaskReportBatch[] = [];
  for (let i = 0; i < headers.length; i += 1) {
    const start = headers[i].lineIdx + 1;
    const end = i + 1 < headers.length ? headers[i + 1].lineIdx : lines.length;
    const body = lines.slice(start, end);
    const top_tasks: TaskReportItem[] = [];
    for (let j = 0; j < body.length; j += 1) {
      const m = TOP_TASK_RE.exec(body[j]);
      if (m) {
        top_tasks.push({
          id: m[2],
          checked: m[1].toLowerCase() === 'x',
          label: m[3].replace(/<!--.*?-->/g, '').trim(),
          line: start + j + 1,
        });
      }
    }
    batches.push({
      num: headers[i].num,
      title: headers[i].title,
      is_doc_sync: /Documentation Sync/i.test(headers[i].title),
      top_tasks,
      top_checked: top_tasks.filter((t) => t.checked).length,
      top_total: top_tasks.length,
      done: top_tasks.length > 0 && top_tasks.every((t) => t.checked),
    });
  }

  const unchecked_items: TasksReport['checkbox']['unchecked_items'] = [];
  let total = 0;
  let checked = 0;
  let uncheckedTop = 0;
  let uncheckedSubtasks = 0;
  for (const l of lines) {
    const top = TOP_TASK_RE.exec(l);
    const sub = top ? null : SUBTASK_RE.exec(l);
    const m = top ?? sub;
    if (!m) continue;
    total += 1;
    const isChecked = m[1].toLowerCase() === 'x';
    if (isChecked) {
      checked += 1;
      continue;
    }
    const kind: 'task' | 'subtask' = top ? 'task' : 'subtask';
    if (top) uncheckedTop += 1;
    else uncheckedSubtasks += 1;
    unchecked_items.push({
      id: m[2],
      kind,
      label: m[3]
        .replace(/<!--.*?-->/g, '')
        .trim()
        .slice(0, 80),
    });
  }

  return {
    batches,
    checkbox: {
      total,
      checked,
      unchecked: total - checked,
      unchecked_top: uncheckedTop,
      unchecked_subtasks: uncheckedSubtasks,
      unchecked_items,
    },
  };
}

/**
 * 查询 tasks.md 结构：批次清单、未完成顶层任务数（排除 Documentation Sync）、
 * 全量复选框状态。build 的模式推荐（Step 2）、批次派发（Step 4）与出口校验
 * （Step 6）一律消费本结果，禁止在提示词里手工数数。
 */
export async function runTasksReport(filePath: string): Promise<{
  exitCode: number;
  report?: TasksReport;
  message?: string;
}> {
  if (!filePath || !(await fileExists(filePath))) {
    return { exitCode: 1, message: `文件不存在或路径为空: ${filePath || '<empty>'}` };
  }

  const text = await readFile(filePath, 'utf-8');
  const lines = text.split(/\r?\n/);
  const { batches, checkbox } = parseStructure(lines);

  const implBatches = batches.filter((b) => !b.is_doc_sync);
  const docSync = batches.find((b) => b.is_doc_sync) ?? null;
  const uncheckedTopIds = implBatches.flatMap((b) =>
    b.top_tasks.filter((t) => !t.checked).map((t) => t.id),
  );

  const report: TasksReport = {
    file: filePath,
    batches,
    impl: {
      total_tasks: implBatches.reduce((n, b) => n + b.top_total, 0),
      unchecked_tasks: uncheckedTopIds.length,
      unchecked_top_ids: uncheckedTopIds,
    },
    top: {
      total: batches.reduce((n, b) => n + b.top_total, 0),
      checked: batches.reduce((n, b) => n + b.top_checked, 0),
      unchecked: batches.reduce((n, b) => n + (b.top_total - b.top_checked), 0),
    },
    doc_sync: docSync,
    checkbox,
    all_done: checkbox.unchecked === 0,
  };
  return { exitCode: 0, report };
}

/**
 * 检查 tasks.md。
 */
export async function runTasksLint(filePath: string): Promise<TasksLintResult> {
  if (!filePath || !(await fileExists(filePath))) {
    const msg = `文件不存在或路径为空: ${filePath || '<empty>'}`;
    return { exitCode: 1, pass: false, violations: [msg] };
  }

  const text = await readFile(filePath, 'utf-8');
  const lines = text.split(/\r?\n/);
  const violations: string[] = [];

  if (/Constitution\s*(Compliance\s*)?Audit/i.test(text)) {
    violations.push('含 Constitution Audit 任务组(应由 /polaris:coding:audit 阶段处理)');
  }

  const docSyncIdx = lines.findIndex((l) => /Documentation Sync/i.test(l));
  const checkLines = docSyncIdx >= 0 ? lines.slice(0, docSyncIdx + 1) : lines;
  if (checkLines.some((l) => /^\s*git\s+(commit|add)/.test(l))) {
    violations.push('含 git commit/add 步骤(应由 /polaris:coding:ship 阶段处理)');
  }

  if (
    /For agentic workers|REQUIRED SUB-SKILL|superpowers:executing-plans|superpowers:subagent-driven-development/i.test(
      text,
    )
  ) {
    violations.push('含 superpowers 执行入口 header(应使用 polaris-flow 标准格式)');
  }

  const totalLines = lines.length;
  let inCode = false;
  let codeLines = 0;
  for (const line of lines) {
    if (line.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) codeLines += 1;
  }
  if (totalLines > 0 && codeLines > 0) {
    const ratio = Math.floor((codeLines * 100) / totalLines);
    if (ratio > 40) {
      violations.push(`代码块占比 ${ratio}%(${totalLines}行的40%),内嵌代码过多`);
    }
  }

  if (!/Documentation Sync/i.test(text)) {
    violations.push('缺少 Documentation Sync 末位任务组');
  }

  const tddLineNums: number[] = [];
  lines.forEach((l, i) => {
    if (/<!-- TDD/.test(l)) tddLineNums.push(i);
  });
  let missing = 0;
  for (const idx of tddLineNums) {
    const slice = lines.slice(idx, idx + 31);
    const sub = slice.filter((l) => /^\s*-\s*\[[ x]\]\s*[0-9]+\.[0-9]+\.[0-9]+/.test(l)).length;
    if (sub < 3) missing += 1;
  }
  if (missing > 0) {
    violations.push(`${missing} 个 TDD 任务缺少 5 步子任务结构(N.M.1~N.M.5)`);
  }

  // 占位符扫描（tasks 模板强制规则 3：禁止 TBD/TODO/「类似 Task N」等失败标志；
  // 跳过代码围栏，命令文本里的 TODO 字样不误伤）
  const PLACEHOLDER_RE = /\bTBD\b|\bTODO\b|implement later|<placeholder>|类似 Task \d+/i;
  const placeholderHits: string[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = PLACEHOLDER_RE.exec(lines[i]);
    if (m) placeholderHits.push(`第${i + 1}行(${m[0]})`);
  }
  if (placeholderHits.length > 0) {
    violations.push(`占位符残留 ${placeholderHits.length} 处: ${placeholderHits.join('、')}`);
  }

  // TDD 标注唯一性（tasks 模板强制规则 1：每条顶层任务有且仅有一种标注；
  // Documentation Sync 组不标注，豁免。无批次结构的文档不触发）
  const TDD_ANNOTATION_RE = /<!--\s*TDD 任务\s*-->/;
  const NON_TDD_ANNOTATION_RE = /<!--\s*非 TDD 任务\s*-->/;
  let missingAnnotation = 0;
  let ambiguousAnnotation = 0;
  for (const batch of parseStructure(lines).batches) {
    if (batch.is_doc_sync) continue;
    for (const task of batch.top_tasks) {
      const raw = lines[task.line - 1] ?? '';
      const count =
        (TDD_ANNOTATION_RE.test(raw) ? 1 : 0) + (NON_TDD_ANNOTATION_RE.test(raw) ? 1 : 0);
      if (count === 0) missingAnnotation += 1;
      else if (count > 1) ambiguousAnnotation += 1;
    }
  }
  if (missingAnnotation > 0) {
    violations.push(`${missingAnnotation} 个顶层任务缺少 TDD/非 TDD 标注`);
  }
  if (ambiguousAnnotation > 0) {
    violations.push(`${ambiguousAnnotation} 个顶层任务的 TDD 标注不唯一（TDD/非 TDD 只能二选一）`);
  }

  // 批次（## N. 任务组）结构校验：无数字编号组头的文档跳过（兼容旧格式/非模板文档）
  const batchHeaders: Array<{ num: number; lineIdx: number }> = [];
  lines.forEach((l, i) => {
    const matched = /^##\s+(\d+)\./.exec(l);
    if (matched) batchHeaders.push({ num: Number(matched[1]), lineIdx: i });
  });
  if (batchHeaders.length > 0) {
    batchHeaders.forEach((b, idx) => {
      if (b.num !== idx + 1) {
        violations.push(`批次编号不连续: ## ${b.num}. 应为 ## ${idx + 1}.`);
      }
    });
    for (let i = 0; i < batchHeaders.length; i += 1) {
      const start = batchHeaders[i].lineIdx + 1;
      const end = i + 1 < batchHeaders.length ? batchHeaders[i + 1].lineIdx : lines.length;
      const topTasks = lines
        .slice(start, end)
        .filter((l) => /^\s*-\s*\[[ x]\]\s*\d+\.\d+\s/.test(l)).length;
      if (topTasks > 8) {
        violations.push(`批次 ## ${batchHeaders[i].num}. 顶层任务 ${topTasks} 个，超过单批上限 8`);
      }
    }
  }

  if (violations.length === 0) {
    return { exitCode: 0, pass: true, violations: [] };
  }
  return { exitCode: 1, pass: false, violations };
}
