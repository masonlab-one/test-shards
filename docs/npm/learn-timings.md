# Learn timings

_Step 7 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

`test-shards learn` adds up seconds per test file from test reports and writes a timings file for `plan`.

## When it runs

After the shard jobs of a run, on their reports; or locally on the reports of one full run.

## Flow

```mermaid
sequenceDiagram
    participant S as Shard jobs
    participant L as Learn job
    participant R as Repository
    S->>S: the runner writes a report per shard
    S->>L: reports as artifacts
    L->>L: test-shards learn reports --previous timings
    L->>R: updated timings (commit or pull request)
    R->>S: next run plans with them
```

## Reports it reads

| Format | Written by | What is read |
| --- | --- | --- |
| JUnit XML | Vitest `--reporter=junit` (also through `ng test --reporters=junit`), Playwright `--reporter=junit`, `jest-junit` | per file: its `testsuite` `time`, or its test cases' `time` if larger |
| Vitest and Jest JSON | Vitest `--reporter=json` (also through `ng test --reporters=json`), `jest --json` | per file in `testResults`: `endTime` minus `startTime` |
| Playwright JSON | Playwright `--reporter=json` | per file in `suites`: the sum of every result's `duration` |

The format is read from each file's content, so one call can mix them. A JUnit suite stands for a file when it has a
`file` attribute, when its test cases share one `file` attribute or a path-like `classname`, or when its name is a
test file path. `jest-junit` needs `JEST_JUNIT_ADD_FILE_ATTRIBUTE=true` (or `addFileAttribute: "true"`) for that.

## Steps

1. Pass the reports of **one** run of every shard. A file named in several reports gets the sum, so a rerun's reports
   would count twice.
2. Run `learn` in the folder `plan` runs in. Absolute paths inside it become relative (`src/cart.test.ts`); others
   are kept as they are.
3. Pass the current timings as `--previous`: files in the new reports take their new value, other files keep theirs.
   A missing previous file is fine, for the first run.
4. Commit the file. Refresh it now and then: stale timings only make the shards less even, never wrong.

```sh
npx test-shards learn reports/*.xml --previous ci/test-timings.json -o ci/test-timings.json
```

Shells that don't expand globs (Windows `cmd`, PowerShell) can pass the glob as it is: `learn` expands it.

## The timings file

JSON, one entry per file, slowest first:

```json
{
  "src/checkout/payment.test.ts": 51.4,
  "e2e/cart.spec.ts": 12.2
}
```

`--format text` writes `seconds path` lines instead, the form the .NET tool uses; `plan` reads both. A timing applies
to the file with that exact path, or else to a file whose path ends with it at a folder boundary (or that it ends
with), so `cart.spec.ts` from a Playwright report still applies to `e2e/cart.spec.ts`.

## Failure modes

- **`no test case names its file`:** a JUnit report without file names, usually `jest-junit` without its file
  attribute.
- **`unknown report format`:** neither JUnit XML nor one of the JSON shapes above.
- **A file is missing from the timings:** it failed to run, or its report was not passed. It gets the estimate until
  the next refresh.

---

<!-- nav -->
- Previous: [Use Nx](nx.md)
- [Documentation home](../README.md)
- Next: [Run on GitHub Actions with npm](github-actions.md)
