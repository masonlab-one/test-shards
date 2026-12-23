import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Runner } from '../src/runner.js';
import { createSampleProject, packageRoot, sampleExtension, sampleNames, unplannedName } from './sample-project.js';

const cli = join(packageRoot, 'dist', 'bin.js');
const total = 3;
const created: string[] = [];

/**
 * The runners installed here to run sample projects. Angular's `ng test` needs a whole Angular workspace, so its
 * arguments are covered by runner-args.spec.ts and checked against a real workspace by hand (see docs/npm/angular.md).
 */
type SampleRunner = Exclude<Runner, 'angular' | 'nx'>;

interface PlanJson {
  readonly args: string[];
  readonly files: { path: string }[];
  readonly catchAll: boolean;
}

beforeAll(() => {
  execFileSync(
    process.execPath,
    [join(packageRoot, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.build.json'],
    {
      cwd: packageRoot,
    },
  );
});

afterAll(() => {
  for (const dir of created) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function plan(dir: string, runner: Runner, shard: number, extra: string[] = []): PlanJson {
  const output = execFileSync(
    process.execPath,
    [
      cli,
      'plan',
      '-r',
      runner,
      '-i',
      String(shard),
      '-n',
      String(total),
      '--ignore',
      'extra/**',
      '-f',
      'json',
      ...extra,
    ],
    { cwd: dir, encoding: 'utf8' },
  );
  return JSON.parse(output) as PlanJson;
}

/** Runs one shard and returns the test files it ran (relative, forward slashes) and its report paths. */
function runShard(
  dir: string,
  runner: SampleRunner,
  shard: number,
  args: string[],
): { ran: string[]; reports: string[] } {
  const json = join(dir, `report-${String(shard)}.json`);
  const junit = join(dir, `report-${String(shard)}.xml`);
  const bin = (path: string): string => join(packageRoot, 'node_modules', path);
  const commands: Record<SampleRunner, { args: string[]; env: Record<string, string> }> = {
    vitest: {
      args: [
        bin('vitest/vitest.mjs'),
        'run',
        '--reporter=json',
        '--reporter=junit',
        `--outputFile.json=${json}`,
        `--outputFile.junit=${junit}`,
      ],
      env: {},
    },
    jest: {
      args: [
        bin('jest/bin/jest.js'),
        '--ci',
        '--no-watchman',
        '--json',
        `--outputFile=${json}`,
        '--reporters=default',
        '--reporters=jest-junit',
      ],
      env: { JEST_JUNIT_OUTPUT_FILE: junit, JEST_JUNIT_ADD_FILE_ATTRIBUTE: 'true' },
    },
    playwright: {
      args: [bin('@playwright/test/cli.js'), 'test', '--reporter=json,junit'],
      env: { PLAYWRIGHT_JSON_OUTPUT_FILE: json, PLAYWRIGHT_JUNIT_OUTPUT_FILE: junit },
    },
  };
  const command = commands[runner];
  // Jest's array options (--reporters) take the words after them, so the shard's arguments go first.
  const [script = '', ...options] = command.args;
  const ordered =
    runner === 'playwright'
      ? [script, ...options.slice(0, 1), ...args, ...options.slice(1)]
      : [
          script,
          ...(runner === 'vitest' ? options.slice(0, 1) : []),
          ...args,
          ...(runner === 'vitest' ? options.slice(1) : options),
        ];
  const result = spawnSync(process.execPath, ordered, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...command.env, CI: 'true', FORCE_COLOR: '0' },
  });
  expect(result.status, `${runner} shard ${String(shard)}:\n${result.stdout}\n${result.stderr}`).toBe(0);
  const report = JSON.parse(readFileSync(json, 'utf8')) as {
    testResults?: { name: string }[];
    suites?: { file: string }[];
  };
  const ran =
    runner === 'playwright'
      ? (report.suites ?? []).map((suite) => suite.file)
      : (report.testResults ?? []).map((result) => relative(dir, result.name));
  return { ran: ran.map((path) => path.replaceAll('\\', '/')), reports: [json, junit] };
}

describe.each<SampleRunner>(['vitest', 'jest', 'playwright'])('%s in three shards', (runner) => {
  it('runs every test file exactly once, the unplanned one on the last shard', () => {
    const dir = createSampleProject(runner);
    created.push(dir);
    const extension = sampleExtension(runner);
    const expected = [...sampleNames, unplannedName].map((name) => `${name}${extension}`).sort();

    const ran: string[] = [];
    const reports: string[] = [];
    for (let shard = 1; shard <= total; shard++) {
      const shardPlan = plan(dir, runner, shard);
      const result = runShard(dir, runner, shard, shardPlan.args);
      if (!shardPlan.catchAll) {
        expect(result.ran.sort()).toEqual(shardPlan.files.map((file) => file.path).sort());
      }
      ran.push(...result.ran);
      reports.push(...result.reports);
    }
    expect(ran.sort()).toEqual(expected);

    // Timings learned from the JSON and JUnit reports name every file; each report format alone covers them all.
    for (const suffix of ['.json', '.xml']) {
      const learned = JSON.parse(
        execFileSync(process.execPath, [cli, 'learn', ...reports.filter((path) => path.endsWith(suffix))], {
          cwd: dir,
          encoding: 'utf8',
        }),
      ) as Record<string, number>;
      expect(Object.keys(learned).map((path) => path.replace(/^.*?(?=[^/]*$)/, ''))).toHaveLength(expected.length);
    }

    // With the learned timings, the two slow files land on different shards and the plan still covers every file.
    const timingsPath = join(dir, 'timings.json');
    writeFileSync(
      timingsPath,
      execFileSync(process.execPath, [cli, 'learn', ...reports.filter((path) => path.endsWith('.json'))], {
        cwd: dir,
        encoding: 'utf8',
      }),
    );
    const shardsOfSlow = [1, 2, 3].flatMap((shard) =>
      plan(dir, runner, shard, ['-t', 'timings.json'])
        .files.filter((file) => file.path.startsWith('slow-'))
        .map(() => shard),
    );
    expect(new Set(shardsOfSlow).size).toBe(2);
  });
});

describe('playwright with playwrightShard in its config', () => {
  it('runs every test file exactly once over three shards', () => {
    const dir = createSampleProject('playwright');
    created.push(dir);
    const api = pathToFileURL(join(packageRoot, 'dist', 'public-api.js')).href;
    writeFileSync(
      join(dir, 'playwright.config.mjs'),
      `import { defineConfig } from '@playwright/test';\n` +
        `import { playwrightShard } from '${api}';\n` +
        `export default defineConfig({\n` +
        `  ...playwrightShard({ shard: process.env.SHARD, total: process.env.SHARDS, ignore: ['extra/**'] }),\n` +
        `});\n`,
    );
    const ran: string[] = [];
    for (let shard = 1; shard <= total; shard++) {
      const json = join(dir, `config-${String(shard)}.json`);
      const result = spawnSync(
        process.execPath,
        [join(packageRoot, 'node_modules', '@playwright/test/cli.js'), 'test', '--reporter=json'],
        {
          cwd: dir,
          encoding: 'utf8',
          env: {
            ...process.env,
            SHARD: String(shard),
            SHARDS: String(total),
            PLAYWRIGHT_JSON_OUTPUT_FILE: json,
            CI: 'true',
          },
        },
      );
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      const report = JSON.parse(readFileSync(json, 'utf8')) as { suites: { file: string }[] };
      ran.push(...report.suites.map((suite) => suite.file));
    }
    expect(ran.sort()).toEqual([...sampleNames, unplannedName].map((name) => `${name}.spec.js`).sort());
  });
});

describe.runIf(process.platform !== 'win32')('vitest with the shell line from --format args', () => {
  it('runs every test file exactly once over three shards', () => {
    const dir = createSampleProject('vitest');
    created.push(dir);
    const ran: string[] = [];
    for (let shard = 1; shard <= total; shard++) {
      const json = join(dir, `shell-${String(shard)}.json`);
      const script =
        `ARGS=$(node "$CLI" plan -i ${String(shard)} -n ${String(total)} --ignore 'extra/**') && ` +
        `eval "node \\"$VITEST\\" run --reporter=json --outputFile=\\"$JSON\\" $ARGS"`;
      const result = spawnSync('bash', ['-c', script], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          CLI: cli,
          VITEST: join(packageRoot, 'node_modules', 'vitest', 'vitest.mjs'),
          JSON: json,
        },
      });
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      const report = JSON.parse(readFileSync(json, 'utf8')) as { testResults: { name: string }[] };
      ran.push(...report.testResults.map((entry) => relative(dir, entry.name)));
    }
    expect(ran.sort()).toEqual([...sampleNames, unplannedName].map((name) => `${name}.test.mjs`).sort());
  });
});
