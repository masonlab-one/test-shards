import type { Runner } from './runner.js';
import type { Timings } from './timings.js';

/**
 * Which shard {@link shardFiles} selects, and how it finds and weighs the files.
 *
 * @public
 */
export interface ShardFilesOptions {
  /** This shard, from 1 to `total`. */
  readonly shard: number;
  /** The number of shards, 1 to 1000. */
  readonly total: number;
  /** Picks the default `patterns`. Defaults to `vitest`. */
  readonly runner?: Runner | undefined;
  /** Test file globs relative to `dir`. Default: the runner's own default patterns. */
  readonly patterns?: readonly string[] | undefined;
  /** Globs relative to `dir` to leave out, besides `node_modules` and `.git`. */
  readonly ignore?: readonly string[] | undefined;
  /** The folder to search, relative to `cwd` (for Playwright, its `testDir`). Defaults to `cwd`. */
  readonly dir?: string | undefined;
  /** The working folder paths are relative to. Defaults to the process's working folder. */
  readonly cwd?: string | undefined;
  /** The test files to split, instead of searching for them. Relative to `cwd`. */
  readonly files?: readonly string[] | undefined;
  /** A timings file path, read if it exists (a missing file counts as no timings), or loaded {@link Timings}. */
  readonly timings?: string | Timings | undefined;
  /** The estimate for a file with no timing. See {@link PlanShardsOptions.secondsPerFile}. */
  readonly secondsPerFile?: number | undefined;
}
