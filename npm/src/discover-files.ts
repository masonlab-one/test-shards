import { globSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { compareOrdinal } from './compare-ordinal.js';
import type { DiscoverFilesOptions } from './discover-files-options.js';
import { normalisePath } from './normalise-path.js';

const alwaysIgnored = ['**/node_modules', '**/node_modules/**', '**/.git', '**/.git/**'];

/**
 * Finds test files by glob, as paths relative to the working folder with forward slashes, sorted ordinally: the same
 * list on Linux, macOS and Windows.
 *
 * @public
 */
export function discoverFiles(options: DiscoverFilesOptions): string[] {
  const cwd = resolve(options.cwd ?? process.cwd());
  const dir = resolve(cwd, options.dir ?? '.');
  const found = globSync([...options.patterns], {
    cwd: dir,
    exclude: [...alwaysIgnored, ...(options.ignore ?? [])],
  });
  const files = found.map((path) => normalisePath(relative(cwd, resolve(dir, path))));
  return [...new Set(files)].sort(compareOrdinal);
}
