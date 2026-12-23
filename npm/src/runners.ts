import type { Runner } from './runner.js';

/** Every {@link Runner}, in the order the command line lists them. */
export const runners: readonly Runner[] = ['vitest', 'jest', 'playwright', 'angular', 'nx'];
