import { matchesGlob } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planShards } from '../src/plan-shards.js';
import { runnerArgs } from '../src/runner-args.js';
import { shellLine } from '../src/shell-line.js';
import { Timings } from '../src/timings.js';

const files = ['src/[id].test.ts', 'src/a.test.ts', 'src/cart (old).test.ts', 'src/z.test.ts'];
const timings = new Timings({
  'src/[id].test.ts': 4,
  'src/a.test.ts': 3,
  'src/cart (old).test.ts': 2,
  'src/z.test.ts': 1,
});
const plan = planShards(files, { total: 3, timings });

/** How Jest and Playwright use a filter: a case-insensitive regular expression tested against the absolute path. */
const matches = (pattern: string, path: string): boolean => new RegExp(pattern, 'i').test(path);

describe('runnerArgs', () => {
  it('splits the example as expected', () => {
    expect([1, 2, 3].map((shard) => plan.filesOn(shard).map((file) => file.path))).toEqual([
      ['src/[id].test.ts'],
      ['src/a.test.ts'],
      ['src/cart (old).test.ts', 'src/z.test.ts'],
    ]);
  });

  it('gives Vitest the paths, and on the last shard --exclude globs for the others', () => {
    expect(runnerArgs(plan, 1, 'vitest')).toEqual(['src/[id].test.ts']);
    expect(runnerArgs(plan, 3, 'vitest')).toEqual([
      '--exclude',
      '**/src/\\[id\\].test.ts*',
      '--exclude',
      '**/src/a.test.ts*',
    ]);
  });

  it('gives Jest escaped paths anchored at the end, and one negative expression on the last shard', () => {
    const [first = ''] = runnerArgs(plan, 1, 'jest');
    const [last = ''] = runnerArgs(plan, 3, 'jest');

    expect(first).toBe('(?:^|/)src/\\[id\\]\\.test\\.ts$');
    expect(matches(first, '/repo/src/[id].test.ts')).toBe(true);
    expect(matches(first, '/repo/src/i.test.ts')).toBe(false);
    expect(matches(first, '/repo/xsrc/[id].test.ts')).toBe(false);
    expect(last).toBe('^(?!.*(?:^|/)(?:src/\\[id\\]\\.test\\.ts|src/a\\.test\\.ts)$)');
    expect(['/repo/src/[id].test.ts', '/repo/src/a.test.ts'].some((path) => matches(last, path))).toBe(false);
    expect(
      ['/repo/src/z.test.ts', '/repo/src/new.test.ts', '/repo/src/cart (old).test.ts'].every((path) =>
        matches(last, path),
      ),
    ).toBe(true);
  });

  it('gives Playwright expressions that match either path separator', () => {
    const [first = ''] = runnerArgs(plan, 1, 'playwright');
    const [last = ''] = runnerArgs(plan, 3, 'playwright');

    expect(matches(first, 'C:\\repo\\src\\[id].test.ts')).toBe(true);
    expect(matches(first, '/repo/src/[id].test.ts')).toBe(true);
    expect(matches(last, 'C:\\repo\\src\\a.test.ts')).toBe(false);
    expect(matches(last, 'C:\\repo\\src\\z.test.ts')).toBe(true);
  });

  it('gives Angular one --include per file, and on the last shard one --exclude per other file', () => {
    expect(runnerArgs(plan, 1, 'angular')).toEqual(['--include', 'src/[[]id[]].test.ts']);
    expect(runnerArgs(plan, 2, 'angular')).toEqual(['--include', 'src/a.test.ts']);
    expect(runnerArgs(plan, 3, 'angular')).toEqual(['--exclude', 'src/[[]id[]].test.ts', '--exclude', 'src/a.test.ts']);
  });

  it('escapes Angular globs without backslashes, so each matches its own path and no other', () => {
    const paths = [
      'src/[id]/page.spec.ts',
      'src/i/page.spec.ts',
      'src/(group)/a.spec.ts',
      'src/group/a.spec.ts',
      'src/a{b,c}.spec.ts',
      'src/ab.spec.ts',
      'src/a+(b).spec.ts',
      'src/@scope/x.spec.ts',
      'src/a!b.spec.ts',
      'src/a*b?.spec.ts',
      'src/with space/e.spec.ts',
    ];
    // One file per shard, the last shard left empty, so every path gets an --include of its own.
    const spread = planShards(paths, { total: paths.length + 1 });
    const globs = paths.flatMap((_, index) =>
      runnerArgs(spread, index + 1, 'angular').filter((arg) => arg !== '--include'),
    );

    expect(globs).toHaveLength(paths.length);
    for (const glob of globs) {
      expect(glob).not.toContain('\\');
      expect(paths.filter((path) => matchesGlob(path, glob))).toHaveLength(1);
    }
  });

  it('gives an empty shard a filter that matches nothing, with the pass-with-no-tests flag', () => {
    const sparse = planShards(['a.test.ts'], { total: 3 });

    expect(runnerArgs(sparse, 2, 'vitest')).toEqual(['--passWithNoTests', 'no-test-file-in-this-shard/']);
    expect(runnerArgs(sparse, 2, 'jest')).toEqual(['--passWithNoTests', '(?!)']);
    expect(runnerArgs(sparse, 2, 'playwright')).toEqual(['--pass-with-no-tests', '(?!)']);
    expect(runnerArgs(sparse, 2, 'angular')).toEqual(['--list-tests', '--include', 'no-test-file-in-this-shard/']);
  });

  it('lets a last shard with no planned files pass when no unplanned file turns up', () => {
    const short = planShards(['a.test.ts'], { total: 2 });

    expect(runnerArgs(short, 2, 'vitest')).toEqual(['--passWithNoTests', '--exclude', '**/a.test.ts*']);
    expect(runnerArgs(short, 2, 'jest')).toEqual(['--passWithNoTests', '^(?!.*(?:^|/)a\\.test\\.ts$)']);
    expect(runnerArgs(short, 2, 'playwright')).toEqual(['--pass-with-no-tests', '^(?!.*(?:^|[\\\\/])a\\.test\\.ts$)']);
    expect(runnerArgs(short, 2, 'angular')).toEqual(['--exclude', 'a.test.ts']);
  });

  it('gives a single shard no arguments: it runs everything', () => {
    const single = planShards(['a.test.ts'], { total: 1 });

    expect(
      ['vitest', 'jest', 'playwright', 'angular'].map((runner) => runnerArgs(single, 1, runner as 'jest')),
    ).toEqual([[], [], [], []]);
  });
});

describe('shellLine', () => {
  it('quotes only what needs quoting', () => {
    expect(shellLine(['src/a.test.ts', '--exclude', "it's here.ts", '(?!)', 'a b'])).toBe(
      "src/a.test.ts --exclude 'it'\\''s here.ts' '(?!)' 'a b'",
    );
  });

  it('gives nx run-many the projects of a shard, and on the last shard --exclude for the others', () => {
    const projects = planShards(['api', 'docs', 'web'], {
      total: 4,
      timings: new Timings({ web: 9, api: 5, docs: 1 }),
    });

    expect(runnerArgs(projects, 1, 'nx')).toEqual(['--projects=web']);
    expect(runnerArgs(projects, 2, 'nx')).toEqual(['--projects=api']);
    expect(runnerArgs(projects, 3, 'nx')).toEqual(['--projects=docs']);
    expect(runnerArgs(projects, 4, 'nx')).toEqual(['--exclude=api,docs,web']);
    expect(shellLine(runnerArgs(planShards(['api'], { total: 3 }), 2, 'nx'))).toBe("'--exclude=*'");
    expect(runnerArgs(planShards(['api', 'web'], { total: 1 }), 1, 'nx')).toEqual([]);
  });
});
