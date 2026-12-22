/**
 * feature-branch-check.mjs — ship Step 3「代码已在功能分支上」只读核对的薄包装。
 *
 * 转发 `polaris-flow feature-branch-check <repo_root> --task-id <id> [--worktree-path <path>]`。
 * 输出 JSON：{ check_dir, expected_branch, actual_branch, detached, matched, branch_mode }。
 * exit 0 = 当前分支 = worktree.branch；1 = 不匹配（含 detached HEAD）；2 = 参数 / state 异常。
 * 只读：不切分支、不写 state。判定规则的唯一出处 = polaris-flow 内核
 * （src/core/hooks/feature-branch-check.ts），本包装只做定位与转发。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("feature-branch-check", process.argv.slice(2));
