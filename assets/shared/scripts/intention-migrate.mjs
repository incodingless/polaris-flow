/**
 * intention-migrate.mjs — intention.md 迁入 openspec 的薄包装。
 *
 * 转发 `polaris-flow intention-migrate <repo_root> --task-id <id>`。
 * 输出 JSON：{ action: moved|already_migrated|skipped_no_source,
 *              source_path, intention_path, state_set }。
 * mv 与 state 写入原子完成的唯一出处 = polaris-flow 内核
 * （src/core/hooks/intention-migrate.ts），本包装只做定位与转发。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("intention-migrate", process.argv.slice(2));
