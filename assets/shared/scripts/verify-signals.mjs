/**
 * verify-signals.mjs — verify Step 9 规模启发式三项计数的薄包装。
 *
 * 转发 `polaris-flow verify-signals <repo_root> --tasks <path> [--specs-dir <path>] [--base <ref>]`。
 * 输出 JSON：{ repo_root, tasks_count, tasks_unchecked, spec_capabilities,
 *              changed_files, changed_files_source, base_ref }。
 * 计数口径的唯一出处 = polaris-flow 内核（src/core/hooks/verify-signals.ts），
 * 本包装只做定位与转发。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("verify-signals", process.argv.slice(2));
