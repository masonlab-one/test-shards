import { describe, expect, it } from 'vitest';
import { planShards } from '../src/plan-shards.js';
import { TestShardsError } from '../src/test-shards-error.js';
import { Timings } from '../src/timings.js';

const shardsOf = (plan: ReturnType<typeof planShards>): string[][] =>
  Array.from({ length: plan.total }, (_, index) => plan.filesOn(index + 1).map((file) => file.path));

describe('planShards', () => {
  it('places the slowest file first, each on the least loaded shard', () => {
    const timings = new Timings({ 'a.test.ts': 10, 'b.test.ts': 7, 'c.test.ts': 6, 'd.test.ts': 4, 'e.test.ts': 3 });
    const plan = planShards(['e.test.ts', 'd.test.ts', 'c.test.ts', 'b.test.ts', 'a.test.ts'], { total: 2, timings });

    expect(plan.files.map((file) => `${String(file.shard)} ${file.path}`)).toEqual([
      '1 a.test.ts',
      '2 b.test.ts',
      '2 c.test.ts',
      '1 d.test.ts',
      '2 e.test.ts',
    ]);
    expect([plan.secondsOn(1), plan.secondsOn(2)]).toEqual([14, 16]);
  });

  it('breaks ties by path and by the lowest shard, whatever the input order', () => {
    const files = ['c.test.ts', 'a.test.ts', 'b.test.ts', 'd.test.ts'];
    const one = planShards(files, { total: 3 });
    const other = planShards([...files].reverse(), { total: 3 });

    expect(shardsOf(one)).toEqual([['a.test.ts', 'd.test.ts'], ['b.test.ts'], ['c.test.ts']]);
    expect(shardsOf(other)).toEqual(shardsOf(one));
  });

  it('estimates files without timings at the median of the timed ones', () => {
    const timings = new Timings({ 'a.test.ts': 1, 'b.test.ts': 2, 'c.test.ts': 30 });
    const plan = planShards(['a.test.ts', 'b.test.ts', 'c.test.ts', 'new.test.ts'], { total: 2, timings });

    expect(plan.files.find((file) => file.path === 'new.test.ts')).toEqual({
      path: 'new.test.ts',
      shard: 2,
      seconds: 2,
      measured: false,
    });
  });

  it('estimates one second per file without any timings, or the given estimate', () => {
    expect(planShards(['a.test.ts'], { total: 1 }).secondsOn(1)).toBe(1);
    expect(planShards(['a.test.ts', 'b.test.ts'], { total: 1, secondsPerFile: 2.5 }).secondsOn(1)).toBe(5);
  });

  it('ignores timings of files that are not in the list', () => {
    const timings = new Timings({ 'gone.test.ts': 100, 'a.test.ts': 4 });
    const plan = planShards(['a.test.ts', 'b.test.ts'], { total: 2, timings });

    expect(plan.secondsOn(1) + plan.secondsOn(2)).toBe(8);
  });

  it('keeps a file on the shard of every file whose path contains it, ignoring case', () => {
    const timings = new Timings({ 'a.test.ts': 5, 'ba.test.ts': 5, 'sub/A.test.ts': 5, 'z.test.ts': 5 });
    const plan = planShards(['a.test.ts', 'ba.test.ts', 'sub/A.test.ts', 'z.test.ts'], { total: 4, timings });

    expect(shardsOf(plan)).toEqual([['a.test.ts', 'ba.test.ts', 'sub/A.test.ts'], ['z.test.ts'], [], []]);
  });

  it('normalises paths and counts duplicates once', () => {
    const plan = planShards(['./src\\a.test.ts', 'src/a.test.ts'], { total: 1 });

    expect(plan.files.map((file) => file.path)).toEqual(['src/a.test.ts']);
  });

  it('leaves extra shards empty and makes the last one the catch-all', () => {
    const plan = planShards(['a.test.ts'], { total: 3 });

    expect(shardsOf(plan)).toEqual([['a.test.ts'], [], []]);
    expect([1, 2, 3].map((shard) => plan.isCatchAll(shard))).toEqual([false, false, true]);
    expect(plan.filesNotOn(3).map((file) => file.path)).toEqual(['a.test.ts']);
  });

  it.each([0, 1001, 1.5, Number.NaN])('rejects %s shards', (total) => {
    expect(() => planShards(['a.test.ts'], { total })).toThrow(TestShardsError);
  });

  it('rejects a negative estimate', () => {
    expect(() => planShards(['a.test.ts'], { total: 1, secondsPerFile: -1 })).toThrow(
      'The seconds per file must be a number, zero or more, not -1.',
    );
  });

  it('balances a large suite within the slowest file of the ideal', () => {
    const seconds = Object.fromEntries(
      Array.from({ length: 200 }, (_, index) => [`t${String(index)}.test.ts`, ((index * 37) % 50) + 1]),
    );
    const plan = planShards(Object.keys(seconds), { total: 8, timings: new Timings(seconds) });
    const loads = Array.from({ length: 8 }, (_, index) => plan.secondsOn(index + 1));

    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(50);
    expect(plan.files).toHaveLength(200);
  });
});
