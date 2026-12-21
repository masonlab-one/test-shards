/**
 * The test runners whose file filters and default test file patterns the planner knows. `angular` is Angular's
 * `ng test` (the `@angular/build:unit-test` builder), which takes `--include` and `--exclude` options instead of
 * Vitest's own file filters.
 *
 * @public
 */
export type Runner = 'vitest' | 'jest' | 'playwright' | 'angular';
