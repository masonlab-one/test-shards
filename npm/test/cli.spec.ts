import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/run-cli.js';

const reports = fileURLToPath(new URL('fixtures/runner-reports/', import.meta.url));

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'cli-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

function run(cwd: string, ...args: string[]): { code: number; stdout: string; stderr: string } {
  let stdout = '';
  let stderr = '';
  const code = runCli(args, {
    cwd,
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
  });
  return { code, stdout, stderr };
}

const shop = {
  'src/cart.test.ts': '',
  'src/search.test.ts': '',
  'src/money/rounding.test.ts': '',
  'src/new feature.test.ts': '',
  'ci/timings.json': '{ "src/cart.test.ts": 51.4, "src/search.test.ts": 41.3, "src/money/rounding.test.ts": 0.25 }',
};

describe('test-shards plan', () => {
  it('prints the Vitest arguments of a shard', () => {
    const cwd = project(shop);

    expect(
      run(cwd, 'plan', '--shard', '1', '--total', '3', '--timings', 'ci/timings.json', '--seconds-per-file', '1'),
    ).toEqual({
      code: 0,
      stdout: 'src/cart.test.ts\n',
      stderr: '',
    });
    expect(run(cwd, 'plan', '-i', '3', '-n', '3', '-t', 'ci/timings.json', '--seconds-per-file', '1').stdout).toBe(
      "--exclude '**/src/cart.test.ts*' --exclude '**/src/search.test.ts*'\n",
    );
  });

  it('prints the whole plan as a list', () => {
    const cwd = project(shop);

    expect(
      run(cwd, 'plan', '-i', '1', '-n', '3', '-t', 'ci/timings.json', '--seconds-per-file', '1', '-f', 'list').stdout,
    ).toBe(
      [
        '1 51.4 src/cart.test.ts',
        '2 41.3 src/search.test.ts',
        '3 1.0* src/new feature.test.ts',
        '3 0.25 src/money/rounding.test.ts',
        '# shard 1: 51.4 s, 1 file',
        '# shard 2: 41.3 s, 1 file',
        '# shard 3: 1.25 s, 2 files (catch-all)',
        '# * = no timing; estimated',
        '',
      ].join('\n'),
    );
  });

  it('prints a shard as JSON, and its files one per line', () => {
    const cwd = project(shop);
    const json = JSON.parse(
      run(
        cwd,
        'plan',
        '-i',
        '3',
        '-n',
        '3',
        '-t',
        'ci/timings.json',
        '--seconds-per-file',
        '1',
        '-f',
        'json',
        '-r',
        'jest',
      ).stdout,
    ) as unknown;

    expect(json).toEqual({
      shard: 3,
      total: 3,
      runner: 'jest',
      catchAll: true,
      seconds: 1.25,
      args: ['^(?!.*(?:^|/)(?:src/cart\\.test\\.ts|src/search\\.test\\.ts)$)'],
      files: [
        { path: 'src/money/rounding.test.ts', seconds: 0.25, measured: true },
        { path: 'src/new feature.test.ts', seconds: 1, measured: false },
      ],
      excluded: ['src/cart.test.ts', 'src/search.test.ts'],
    });
    expect(
      run(cwd, 'plan', '-i', '3', '-n', '3', '-t', 'ci/timings.json', '--seconds-per-file', '1', '-f', 'files').stdout,
    ).toBe('src/money/rounding.test.ts\nsrc/new feature.test.ts\n');
  });

  it('takes patterns, a folder, ignores and a file list', () => {
    const cwd = project({
      ...shop,
      'e2e/a.spec.ts': '',
      'e2e/b.spec.ts': '',
      'e2e/skip/c.spec.ts': '',
      'list.txt': '# files\nx.test.ts\n\ny.test.ts\n',
    });

    expect(
      run(cwd, 'plan', '-i', '1', '-n', '1', '-f', 'files', '-r', 'playwright', '-d', 'e2e', '--ignore', 'skip/**')
        .stdout,
    ).toBe('e2e/a.spec.ts\ne2e/b.spec.ts\n');
    expect(run(cwd, 'plan', '-i', '1', '-n', '1', '-f', 'files', 'src/money/**/*.ts').stdout).toBe(
      'src/money/rounding.test.ts\n',
    );
    expect(run(cwd, 'plan', '-i', '1', '-n', '1', '-f', 'files', '--files-from', 'list.txt').stdout).toBe(
      'x.test.ts\ny.test.ts\n',
    );
  });

  it('appends GitHub Actions outputs', () => {
    const cwd = project(shop);
    writeFileSync(join(cwd, 'out.txt'), 'earlier=1\n');

    run(
      cwd,
      'plan',
      '-i',
      '3',
      '-n',
      '3',
      '-t',
      'ci/timings.json',
      '--seconds-per-file',
      '1',
      '--github-output',
      'out.txt',
    );
    const lines = readFileSync(join(cwd, 'out.txt'), 'utf8').split('\n');
    const delimiter = lines[2]?.slice('files<<'.length) ?? '';

    expect(lines).toEqual([
      'earlier=1',
      "args=--exclude '**/src/cart.test.ts*' --exclude '**/src/search.test.ts*'",
      `files<<${delimiter}`,
      'src/money/rounding.test.ts',
      'src/new feature.test.ts',
      delimiter,
      'count=2',
      'seconds=1.25',
      'catch-all=true',
      '',
    ]);
    expect(delimiter).toMatch(/^test-shards-[0-9a-f-]{36}$/);
  });

  it.each([
    [['plan', '-n', '2'], 2, 'test-shards: --shard is required.'],
    [['plan', '-i', '3', '-n', '2'], 2, "test-shards: --shard must be a whole number from 1 to 2, not '3'."],
    [['plan', '-i', '1', '-n', '0'], 2, "test-shards: --total must be a whole number from 1 to 1000, not '0'."],
    [
      ['plan', '-i', '1', '-n', '2', '-r', 'mocha'],
      2,
      "test-shards: --runner must be one of vitest, jest, playwright, angular, not 'mocha'.",
    ],
    [
      ['plan', '-i', '1', '-n', '2', '--seconds-per-file', 'x'],
      2,
      "test-shards: --seconds-per-file must be a number, zero or more, not 'x'.",
    ],
    [['plan', '-i', '1', '-n', '2', '--nope'], 2, "test-shards: Unknown option '--nope'"],
    [['plan', '-i', '1', '-n', '2', '-t', 'missing.json'], 1, "test-shards: Timings file '"],
    [['plan', '-i', '1', '-n', '2', 'nothing/**'], 1, 'test-shards: No test file matches nothing/**.'],
    [['frobnicate'], 2, "test-shards: Unknown command 'frobnicate'."],
    [['learn'], 2, 'test-shards: At least one report is required.'],
    [['learn', 'missing.xml'], 1, "test-shards: Report '"],
    [['learn', 'none/*.xml'], 1, "test-shards: No report matches 'none/*.xml'."],
  ])('%j exits %i with %s', (args, code, message) => {
    const result = run(project(shop), ...args);

    expect(result.code).toBe(code);
    expect(result.stderr.startsWith(message)).toBe(true);
    expect(result.stdout).toBe('');
  });

  it('shows help and the version', () => {
    expect(run(tmpdir(), '--help').stdout).toContain('Usage: test-shards <command> [options]');
    expect(run(tmpdir()).code).toBe(2);
    expect(run(tmpdir(), '--version').stdout).toBe('0.1.0\n');
  });
});

