import type { Runner } from './runner.js';

/**
 * The test file patterns a runner uses when its config sets none, as globs relative to the folder searched. `nx` has
 * none: it splits Nx projects, not files.
 *
 * @public
 */
export function defaultPatterns(runner: Runner): string[] {
  switch (runner) {
    case 'vitest':
      return ['**/*.{test,spec}.?(c|m)[jt]s?(x)'];
    case 'jest':
      return ['**/__tests__/**/*.?([mc])[jt]s?(x)', '**/?(*.)+(spec|test).?([mc])[jt]s?(x)'];
    case 'playwright':
      return ['**/*.@(spec|test).?(c|m)[jt]s?(x)'];
    case 'angular':
      return ['**/*.spec.ts', '**/*.test.ts'];
    case 'nx':
      return [];
  }
}
