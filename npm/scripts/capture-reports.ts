// Regenerates test/fixtures/runner-reports: runs each sample project once with the JSON and JUnit reporters of its
// runner, and replaces the temporary folder in the reports with /work/shop. Run with
// `node --experimental-strip-types scripts/capture-reports.ts` after upgrading a runner.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSampleProject, packageRoot } from '../test/sample-project.ts';

const out = join(packageRoot, 'test', 'fixtures', 'runner-reports');
mkdirSync(out, { recursive: true });
const bin = (path: string): string => join(packageRoot, 'node_modules', path);
const runs = {
  vitest: {
    args: (json: string, xml: string) => [
      bin('vitest/vitest.mjs'),
      'run',
      '--reporter=json',
      '--reporter=junit',
      `--outputFile.json=${json}`,
      `--outputFile.junit=${xml}`,
    ],
    env: (): Record<string, string> => ({}),
  },
  jest: {
    args: (json: string) => [
      bin('jest/bin/jest.js'),
      '--ci',
      '--no-watchman',
      '--json',
      `--outputFile=${json}`,
      '--reporters=default',
      '--reporters=jest-junit',
    ],
    env: (_: string, xml: string): Record<string, string> => ({
      JEST_JUNIT_OUTPUT_FILE: xml,
      JEST_JUNIT_ADD_FILE_ATTRIBUTE: 'true',
    }),
  },
  playwright: {
    args: () => [bin('@playwright/test/cli.js'), 'test', '--reporter=json,junit'],
    env: (json: string, xml: string): Record<string, string> => ({
      PLAYWRIGHT_JSON_OUTPUT_FILE: json,
      PLAYWRIGHT_JUNIT_OUTPUT_FILE: xml,
    }),
  },
};
for (const [runner, run] of Object.entries(runs)) {
  const dir = createSampleProject(runner as keyof typeof runs);
  const json = join(dir, 'report.json');
  const xml = join(dir, 'report.xml');
  const result = spawnSync(process.execPath, run.args(json, xml), {
    cwd: dir,
    env: { ...process.env, ...run.env(json, xml), CI: 'true' },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`${runner}: ${result.stdout}${result.stderr}`);
  }
  for (const [from, name] of [
    [json, `${runner}.json`],
    [xml, `${runner}.xml`],
  ] as const) {
    writeFileSync(
      join(out, name),
      readFileSync(from, 'utf8')
        .replaceAll(dir, '/work/shop')
        .replaceAll(packageRoot.replace(/\/$/, ''), '/work/tools'),
    );
  }
  rmSync(dir, { recursive: true, force: true });
}
