/**
 * phase-entry-check.mjs — 执行层技能 Step 1 入口校验的薄包装。
 *
 * 转发 `polaris-flow phase-entry-check <repo_root> --task-id <id> --phase <phase> [--worktree-path <path>]`。
 * 输出 JSON：{ repo_root, state_path, task_id, mode, phase, prev_phase, checks[], needs_review[] }。
 * exit 0 = 全部通过；1 = 有检查未通过；2 = 参数 / state / mode 异常。
 * 判定规则的唯一出处 = polaris-flow 内核（src/core/hooks/phase-entry-check.ts），本包装只做定位与转发。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("phase-entry-check", process.argv.slice(2));
