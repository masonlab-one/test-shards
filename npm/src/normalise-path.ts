/**
 * A file path as the planner and timings compare it: forward slashes, no leading `./`, no doubled slashes. Case is
 * kept, so the same plan comes out on every operating system.
 */
export function normalisePath(path: string): string {
  let result = path.replaceAll('\\', '/').replace(/\/{2,}/g, '/');
  while (result.startsWith('./')) {
    result = result.slice(2);
  }
  return result;
}
