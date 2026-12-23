import type { PlanShardsOptions } from './plan-shards-options.js';
import { planUnits } from './plan-units.js';
import type { ShardPlan } from './shard-plan.js';

/**
 * Splits test files over `total` shards, longest-processing-time first: files are taken slowest first, then by path,
 * and each goes to the shard with the least load so far, then the lowest number. The plan depends only on the inputs
 * (never on file system order, locale or clock), so every CI job computes the same plan on its own.
 *
 * Runner file filters match by substring or path suffix, so a file whose path (ignoring case) is contained in another
 * file's path is kept on the same shard as that file; otherwise the shorter one's filter would run both files.
 *
 * @param files - Test file paths, relative to the working folder. Duplicates count once.
 * @throws {@link TestShardsError} when `total` or `secondsPerFile` is out of range.
 * @public
 */
export function planShards(files: Iterable<string>, options: PlanShardsOptions): ShardPlan {
  return planUnits(files, options);
}
