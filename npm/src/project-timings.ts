import type { NxProject } from './nx-project.js';
import { Timings } from './timings.js';

/**
 * Seconds per Nx project: the seconds of each test file summed into the project whose root holds it (the deepest
 * root when roots nest; a project at the workspace root, `.`, holds what no other does). `unattributed` lists the
 * files no project holds, such as paths relative to a project's own folder instead of the workspace root.
 */
export function projectTimings(
  files: Timings,
  projects: readonly NxProject[],
): { readonly timings: Timings; readonly unattributed: readonly string[] } {
  const byDepth = [...projects].sort((a, b) => depth(b.root) - depth(a.root) || b.root.length - a.root.length);
  const totals = new Map<string, number>();
  const unattributed: string[] = [];
  for (const [path, seconds] of files.entries()) {
    const owner = byDepth.find((project) => project.root === '.' || path.startsWith(`${project.root}/`));
    if (owner === undefined) {
      unattributed.push(path);
    } else {
      totals.set(owner.name, (totals.get(owner.name) ?? 0) + seconds);
    }
  }
  return { timings: new Timings(totals), unattributed };
}

function depth(root: string): number {
  return root === '.' ? -1 : root.split('/').length;
}
