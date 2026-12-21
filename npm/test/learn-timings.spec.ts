import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { learnTimings } from '../src/learn-timings.js';
import { TestShardsError } from '../src/test-shards-error.js';
import { sampleExtension, sampleNames, unplannedName } from './sample-project.js';

// Reports written by the real reporters for the sample project (scripts/capture-reports.ts), run in /work/shop.
const reports = fileURLToPath(new URL('fixtures/runner-reports/', import.meta.url));
const root = '/work/shop';

function write(name: string, text: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'reports-')), name);
  writeFileSync(path, text);
  return path;
}

describe('learnTimings', () => {
  describe.each([
    ['vitest', 'vitest.json'],
    ['vitest', 'vitest.xml'],
    ['jest', 'jest.json'],
    ['jest', 'jest.xml'],
    ['playwright', 'playwright.json'],
    ['playwright', 'playwright.xml'],
  ] as const)('from the %s report %s', (runner, report) => {
    const timings = learnTimings([join(reports, report)], { root });
    const files = [...sampleNames, unplannedName].map((name) => `${name}${sampleExtension(runner)}`);

    it('names every test file by its path relative to the root', () => {
      expect(
        timings
          .entries()
          .map(([path]) => path)
          .sort(),
      ).toEqual([...files].sort());
    });

    it('counts the time each file took, at least its sleep', () => {
      expect(timings.get(`slow-one${sampleExtension(runner)}`)).toBeGreaterThanOrEqual(0.39);
      expect(timings.get(`a${sampleExtension(runner)}`)).toBeLessThan(
        timings.get(`slow-one${sampleExtension(runner)}`) ?? 0,
      );
    });
  });

  it('keeps absolute paths outside the root as they are', () => {
    const timings = learnTimings([join(reports, 'vitest.json')], { root: '/elsewhere' });

    expect(timings.entries().map(([path]) => path)).toContain('/work/shop/a.test.mjs');
    expect(timings.get('a.test.mjs')).toBeGreaterThan(0);
  });

  it('sums a file over several reports', () => {
    const one = write(
      'a.xml',
      '<testsuites><testsuite name="src/a.test.ts" time="2"><testcase name="x" time="1"/></testsuite></testsuites>',
    );
    const two = write(
      'b.xml',
      '<testsuite name="src/a.test.ts" time="0.5"><testcase name="y" time="1.5"/></testsuite>',
    );

    expect(learnTimings([one, two]).entries()).toEqual([['src/a.test.ts', 3.5]]);
  });

  it('reads Windows paths, relative to a Windows root regardless of case', () => {
    const report = write(
      'w.json',
      JSON.stringify({ testResults: [{ name: 'c:\\Work\\Shop\\src\\a.test.ts', startTime: 1000, endTime: 3500 }] }),
    );

    expect(learnTimings([report], { root: 'C:\\Work\\Shop' }).entries()).toEqual([['src/a.test.ts', 2.5]]);
  });

  it('counts test cases by their file attribute or path-like class name when a suite spans files', () => {
    const report = write(
      'mixed.xml',
      `<?xml version="1.0"?>
<!-- written by hand -->
<testsuites>
  <testsuite name="all">
    <testcase classname="src/a.test.ts" name="one" time="1"/>
    <testcase classname="Cart adds" file="src/b.test.ts" name="two" time="2"><failure><![CDATA[<boom>]]></failure></testcase>
    <testcase classname="no file" name="three" time="4"/>
  </testsuite>
</testsuites>`,
    );

    expect(learnTimings([report]).entries()).toEqual([
      ['src/b.test.ts', 2],
      ['src/a.test.ts', 1],
    ]);
  });

  it('asks for the file attribute when no test case names its file', () => {
    const report = write(
      'j.xml',
      '<testsuites><testsuite name="Cart"><testcase classname="Cart adds" time="1"/></testsuite></testsuites>',
    );

    expect(() => learnTimings([report])).toThrow(
      'no test case names its file. For jest-junit, set JEST_JUNIT_ADD_FILE_ATTRIBUTE=true',
    );
  });

  it.each([
    ['t.xml', '<testsuites><testsuite></testsuites>', 'not valid XML: unexpected </testsuites>.'],
    ['t.xml', '<TestRun/>', 'unknown report format <TestRun>; expected JUnit XML (<testsuites>).'],
    [
      't.json',
      '{ "tests": [] }',
      'unknown JSON report; expected Vitest or Jest JSON ("testResults") or Playwright JSON ("suites").',
    ],
    ['t.json', '{ "testResults": ', 'not valid JSON:'],
    ['t.txt', 'PASS a.test.ts', 'unknown report format; expected JUnit XML or a JSON report.'],
  ])('rejects %s holding %j', (name, text, message) => {
    const path = write(name, text);
    expect(() => learnTimings([path])).toThrow(TestShardsError);
    expect(() => learnTimings([path])).toThrow(`${path}: ${message}`);
  });

  it('names a missing report', () => {
    expect(() => learnTimings(['missing.xml'])).toThrow("Report 'missing.xml' does not exist.");
  });
});
