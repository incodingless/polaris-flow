/**
 * metrics-aggregate.mjs — verify Step 8 scorer 聚合的薄包装。
 *
 * 转发 `polaris-flow metrics-aggregate <repo_root> --task-id <id>
 *       --audit-violations <n> --audit-total <n> [--allow-missing]`。
 * 输出 JSON：{ metrics_path, timestamp, task_id, mode, overall_score,
 *              score_level, blocked, scorers[], missing_scorers, warnings, audit }。
 * 加权聚合与 metrics 落盘的唯一出处 = polaris-flow 内核
 * （src/core/hooks/metrics-aggregate.ts），本包装只做定位与转发。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("metrics-aggregate", process.argv.slice(2));
