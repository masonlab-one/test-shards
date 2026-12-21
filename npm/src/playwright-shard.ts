import { resolve } from 'node:path';
import type { PlaywrightShardConfig } from './playwright-shard-config.js';
import type { PlaywrightShardOptions } from './playwright-shard-options.js';
import { shardFiles } from './shard-files.js';
import { TestShardsError } from './test-shards-error.js';

/**
 * Selects one shard's test files in a Playwright config, balanced by timings:
 *
 * ```ts
 * export default defineConfig({
 *   testDir: 'e2e',
 *   ...playwrightShard({ testDir: 'e2e', shard: process.env.SHARD, total: process.env.SHARDS, timings: 'e2e/timings.json' }),
 * });
 * ```
 *
 * Shards 1 to N-1 get a `testMatch` naming their files; the last shard gets a `testIgnore` naming the others' files,
 * so it also runs files the plan did not see. Without a shard and a total (a local run) it returns `{}`.
 *
 * @throws {@link TestShardsError} when the shard or total is not a whole number in range.
 * @public
 */
export function playwrightShard(options: PlaywrightShardOptions = {}): PlaywrightShardConfig {
  const total = whole(options.total, 'total');
  const shard = whole(options.shard, 'shard');
  if (total === undefined || shard === undefined || total === 1) {
    return {};
  }
  const cwd = resolve(options.cwd ?? process.cwd());
  const selection = shardFiles({
    shard,
    total,
    runner: 'playwright',
    patterns: options.patterns,
    ignore: options.ignore,
    dir: options.testDir,
    cwd,
    timings: options.timings,
    secondsPerFile: options.secondsPerFile,
  });
  const exact = (path: string): RegExp => new RegExp(`^${absolutePattern(resolve(cwd, path))}$`, flags());
  return selection.catchAll
    ? { testIgnore: selection.excluded.map(exact) }
    : { testMatch: selection.files.length === 0 ? [/(?!)/] : selection.files.map(exact) };
}

function whole(value: number | string | undefined, name: string): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new TestShardsError(`The ${name} must be a whole number, 1 or more, not '${String(value)}'.`);
  }
  return number;
}

/** An absolute path as a regular expression that accepts either separator, as Playwright tests native paths. */
function absolutePattern(path: string): string {
  return path
    .split(/[\\/]/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[\\\\/]');
}

/** Windows paths may differ in case (the drive letter above all); elsewhere case matters. */
function flags(): string {
  return process.platform === 'win32' ? 'i' : '';
}
