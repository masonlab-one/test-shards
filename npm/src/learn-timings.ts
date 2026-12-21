import { readFileSync } from 'node:fs';
import { jsonReportDurations } from './json-report-durations.js';
import { junitDurations } from './junit-durations.js';
import type { LearnTimingsOptions } from './learn-timings-options.js';
import { parseXml } from './parse-xml.js';
import { reportPath } from './report-path.js';
import { TestShardsError } from './test-shards-error.js';
import { Timings } from './timings.js';

/**
 * Sums seconds per test file from test reports: JUnit XML (Vitest's `junit` reporter, `jest-junit`, Playwright's
 * `junit` reporter), Playwright's `json` reporter, Vitest's `json` reporter and `jest --json`. The format is read from
 * each file's content, so reports can be mixed. A file named in several reports gets the sum.
 *
 * @param reports - Paths of report files.
 * @throws {@link TestShardsError} when a report is missing, malformed, in an unknown format, or names no test file.
 * @public
 */
export function learnTimings(reports: Iterable<string>, options: LearnTimingsOptions = {}): Timings {
  const root = options.root ?? process.cwd();
  const totals = new Map<string, number>();
  for (const report of reports) {
    let text: string;
    try {
      text = readFileSync(report, 'utf8');
    } catch {
      throw new TestShardsError(`Report '${report}' does not exist.`);
    }
    for (const [path, seconds] of durations(text.replace(/^\uFEFF/, ''), report)) {
      const key = reportPath(path, root);
      totals.set(key, (totals.get(key) ?? 0) + seconds);
    }
  }
  return new Timings(totals);
}

function durations(text: string, source: string): Map<string, number> {
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{')) {
    let report: unknown;
    try {
      report = JSON.parse(trimmed);
    } catch (error) {
      throw new TestShardsError(`${source}: not valid JSON: ${(error as Error).message}`);
    }
    return jsonReportDurations(report, source);
  }
  if (trimmed.startsWith('<')) {
    const root = parseXml(trimmed, source);
    if (root.name !== 'testsuites' && root.name !== 'testsuite') {
      throw new TestShardsError(`${source}: unknown report format <${root.name}>; expected JUnit XML (<testsuites>).`);
    }
    const { seconds, unattributed } = junitDurations(root);
    if (seconds.size === 0 && unattributed > 0) {
      throw new TestShardsError(
        `${source}: no test case names its file. For jest-junit, set JEST_JUNIT_ADD_FILE_ATTRIBUTE=true ` +
          `(or addFileAttribute: "true" in its options).`,
      );
    }
    return seconds;
  }
  throw new TestShardsError(`${source}: unknown report format; expected JUnit XML or a JSON report.`);
}
