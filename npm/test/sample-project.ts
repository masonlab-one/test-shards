import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Runner } from '../src/runner.js';

/** The package folder; sample projects are made under its temp/ folder so they resolve the runners installed here. */
export const packageRoot = fileURLToPath(new URL('..', import.meta.url));

/**
 * Test file names chosen to trip runner filters: one path inside another (`a.test.js` in `ba.test.js` and
 * `sub/a.test.js`), regular expression and glob characters, a space, and upper case.
 */
export const sampleNames = [
  'a',
  'ba',
  'sub/a',
  '[id]',
  '(group)/page',
  'with space',
  'a+b',
  'Upper',
  'deep/nested/dir/c',
  'cost$',
  'slow-one',
  'slow-two',
];

/** A file the runner finds but the plan doesn't (it is ignored when planning): it must run on the last shard only. */
export const unplannedName = 'extra/late';

/** Milliseconds each sample file sleeps, so the timings differ. */
export function sleepFor(name: string): number {
  return name.startsWith('slow') ? 400 : 20 + 10 * sampleNames.indexOf(name);
}

/** The sample files' extension: ES modules for Vitest (it can't be required), CommonJS for the others. */
export function sampleExtension(runner: Runner): string {
  return runner === 'vitest' ? '.test.mjs' : runner === 'playwright' ? '.spec.js' : '.test.js';
}

/** Writes a sample project for `runner` with every sample file plus the unplanned one, and returns its folder. */
export function createSampleProject(runner: Runner): string {
  mkdirSync(join(packageRoot, 'temp'), { recursive: true });
  const dir = mkdtempSync(join(packageRoot, 'temp', `${runner}-`));
  // CommonJS, so Jest needs no ESM flags; Vitest and Playwright take either.
  writeFileSync(join(dir, 'package.json'), '{ "type": "commonjs" }\n');
  const extension = sampleExtension(runner);
  const header =
    runner === 'vitest'
      ? "import { test } from 'vitest';\n"
      : runner === 'playwright'
        ? "const { test } = require('@playwright/test');\n"
        : '';
  for (const name of [...sampleNames, unplannedName]) {
    const path = join(dir, `${name}${extension}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      `${header}test('runs ${name}', async () => {\n` +
        `  await new Promise((done) => setTimeout(done, ${String(sleepFor(name))}));\n` +
        `});\n`,
    );
  }
  if (runner === 'jest') {
    writeFileSync(join(dir, 'jest.config.json'), '{ "testEnvironment": "node" }\n');
  }
  return dir;
}
