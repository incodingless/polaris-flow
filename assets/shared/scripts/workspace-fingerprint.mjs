/**
 * workspace-fingerprint.mjs — verify Step 2 工作区状态登记的薄包装。
 *
 * 转发 `polaris-flow workspace-fingerprint <repo_root>`，输出 JSON：
 *   { repo_root, head_sha, dirty_count, worktree_fingerprint, evidence_sha }
 * evidence_sha = 干净 `<HEAD>` | 脏 `<HEAD>+dirty:<12位指纹>` | 无提交 `no-commit`。
 * 算法唯一出处 = polaris-flow 内核（src/core/hooks/workspace-fingerprint.ts），
 * 本包装只做定位与转发，不含算法。
 */
import { execPolaris } from "./_polaris-cli.mjs";

execPolaris("workspace-fingerprint", process.argv.slice(2));
