import { join } from 'node:path';
import { TestShardsError } from './test-shards-error.js';

interface PlaywrightSuite {
  readonly file?: unknown;
  readonly suites?: unknown;
  readonly specs?: unknown;
}

/**
 * Seconds per test file from a JSON report: Playwright's `json` reporter (`suites` with `file`, results' `duration`
 * in milliseconds), and the shape Vitest's `json` reporter and `jest --json` share (`testResults` with `name`,
 * `startTime` and `endTime`).
 *
 * @returns The seconds per path as the report spells it; Playwright's paths are joined to its `config.rootDir`.
 * @throws {@link TestShardsError} when the JSON has neither shape.
 */
export function jsonReportDurations(report: unknown, source: string): Map<string, number> {
  const seconds = new Map<string, number>();
  const add = (path: string, value: number): void => {
    seconds.set(path, (seconds.get(path) ?? 0) + value);
  };
  if (isObject(report) && Array.isArray(report['testResults'])) {
    for (const result of report['testResults'] as unknown[]) {
      if (!isObject(result) || typeof result['name'] !== 'string') {
        continue;
      }
      const start = number(result['startTime']);
      const end = number(result['endTime']);
      const assertions = Array.isArray(result['assertionResults']) ? (result['assertionResults'] as unknown[]) : [];
      const sum = assertions.reduce<number>(
        (total, assertion) => total + (isObject(assertion) ? number(assertion['duration']) : 0),
        0,
      );
      add(result['name'], Math.max(end > start && start > 0 ? end - start : 0, sum) / 1000);
    }
    return seconds;
  }
  if (isObject(report) && Array.isArray(report['suites'])) {
    const config = isObject(report['config']) ? report['config'] : {};
    const rootDir = typeof config['rootDir'] === 'string' ? config['rootDir'] : '';
    for (const suite of report['suites'] as unknown[]) {
      if (!isObject(suite) || typeof suite['file'] !== 'string') {
        continue;
      }
      const file = rootDir.length > 0 ? join(rootDir, suite['file']) : suite['file'];
      add(file, suiteMilliseconds(suite) / 1000);
    }
    return seconds;
  }
  throw new TestShardsError(
    `${source}: unknown JSON report; expected Vitest or Jest JSON ("testResults") or Playwright JSON ("suites").`,
  );
}

function suiteMilliseconds(suite: PlaywrightSuite): number {
  const nested = Array.isArray(suite.suites) ? (suite.suites as unknown[]) : [];
  const specs = Array.isArray(suite.specs) ? (suite.specs as unknown[]) : [];
  let total = nested.reduce<number>((sum, child) => sum + (isObject(child) ? suiteMilliseconds(child) : 0), 0);
  for (const spec of specs) {
    const tests = isObject(spec) && Array.isArray(spec['tests']) ? (spec['tests'] as unknown[]) : [];
    for (const test of tests) {
      const results = isObject(test) && Array.isArray(test['results']) ? (test['results'] as unknown[]) : [];
      for (const result of results) {
        total += isObject(result) ? number(result['duration']) : 0;
      }
    }
  }
  return total;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function number(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}
