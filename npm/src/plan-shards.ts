import { compareOrdinal } from './compare-ordinal.js';
import { normalisePath } from './normalise-path.js';
import type { PlanShardsOptions } from './plan-shards-options.js';
import type { PlannedFile } from './planned-file.js';
import { ShardPlan } from './shard-plan.js';
import { TestShardsError } from './test-shards-error.js';
import { Timings } from './timings.js';

interface Item {
  readonly paths: string[];
  readonly milliseconds: number;
  readonly weights: Map<string, { readonly seconds: number; readonly measured: boolean }>;
}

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
  const { total } = options;
  if (!Number.isInteger(total) || total < 1 || total > 1000) {
    throw new TestShardsError(`The number of shards must be a whole number from 1 to 1000, not ${String(total)}.`);
  }
  if (
    options.secondsPerFile !== undefined &&
    (!Number.isFinite(options.secondsPerFile) || options.secondsPerFile < 0)
  ) {
    throw new TestShardsError(
      `The seconds per file must be a number, zero or more, not ${String(options.secondsPerFile)}.`,
    );
  }
  const timings = options.timings ?? Timings.empty;
  const paths = [...new Set([...files].map(normalisePath))].sort(compareOrdinal);
  const measured = new Map<string, number>();
  for (const path of paths) {
    const seconds = timings.get(path);
    if (seconds !== undefined) {
      measured.set(path, seconds);
    }
  }
  const estimate = options.secondsPerFile ?? median([...measured.values()]) ?? 1;
  const weights = new Map(
    paths.map((path) => {
      const seconds = measured.get(path);
      return [path, seconds === undefined ? { seconds: estimate, measured: false } : { seconds, measured: true }];
    }),
  );

  const placed: PlannedFile[] = [];
  const load = new Array<number>(total + 1).fill(0);
  for (const item of items(paths, weights)) {
    let best = 1;
    for (let shard = 2; shard <= total; shard++) {
      if ((load[shard] ?? 0) < (load[best] ?? 0)) {
        best = shard;
      }
    }
    load[best] = (load[best] ?? 0) + item.milliseconds;
    for (const path of item.paths) {
      const weight = item.weights.get(path) ?? { seconds: estimate, measured: false };
      placed.push({ path, shard: best, seconds: weight.seconds, measured: weight.measured });
    }
  }
  return new ShardPlan(total, placed);
}

function median(values: number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

const toMilliseconds = (seconds: number): number => Math.round(seconds * 1000);

/** Joins files whose paths contain one another into one item, then orders the items slowest first, then by path. */
function items(
  paths: readonly string[],
  weights: ReadonlyMap<string, { readonly seconds: number; readonly measured: boolean }>,
): Item[] {
  const parent = paths.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) {
      root = parent[root] ?? root;
    }
    return root;
  };
  const lower = paths.map((path) => path.toLowerCase());
  for (let i = 0; i < lower.length; i++) {
    for (let j = 0; j < lower.length; j++) {
      const inner = lower[i] ?? '';
      const outer = lower[j] ?? '';
      if (i !== j && outer.length >= inner.length && outer.includes(inner)) {
        const [a, b] = [find(i), find(j)];
        if (a !== b) {
          parent[Math.max(a, b)] = Math.min(a, b);
        }
      }
    }
  }
  const groups = new Map<number, string[]>();
  paths.forEach((path, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), path]);
  });
  return [...groups.values()]
    .map((members) => ({
      paths: members,
      milliseconds: members.reduce((sum, path) => sum + toMilliseconds(weights.get(path)?.seconds ?? 0), 0),
      weights: new Map(members.map((path) => [path, weights.get(path) ?? { seconds: 0, measured: false }])),
    }))
    .sort((a, b) => b.milliseconds - a.milliseconds || compareOrdinal(a.paths[0] ?? '', b.paths[0] ?? ''));
}
