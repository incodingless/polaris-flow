/**
 * 共享叶类型层：被 core 内多个模块引用的纯类型与常量。
 * 本文件禁止 import core 其他模块（含 config/assets），否则会重新引入循环依赖。
 */

/** 安装作用域：global → 用户主目录；project → 当前项目 */
export type InstallScope = 'global' | 'project';

/** workflow.yaml 的任务类型清单（单一真相：kind 及其派生键名、根结构均由本数组驱动，新增 kind 只改这一处） */
export const WORKFLOW_TASK_KINDS = [
  'coding',
  'requirement',
  'testcase',
  'prototype',
  'debug',
] as const;

/** workflow.yaml 的任务类型（由 WORKFLOW_TASK_KINDS 派生） */
export type WorkflowTaskKind = (typeof WORKFLOW_TASK_KINDS)[number];

/** kind 对应的 workflow.yaml 顶层列表键名（统一规则 `${kind}_tasks`） */
export type WorkflowTaskListKey = `${WorkflowTaskKind}_tasks`;

/** `.polaris` 下按任务 kind 划分的一级存储段 */
export type TaskStorageSegment = 'tasks' | 'testcases';

/** 任务草稿 id 前缀（draft-create 单 draft 锁与 task-entry 草稿注册同源依赖此约定） */
export const DRAFT_PREFIX = 'draft-';
