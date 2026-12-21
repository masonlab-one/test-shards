import { resolve } from 'node:path';
import { normalisePath } from './normalise-path.js';

/**
 * A test file path from a report, as timings keep it: forward slashes, and relative to `root` when it is an absolute
 * path inside `root`. Other paths are kept as they are; timings match them by their ending.
 */
export function reportPath(path: string, root: string): string {
  const file = normalisePath(path);
  const isAbsolute = file.startsWith('/') || /^[A-Za-z]:\//.test(file);
  if (!isAbsolute) {
    return file;
  }
  // An absolute root is taken as written, Windows or POSIX, whatever machine this runs on; a relative one is resolved.
  const base = normalisePath(/^([A-Za-z]:)?[\\/]/.test(root) ? root : resolve(root)).replace(/\/$/, '');
  // Windows paths compare without case: reports may spell the drive letter either way.
  const windows = /^[A-Za-z]:\//.test(base);
  const [a, b] = windows ? [file.toLowerCase(), base.toLowerCase()] : [file, base];
  return a.startsWith(`${b}/`) ? file.slice(base.length + 1) : file;
}
