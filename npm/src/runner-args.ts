import type { Runner } from './runner.js';
import type { ShardPlan } from './shard-plan.js';

/** A Vitest filter or Angular `--include` path that matches no file, for a shard the plan left empty. */
const noTestFile = 'no-test-file-in-this-shard/';
/** A regular expression that matches nothing, for Jest and Playwright. */
const nothing = '(?!)';

/**
 * The arguments that make a runner run one shard of a plan, to append to `vitest run`, `jest`, `playwright test` or
 * `ng test`.
 *
 * Shards 1 to N-1 name their files: Vitest takes paths (matched as substrings), Jest and Playwright take regular
 * expressions (each path escaped and anchored at its end), Angular's `ng test` takes one `--include` glob per file
 * (the path, with glob characters escaped). The last shard names the files it must leave out instead: `--exclude`
 * globs for Vitest and Angular, one negative-lookahead expression for Jest and Playwright. So a test file that was
 * added since the plan's file list was made, or that the patterns missed, still runs, on the last shard. An empty
 * shard gets a filter that matches nothing, with the runner's pass-with-no-tests flag, and a last shard with no planned
 * files of its own gets that flag too, so it passes when no unplanned file turns up; for Angular, whose builder
 * fails when no test file matches, `--list-tests` with an `--include` that matches nothing, so it lists no file and
 * exits without building or running anything.
 *
 * For `nx` the plan holds Nx project names, and the arguments are for `nx run-many`: `--projects=a,b` on shards 1 to
 * N-1, `--exclude=a,b` on the last shard (so a project added since the plan's project list was made still runs), and
 * `--exclude=*` on an empty shard, which runs no task and succeeds.
 *
 * @public
 */
export function runnerArgs(plan: ShardPlan, shard: number, runner: Runner): string[] {
  const included = plan.filesOn(shard).map((file) => file.path);
  const excluded = plan.filesNotOn(shard).map((file) => file.path);
  const catchAll = plan.isCatchAll(shard);
  switch (runner) {
    case 'vitest':
      if (catchAll) {
        return [
          ...(included.length === 0 ? ['--passWithNoTests'] : []),
          ...excluded.flatMap((path) => ['--exclude', `**/${escapeGlob(path)}*`]),
        ];
      }
      return included.length === 0 ? ['--passWithNoTests', noTestFile] : included;
    case 'jest':
      if (catchAll) {
        return [
          ...(included.length === 0 ? ['--passWithNoTests'] : []),
          ...(excluded.length === 0 ? [] : [`^(?!.*${pathsAtEnd(excluded, '/')})`]),
        ];
      }
      return included.length === 0 ? ['--passWithNoTests', nothing] : included.map((path) => pathsAtEnd([path], '/'));
    case 'playwright':
      if (catchAll) {
        return [
          ...(included.length === 0 ? ['--pass-with-no-tests'] : []),
          ...(excluded.length === 0 ? [] : [`^(?!.*${pathsAtEnd(excluded, '[\\\\/]')})`]),
        ];
      }
      return included.length === 0
        ? ['--pass-with-no-tests', nothing]
        : included.map((path) => pathsAtEnd([path], '[\\\\/]'));
    case 'angular':
      if (catchAll) {
        return excluded.flatMap((path) => ['--exclude', escapeGlobByClass(path)]);
      }
      return included.length === 0
        ? ['--list-tests', '--include', noTestFile]
        : included.flatMap((path) => ['--include', escapeGlobByClass(path)]);
    case 'nx':
      if (catchAll) {
        return excluded.length === 0 ? [] : [`--exclude=${excluded.join(',')}`];
      }
      return included.length === 0 ? ['--exclude=*'] : [`--projects=${included.join(',')}`];
  }
}

/**
 * A regular expression for paths that end with one of `paths` at a folder boundary. `separator` is `/` for Jest,
 * which turns `/` into the platform's separator itself, and `[\\/]` for Playwright, which matches native paths.
 */
function pathsAtEnd(paths: readonly string[], separator: string): string {
  const alternatives = paths.map((path) => path.split('/').map(escapeRegExp).join(separator));
  const body = alternatives.length === 1 ? (alternatives[0] ?? '') : `(?:${alternatives.join('|')})`;
  return `(?:^|${separator})${body}$`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeGlob(text: string): string {
  return text.replace(/[*?[\]{}()!+@\\]/g, '\\$&');
}

/**
 * Escapes glob characters as one-character classes (`[` becomes `[[]`), not with backslashes: Angular's builder turns
 * every backslash in a pattern into `/` on Windows. `!` stays as it is: inside a path it only means something before
 * `(`, which is escaped. (A path that starts with `!` would read as a negated pattern; no class can escape that.)
 */
function escapeGlobByClass(text: string): string {
  return text.replace(/[*?[\]{}()+@]/g, '[$&]');
}
