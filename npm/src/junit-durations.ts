import type { XmlElement } from './xml-element.js';

const testFile = /\.[cm]?[jt]sx?$/i;

/**
 * Seconds per test file from a JUnit XML report: Vitest's `junit` reporter, `jest-junit` and Playwright's `junit`
 * reporter. A `<testsuite>` that stands for one file (a `file` attribute, or a name or class name that is a test file
 * path) counts its own `time` or the sum of its test cases, whichever is larger, so time spent outside the test cases
 * (imports, `beforeAll`) is counted. Other test cases count by their own `file` attribute or path-like `classname`.
 *
 * @returns The seconds per path as the report spells it, and the number of test cases no file could be found for.
 */
export function junitDurations(root: XmlElement): { seconds: Map<string, number>; unattributed: number } {
  const seconds = new Map<string, number>();
  let unattributed = 0;
  const add = (path: string, value: number): void => {
    seconds.set(path, (seconds.get(path) ?? 0) + value);
  };
  for (const suite of descendants(root).filter((element) => element.name === 'testsuite')) {
    const cases = suite.children.filter((element) => element.name === 'testcase');
    if (cases.length === 0) {
      continue;
    }
    const file = suiteFile(suite, cases);
    if (file !== undefined) {
      const sum = cases.reduce((total, testCase) => total + time(testCase), 0);
      add(file, Math.max(time(suite), sum));
      continue;
    }
    for (const testCase of cases) {
      const path = caseFile(testCase);
      if (path === undefined) {
        unattributed++;
      } else {
        add(path, time(testCase));
      }
    }
  }
  return { seconds, unattributed };
}

function suiteFile(suite: XmlElement, cases: readonly XmlElement[]): string | undefined {
  const own = suite.attributes.get('file') ?? suite.attributes.get('filepath');
  if (own !== undefined && own.length > 0) {
    return own;
  }
  const caseFiles = new Set(cases.map(caseFile));
  const [only] = caseFiles;
  if (caseFiles.size === 1 && only !== undefined) {
    return only;
  }
  const name = suite.attributes.get('name') ?? '';
  return testFile.test(name) ? name : undefined;
}

function caseFile(testCase: XmlElement): string | undefined {
  const file = testCase.attributes.get('file') ?? testCase.attributes.get('filepath');
  if (file !== undefined && file.length > 0) {
    return file;
  }
  const className = testCase.attributes.get('classname') ?? '';
  return testFile.test(className) ? className : undefined;
}

function time(element: XmlElement): number {
  const value = Number(element.attributes.get('time') ?? '');
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function descendants(element: XmlElement): XmlElement[] {
  return [element, ...element.children.flatMap(descendants)];
}
