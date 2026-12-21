import { compareOrdinal } from './compare-ordinal.js';
import type { PlannedFile } from './planned-file.js';

/**
 * Every file of a test suite with the shard it runs on. Shard `total` is the catch-all: its runner filter excludes
 * the other shards' files instead of naming its own, so a test file the plan never saw still runs, exactly once.
 *
 * @public
 */
export class ShardPlan {
  /** The number of shards. */
  readonly total: number;
  /** Every file with its shard, in the order they were placed: slowest first. */
  readonly files: readonly PlannedFile[];

  /**
   * @param total - The number of shards.
   * @param files - The files in the order they were placed.
   */
  constructor(total: number, files: readonly PlannedFile[]) {
    this.total = total;
    this.files = files;
  }

  /** The files placed on `shard`, by path. */
  filesOn(shard: number): PlannedFile[] {
    return this.files.filter((file) => file.shard === shard).sort((a, b) => compareOrdinal(a.path, b.path));
  }

  /** The files placed on any other shard than `shard`, by path. */
  filesNotOn(shard: number): PlannedFile[] {
    return this.files.filter((file) => file.shard !== shard).sort((a, b) => compareOrdinal(a.path, b.path));
  }

  /** The expected seconds of the files placed on `shard`. */
  secondsOn(shard: number): number {
    return this.files.filter((file) => file.shard === shard).reduce((sum, file) => sum + file.seconds, 0);
  }

  /** `true` for the last shard, which runs every file the others don't. */
  isCatchAll(shard: number): boolean {
    return shard === this.total;
  }
}
