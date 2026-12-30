/**
 * harness-sync / ship-cleanup 测试：worktree 产物合回主仓与 active entry 清理
 * （core/hooks/harness-sync.ts、core/hooks/delivery-cleanup.ts）。
 */
import { mkdir, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';

import { runHarnessSync } from '../../src/core/hooks/harness-sync.js';
import { runWorkflowEntry } from '../../src/core/hooks/workflow-entry.js';
import { runDeliveryCleanup } from '../../src/core/runtime/tasks/ship-cleanup.js';

async function tmpDir(prefix: string): Promise<string> {
  return import('fs/promises').then((fs) => fs.mkdtemp(path.join(os.tmpdir(), prefix)));
}

describe('harness-sync / ship-cleanup', () => {
  it('无 .polaris → exit 3；有 metrics 则合回', async () => {
    const origin = await tmpDir('polaris-hs-o-');
    const wt = await tmpDir('polaris-hs-w-');
    const miss = await runHarnessSync(wt, origin, 'feat-abc123');
    expect(miss.exitCode).toBe(3);

    await mkdir(path.join(wt, '.polaris', 'metrics'), { recursive: true });
    await writeFile(path.join(wt, '.polaris', 'metrics', 'x-metrics.json'), '{}', 'utf-8');
    const ok = await runHarnessSync(wt, origin, 'feat-abc123');
    expect(ok.exitCode).toBe(0);
    expect(ok.metrics_files).toBe(1);
  });

  it('ship-cleanup 删除 active entry', async () => {
    const root = await tmpDir('polaris-ship-');
    await mkdir(path.join(root, '.polaris'), { recursive: true });
    await runWorkflowEntry({
      op: 'append-active',
      skill: 't',
      kind: 'coding',
      repoRoot: root,
      taskId: 'feat-abc123',
      phase: 'delivery',
      worktreePath: '',
      startedAt: '2026-07-21T00:00:00Z',
    });
    const r = await runDeliveryCleanup('feat-abc123', root);
    expect(r.exitCode).toBe(0);
  });
});
