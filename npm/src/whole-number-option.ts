import { UsageError } from './usage-error.js';

/** A required whole-number option, from `min` to `max`. */
export function wholeNumberOption(value: string | undefined, name: string, min: number, max: number): number {
  if (value === undefined) {
    throw new UsageError(`${name} is required.`);
  }
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new UsageError(`${name} must be a whole number from ${String(min)} to ${String(max)}, not '${value}'.`);
  }
  return number;
}
