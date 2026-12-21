/**
 * Arguments as one line for a POSIX shell (`eval` in bash, or `$(...)` with care): plain words stay as they are,
 * anything else is single-quoted.
 */
export function shellLine(args: readonly string[]): string {
  return args.map((arg) => (/^[\w./:=@%+,-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`)).join(' ');
}
