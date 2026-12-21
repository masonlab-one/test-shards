import type { Timings } from './timings.js';

/**
 * Which shard {@link playwrightShard} selects. `shard` and `total` may be given as strings, straight from environment
 * variables; when either is missing or `total` is 1, every test runs.
 *
 * @public
 */
export interface PlaywrightShardOptions {
  /** This shard, from 1 to `total`, for example `process.env.SHARD`. */
  readonly shard?: number | string | undefined;
  /** The number of shards, for example `process.env.SHARDS`. */
  readonly total?: number | string | undefined;
  /** The config's `testDir`, relative to `cwd`. Defaults to `cwd`. */
  readonly testDir?: string | undefined;
  /** Test file globs relative to `testDir`. Default: Playwright's default test file pattern. */
  readonly patterns?: readonly string[] | undefined;
  /** Globs relative to `testDir` to leave out, besides `node_modules` and `.git`. */
  readonly ignore?: readonly string[] | undefined;
  /** The folder the config and the timings' paths are relative to. Defaults to the process's working folder. */
  readonly cwd?: string | undefined;
  /** A timings file path, read if it exists, or loaded {@link Timings}. */
  readonly timings?: string | Timings | undefined;
  /** The estimate for a file with no timing. */
  readonly secondsPerFile?: number | undefined;
}
