import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { playwrightShard } from '../src/playwright-shard.js';
import { shardFiles } from '../src/shard-files.js';
import { TestShardsError } from '../src/test-shards-error.js';
import { Timings } from '../src/timings.js';

function project(paths: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'pw-'));
  for (const path of paths) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), '');
  }
  return dir;
}

const files = ['e2e/cart.spec.ts', 'e2e/login.spec.ts', 'e2e/search.spec.ts', 'src/unit.test.ts'];
const timings = new Timings({ 'cart.spec.ts': 30, 'login.spec.ts': 20, 'search.spec.ts': 10 });

describe('playwrightShard', () => {
  it('returns nothing to change without a shard and a total, or with one shard', () => {
    expect(playwrightShard()).toEqual({});
    expect(playwrightShard({ shard: '', total: '' })).toEqual({});
    expect(playwrightShard({ shard: 1, total: 1 })).toEqual({});
  });

  it('matches exactly the files of shards 1 to N-1, by absolute path', () => {
    const cwd = project(files);
    const config = playwrightShard({ shard: '1', total: '2', testDir: 'e2e', cwd, timings });

    expect(config.testIgnore).toBeUndefined();
    expect(config.testMatch).toHaveLength(1);
    const [match] = config.testMatch ?? [];
    expect(match?.test(join(cwd, 'e2e/cart.spec.ts'))).toBe(true);
    expect(match?.test(join(cwd, 'e2e/cart.spec.ts.bak'))).toBe(false);
    expect(match?.test(join(cwd, 'other/e2e/cart.spec.ts'))).toBe(false);
  });

  it('ignores the other shards’ files on the last shard', () => {
    const cwd = project(files);
    const config = playwrightShard({ shard: 2, total: 2, testDir: 'e2e', cwd, timings });

    expect(config.testMatch).toBeUndefined();
    expect((config.testIgnore ?? []).map((pattern) => pattern.test(join(cwd, 'e2e/cart.spec.ts')))).toEqual([true]);
  });

  it('matches nothing on an empty shard', () => {
    const cwd = project(['e2e/only.spec.ts']);
    const config = playwrightShard({ shard: 2, total: 3, testDir: 'e2e', cwd });

    expect(config.testMatch?.some((pattern) => pattern.test(join(cwd, 'e2e/only.spec.ts')))).toBe(false);
  });

  it.each([
    [{ shard: 'x', total: 2 }, "The shard must be a whole number, 1 or more, not 'x'."],
    [{ shard: 1, total: 0 }, "The total must be a whole number, 1 or more, not '0'."],
    [{ shard: 3, total: 2 }, 'The shard must be a whole number from 1 to 2, not 3.'],
  ])('rejects %j', (options, message) => {
    expect(() => playwrightShard({ ...options, cwd: project(files) })).toThrow(message);
  });
});

describe('shardFiles', () => {
  it('selects a shard from a timings file, and counts a missing file as no timings', () => {
    const cwd = project([...files, 'timings.json']);
    writeFileSync(join(cwd, 'timings.json'), timings.toJson());

    const last = shardFiles({ shard: 2, total: 2, runner: 'playwright', dir: 'e2e', cwd, timings: 'timings.json' });
    expect(last).toMatchObject({
      shard: 2,
      total: 2,
      catchAll: true,
      files: ['e2e/login.spec.ts', 'e2e/search.spec.ts'],
      excluded: ['e2e/cart.spec.ts'],
      seconds: 30,
    });
    expect(shardFiles({ shard: 2, total: 2, cwd, timings: 'missing.json' }).files).toEqual([
      'e2e/login.spec.ts',
      'src/unit.test.ts',
    ]);
  });

  it('splits a given file list without searching', () => {
    expect(shardFiles({ shard: 1, total: 1, files: ['b.test.ts', 'a.test.ts'] }).files).toEqual([
      'a.test.ts',
      'b.test.ts',
    ]);
  });

  it('refuses the nx runner, whose projects only the command line splits', () => {
    expect(() => shardFiles({ shard: 1, total: 2, runner: 'nx', files: ['a.test.ts'] })).toThrow(
      new TestShardsError("shardFiles splits test files; split Nx projects with 'test-shards plan --runner nx'."),
    );
  });
});
