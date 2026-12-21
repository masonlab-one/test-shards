import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultPatterns } from '../src/default-patterns.js';
import { discoverFiles } from '../src/discover-files.js';

function project(paths: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'discover-'));
  for (const path of paths) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), '');
  }
  return dir;
}

const tree = [
  'src/a.test.ts',
  'src/b.spec.tsx',
  'src/c.test.mjs',
  'src/d.test.cts',
  'src/helper.ts',
  'src/__tests__/e.ts',
  'e2e/login.spec.ts',
  'e2e/pages/cart.test.js',
  'node_modules/lib/x.test.ts',
  'packages/p/node_modules/y.test.ts',
  '.git/z.test.ts',
  'dist/a.test.js',
];

describe('discoverFiles', () => {
  it("finds Vitest's default test files, sorted, outside node_modules and .git", () => {
    const cwd = project(tree);

    expect(discoverFiles({ patterns: defaultPatterns('vitest'), cwd })).toEqual([
      'dist/a.test.js',
      'e2e/login.spec.ts',
      'e2e/pages/cart.test.js',
      'src/a.test.ts',
      'src/b.spec.tsx',
      'src/c.test.mjs',
      'src/d.test.cts',
    ]);
  });

  it("finds Jest's __tests__ folders too, and leaves out ignored globs", () => {
    const cwd = project(tree);

    expect(discoverFiles({ patterns: defaultPatterns('jest'), ignore: ['dist/**', 'e2e/**'], cwd })).toEqual([
      'src/__tests__/e.ts',
      'src/a.test.ts',
      'src/b.spec.tsx',
      'src/c.test.mjs',
      'src/d.test.cts',
    ]);
  });

  it('searches a folder and returns paths relative to the working folder', () => {
    const cwd = project(tree);

    expect(discoverFiles({ patterns: defaultPatterns('playwright'), dir: 'e2e', cwd })).toEqual([
      'e2e/login.spec.ts',
      'e2e/pages/cart.test.js',
    ]);
  });

  it("finds the Angular builder's default .spec.ts and .test.ts files in the source folder", () => {
    const cwd = project(tree);

    expect(discoverFiles({ patterns: defaultPatterns('angular'), dir: 'src', cwd })).toEqual(['src/a.test.ts']);
  });

  it('takes several patterns and lists a file once', () => {
    const cwd = project(tree);

    expect(discoverFiles({ patterns: ['src/a.*', '**/a.test.ts'], cwd })).toEqual(['src/a.test.ts']);
  });
});
