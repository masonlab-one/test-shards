import { existsSync, globSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { CliIo } from './cli-io.js';
import { compareOrdinal } from './compare-ordinal.js';
import { learnTimings } from './learn-timings.js';
import { nxProjects } from './nx-projects.js';
import { oneOfOption } from './one-of-option.js';
import { projectTimings } from './project-timings.js';
import { TestShardsError } from './test-shards-error.js';
import { Timings } from './timings.js';
import { UsageError } from './usage-error.js';

/**
 * `test-shards learn`: seconds per test file from reports (with `--nx`, summed per Nx project), merged with earlier
 * timings, as JSON or text.
 */
export function learnCommand(args: readonly string[], io: CliIo): void {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    strict: true,
    options: {
      previous: { type: 'string', short: 'p' },
      output: { type: 'string', short: 'o' },
      format: { type: 'string', short: 'f', default: 'json' },
      root: { type: 'string' },
      nx: { type: 'boolean' },
    },
  });
  if (positionals.length === 0) {
    throw new UsageError('At least one report is required.');
  }
  const format = oneOfOption(values.format, ['json', 'text'], '--format');
  const reports = positionals.flatMap((report) => expand(report, io.cwd));
  const root = resolve(io.cwd, values.root ?? '.');
  const learned =
    values.nx === true ? byProject(learnTimings(reports, { root }), root, io) : learnTimings(reports, { root });
  // A missing --previous file is fine: the first run of a timings job has nothing to merge with yet.
  const previousPath = values.previous === undefined ? undefined : resolve(io.cwd, values.previous);
  const previous = previousPath !== undefined && existsSync(previousPath) ? Timings.read(previousPath) : Timings.empty;
  const timings = previous.with(learned);
  const text = format === 'json' ? timings.toJson() : timings.toText();
  if (values.output === undefined) {
    io.stdout(text);
  } else {
    const target = resolve(io.cwd, values.output);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
    const count = (n: number, noun: string): string => `${String(n)} ${noun}${n === 1 ? '' : 's'}`;
    io.stderr(
      `test-shards: ${count(learned.size, 'file')} from ${count(reports.length, 'report')}; ` +
        `${count(timings.size, 'file')} in ${values.output}.\n`,
    );
  }
}

/** File timings summed per Nx project of the workspace at `root`; files outside every project are reported, then left out. */
function byProject(files: Timings, root: string, io: CliIo): Timings {
  const { timings, unattributed } = projectTimings(files, nxProjects(root));
  if (unattributed.length > 0) {
    const shown = unattributed.slice(0, 3).join(', ');
    const more = unattributed.length > 3 ? ` and ${String(unattributed.length - 3)} more` : '';
    if (timings.size === 0) {
      throw new TestShardsError(
        `No test file in the reports is inside an Nx project root: ${shown}${more}. ` +
          'Reports need paths relative to the workspace root, or absolute.',
      );
    }
    io.stderr(
      `test-shards: left out ${String(unattributed.length)} file(s) outside every Nx project: ${shown}${more}.\n`,
    );
  }
  return timings;
}

/** A report path, or a glob for shells that don't expand them (Windows). A glob that matches nothing is an error. */
function expand(report: string, cwd: string): string[] {
  const path = resolve(cwd, report);
  if (existsSync(path) || !/[*?[\]{}]/.test(report)) {
    return [path];
  }
  const matches = globSync(report, { cwd }).map((match) => resolve(cwd, match));
  if (matches.length === 0) {
    throw new TestShardsError(`No report matches '${report}'.`);
  }
  return matches.sort(compareOrdinal);
}
