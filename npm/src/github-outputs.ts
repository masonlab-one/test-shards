import { randomUUID } from 'node:crypto';
import { formatSeconds } from './format-seconds.js';
import type { Runner } from './runner.js';
import { runnerArgs } from './runner-args.js';
import type { ShardPlan } from './shard-plan.js';
import { shellLine } from './shell-line.js';

/**
 * Lines for `$GITHUB_OUTPUT`: `args` (the runner arguments as one shell line), `files` (this shard's files, one per
 * line), `count` (their number), `seconds` (their expected total) and `catch-all` (`true` on the last shard).
 */
export function githubOutputs(plan: ShardPlan, shard: number, runner: Runner): string {
  const files = plan.filesOn(shard).map((file) => file.path);
  const delimiter = `test-shards-${randomUUID()}`;
  return [
    `args=${shellLine(runnerArgs(plan, shard, runner))}`,
    `files<<${delimiter}`,
    ...files,
    delimiter,
    `count=${String(files.length)}`,
    `seconds=${formatSeconds(plan.secondsOn(shard))}`,
    `catch-all=${String(plan.isCatchAll(shard))}`,
    '',
  ].join('\n');
}
