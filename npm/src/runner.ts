/**
 * The test runners whose file filters and default test file patterns the planner knows. `angular` is Angular's
 * `ng test` (the `@angular/build:unit-test` builder), which takes `--include` and `--exclude` options instead of
 * Vitest's own file filters. `nx` is `nx run-many`: the planner splits whole Nx projects instead of test files, so
 * each project's test target, with its own coverage thresholds, runs in one job.
 *
 * @public
 */
export type Runner = 'vitest' | 'jest' | 'playwright' | 'angular' | 'nx';
