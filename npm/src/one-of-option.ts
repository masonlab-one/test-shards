import { UsageError } from './usage-error.js';

/** An option that takes one of a fixed set of words. */
export function oneOfOption<T extends string>(value: string | undefined, allowed: readonly T[], name: string): T {
  const match = allowed.find((item) => item === value);
  if (match === undefined) {
    throw new UsageError(`${name} must be one of ${allowed.join(', ')}, not '${value ?? ''}'.`);
  }
  return match;
}
