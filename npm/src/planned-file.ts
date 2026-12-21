/**
 * A test file as placed by the planner.
 *
 * @public
 */
export interface PlannedFile {
  /** The path, relative to the working folder, with forward slashes. */
  readonly path: string;
  /** The shard it runs on, from 1. */
  readonly shard: number;
  /** Its seconds from the timings, or the estimate for a file the timings don't name. */
  readonly seconds: number;
  /** `true` when the seconds come from the timings, `false` when they are the estimate. */
  readonly measured: boolean;
}
