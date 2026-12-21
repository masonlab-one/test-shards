/**
 * The part of a Playwright config that selects one shard's test files: spread it into `defineConfig` or a project.
 *
 * @public
 */
export interface PlaywrightShardConfig {
  /** On shards 1 to N-1: exactly the files of this shard. */
  readonly testMatch?: RegExp[];
  /** On the last shard: the files the other shards run, so every other test file runs here. */
  readonly testIgnore?: RegExp[];
}