describe('test-shards learn', () => {
  it('writes JSON timings, merged with the previous ones', () => {
    const cwd = project({
      'reports/shard-1.xml': '<testsuite name="src/a.test.ts" time="2"><testcase name="x" time="2"/></testsuite>',
      'reports/shard-2.xml': '<testsuite name="src/b.test.ts" time="1"><testcase name="y" time="1"/></testsuite>',
      'timings.json': '{ "src/b.test.ts": 9, "src/gone.test.ts": 4 }',
    });

    const result = run(cwd, 'learn', 'reports/*.xml', '--previous', 'timings.json', '-o', 'timings.json');

    expect(result).toEqual({
      code: 0,
      stdout: '',
      stderr: 'test-shards: 2 files from 2 reports; 3 files in timings.json.\n',
    });
    expect(readFileSync(join(cwd, 'timings.json'), 'utf8')).toBe(
      '{\n  "src/gone.test.ts": 4,\n  "src/a.test.ts": 2,\n  "src/b.test.ts": 1\n}\n',
    );
  });

  it('creates the output folder when it is missing', () => {
    const cwd = project({ 'r.xml': '<testsuite name="src/a.test.ts" time="2"><testcase time="2"/></testsuite>' });

    expect(run(cwd, 'learn', 'r.xml', '-o', 'ci/timings/test-timings.json').code).toBe(0);
    expect(readFileSync(join(cwd, 'ci/timings/test-timings.json'), 'utf8')).toBe('{\n  "src/a.test.ts": 2\n}\n');
  });

  it('prints text timings, and starts fresh when the previous file is missing', () => {
    const cwd = project({ 'r.xml': '<testsuite name="src/a.test.ts" time="2.5"/>' });
    writeFileSync(join(cwd, 'r.xml'), '<testsuite name="src/a.test.ts" time="2.5"><testcase time="1"/></testsuite>');

    expect(run(cwd, 'learn', 'r.xml', '-p', 'none.json', '-f', 'text').stdout).toBe('2.5 src/a.test.ts\n');
  });

  it('learns from every runner report at once', () => {
    const result = run(reports, 'learn', 'jest.xml', 'playwright.json', 'vitest.json', '--root', '/work/shop');

    expect(Object.keys(JSON.parse(result.stdout) as object)).toHaveLength(39);
  });
});
