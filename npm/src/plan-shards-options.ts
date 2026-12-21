import type { Timings } from './timings.js';

/**
 * How {@link planShards} weighs and splits the files.
 *
 * @public
 */
export interface PlanShardsOptions {
  /** The number of shards, 1 to 1000. */
  readonly total: number;
  /** Seconds per file from earlier runs. Without them every file gets the estimate. */
  readonly timings?: Timings | undefined;
  /**
   * The estimate for a file the timings don't name. Defaults to the median of the files the timings do name, or 1
   * second when they name none.
   */
  readonly secondsPerFile?: number | undefined;
}
