import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defaultPatterns } from './default-patterns.js';
import { discoverFiles } from './discover-files.js';
import { planShards } from './plan-shards.js';
import type { ShardFilesOptions } from './shard-files-options.js';
import type { ShardSelection } from './shard-selection.js';
import { TestShardsError } from './test-shards-error.js';
import { Timings } from './timings.js';

/**
 * Finds the test files, splits them by their timings and returns one shard: the programmatic form of
 * `test-shards plan`, for runner configs and scripts.
 *
 * @throws {@link TestShardsError} when `shard` or `total` is out of range, the timings file is malformed, or `runner` is
 * `nx`, whose projects only `test-shards plan --runner nx` splits.
 * @public
 */
export function shardFiles(options: ShardFilesOptions): ShardSelection {
  const { shard, total } = options;
  if (options.runner === 'nx') {
    throw new TestShardsError("shardFiles splits test files; split Nx projects with 'test-shards plan --runner nx'.");
  }
  const cwd = resolve(options.cwd ?? process.cwd());
  const files =
    options.files ??
    discoverFiles({
      patterns: options.patterns ?? defaultPatterns(options.runner ?? 'vitest'),
      ignore: options.ignore,
      dir: options.dir,
      cwd,
    });
  const plan = planShards(files, {
    total,
    timings: loadTimings(options.timings, cwd),
    secondsPerFile: options.secondsPerFile,
  });
  if (!Number.isInteger(shard) || shard < 1 || shard > total) {
    throw new TestShardsError(`The shard must be a whole number from 1 to ${String(total)}, not ${String(shard)}.`);
  }
  const catchAll = plan.isCatchAll(shard);
  return {
    shard,
    total,
    catchAll,
    files: plan.filesOn(shard).map((file) => file.path),
    excluded: catchAll ? plan.filesNotOn(shard).map((file) => file.path) : [],
    seconds: plan.secondsOn(shard),
    plan,
  };
}

function loadTimings(timings: string | Timings | undefined, cwd: string): Timings | undefined {
  if (typeof timings !== 'string') {
    return timings;
  }
  const path = resolve(cwd, timings);
  return existsSync(path) ? Timings.read(path) : undefined;
}
