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
      "test-shards: --runner must be one of vitest, jest, playwright, angular, nx, not 'mocha'.",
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
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(run(tmpdir(), '--version').stdout).toBe(`${version}\n`);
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

/** An Nx workspace whose `nx` package only answers `nx graph --file=stdout`, with a notice before the graph. */
function nxWorkspace(extra: Record<string, string> = {}): string {
  const nodes = {
    shop: { name: 'shop', data: { root: 'apps/shop', targets: { test: {}, build: {} } } },
    'shop-e2e': { name: 'shop-e2e', data: { root: 'apps/shop-e2e', targets: { e2e: {} } } },
    ui: { name: 'ui', data: { root: 'libs/ui/', targets: { test: {}, lint: {} } } },
    tools: { name: 'tools', data: { root: 'tools', targets: { lint: {} } } },
  };
  return project({
    'package.json': '{ "name": "workspace", "private": true }',
    'node_modules/nx/package.json': '{ "name": "nx", "bin": { "nx": "./bin/nx.js" } }',
    'node_modules/nx/bin/nx.js': `if (process.argv.slice(2).join(' ') !== 'graph --file=stdout') { process.exit(3); }
console.log('NX   A notice before the graph');
console.log(${JSON.stringify(JSON.stringify({ graph: { nodes, dependencies: {} } }))});`,
    ...extra,
  });
}

describe('test-shards plan --runner nx', () => {
  it('splits the Nx projects that have the target', () => {
    const cwd = nxWorkspace({ 't.json': '{ "shop": 50, "ui": 20 }' });

    expect(run(cwd, 'plan', '-r', 'nx', '-i', '1', '-n', '2', '-t', 't.json').stdout).toBe('--projects=shop\n');
    expect(run(cwd, 'plan', '-r', 'nx', '-i', '2', '-n', '2', '-t', 't.json').stdout).toBe('--exclude=shop\n');
    expect(run(cwd, 'plan', '-r', 'nx', '-i', '1', '-n', '2', '-t', 't.json', '-f', 'list').stdout).toBe(
      ['1 50.0 shop', '2 20.0 ui', '# shard 1: 50.0 s, 1 project', '# shard 2: 20.0 s, 1 project (catch-all)', ''].join(
        '\n',
      ),
    );
    expect(run(cwd, 'plan', '-r', 'nx', '--target', 'lint', '-i', '1', '-n', '3').stdout).toBe('--projects=tools\n');
  });

  it('puts --first projects on shard 1, and an empty shard runs no project', () => {
    const cwd = nxWorkspace({ 't.json': '{ "shop": 50, "ui": 20 }' });

    expect(run(cwd, 'plan', '-r', 'nx', '-i', '1', '-n', '2', '-t', 't.json', '--first', 'ui').stdout).toBe(
      '--projects=ui\n',
    );
    expect(run(cwd, 'plan', '-r', 'nx', '-i', '1', '-n', '3', '-t', 't.json', '--first', 'shop,ui').stdout).toBe(
      '--projects=shop,ui\n',
    );
    expect(run(cwd, 'plan', '-r', 'nx', '-i', '2', '-n', '3', '-t', 't.json', '--first', 'shop,ui').stdout).toBe(
      "'--exclude=*'\n",
    );
  });

  it('takes the projects from the command line or a file instead of asking Nx', () => {
    const cwd = project({ 'projects.txt': 'web\n# comment\napi\n' });

    expect(run(cwd, 'plan', '-r', 'nx', '-i', '2', '-n', '2', 'web', 'api').stdout).toBe('--exclude=api\n');
    expect(run(cwd, 'plan', '-r', 'nx', '-i', '1', '-n', '2', '--files-from', 'projects.txt').stdout).toBe(
      '--projects=api\n',
    );
  });

  it('explains a missing nx package, a target no project has, and options for the other runner kind', () => {
    expect(run(project({}), 'plan', '-r', 'nx', '-i', '1', '-n', '2')).toMatchObject({ code: 1 });
    expect(run(project({}), 'plan', '-r', 'nx', '-i', '1', '-n', '2').stderr).toContain("No 'nx' package found");
    expect(run(nxWorkspace(), 'plan', '-r', 'nx', '--target', 'deploy', '-i', '1', '-n', '2')).toEqual({
      code: 1,
      stdout: '',
      stderr: "test-shards: No Nx project has a 'deploy' target.\n",
    });
    expect(run(nxWorkspace(), 'plan', '-r', 'nx', '-i', '1', '-n', '2', '--first', 'shopp').stderr).toBe(
      "test-shards: Not in the plan, so it can't go first: shopp.\n",
    );
    expect(run(project({}), 'plan', '--target', 'test', '-i', '1', '-n', '2').code).toBe(2);
    expect(run(project({}), 'plan', '-r', 'nx', '--dir', 'apps', '-i', '1', '-n', '2').code).toBe(2);
  });
});

describe('test-shards learn --nx', () => {
  it('sums the seconds per Nx project and reports files outside every project', () => {
    const cwd = nxWorkspace({
      'r.xml': `<testsuites><testsuite name="all">
        <testcase name="a" file="apps/shop/src/cart.spec.ts" time="12"/>
        <testcase name="b" file="apps/shop/src/search.spec.ts" time="3"/>
        <testcase name="c" file="libs/ui/src/button.spec.ts" time="4"/>
        <testcase name="d" file="scripts/check.spec.ts" time="1"/>
      </testsuite></testsuites>`,
    });

    expect(run(cwd, 'learn', '--nx', 'r.xml')).toEqual({
      code: 0,
      stdout: '{\n  "shop": 15,\n  "ui": 4\n}\n',
      stderr: 'test-shards: left out 1 file(s) outside every Nx project: scripts/check.spec.ts.\n',
    });
  });

  it('fails when no file is inside a project root', () => {
    const cwd = nxWorkspace({
      'r.xml':
        '<testsuites><testsuite name="s"><testcase name="a" file="src/cart.spec.ts" time="1"/></testsuite></testsuites>',
    });

    expect(run(cwd, 'learn', '--nx', 'r.xml')).toMatchObject({ code: 1, stdout: '' });
  });
});
