<p align="center"><img src="https://raw.githubusercontent.com/masonlab-one/test-shards/main/assets/logo.png" alt="MasonLab" width="96"></p>

# @masonlab/test-shards

[![CI](https://github.com/masonlab-one/test-shards/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/masonlab-one/test-shards/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@masonlab/test-shards?label=npm)](https://www.npmjs.com/package/@masonlab/test-shards)
[![Node.js](https://img.shields.io/badge/Node.js-22.17%2B-5FA04E)](https://nodejs.org/)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](https://github.com/masonlab-one/test-shards/tree/main/npm#licence)
[![Docs](https://img.shields.io/badge/docs-docs.masonlab.one-2563EB)](https://docs.masonlab.one/packages/test-shards/)

Split a Vitest, Jest, Playwright or Angular (`ng test`) suite across parallel CI jobs **by how long each test file took
last time**, and get the arguments that make the runner run just this job's files. In an Nx workspace, it can split
projects for `nx run-many` instead.

```text
$ npx test-shards plan --shard 1 --total 3 --timings ci/test-timings.json
src/checkout/payment.test.ts
$ npx test-shards plan --shard 3 --total 3 --timings ci/test-timings.json
--exclude '**/src/checkout/payment.test.ts*' --exclude '**/src/search/index.test.ts*'
```

- **Balanced by time, not by count.** Longest-first assignment over seconds per file, learned from the JUnit or JSON
  reports your jobs already write. A file with no timing yet is estimated at the median of the others.
- **Nothing skipped, nothing twice.** Shards 1 to N-1 name their files; the last shard runs _everything the others
  don't_, so a test file added since the timings were made still runs, exactly once.
- **The runner's own filters.** Vitest file filters, Jest and Playwright path expressions, `ng test` `--include` and
  `--exclude` globs, escaped for brackets, parentheses, spaces and other characters, and kept safe when one path is
  part of another.
- **Deterministic.** Every job computes the same plan from the same inputs, on Linux, macOS and Windows, with no
  coordinator.
- **No runtime dependencies.** A command line, a small API and a GitHub Action.

## Why another splitter

|                           | Splits by                                                      | Timings                                                |
| ------------------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| **@masonlab/test-shards** | Seconds per test file                                          | Learned from the JUnit or JSON reports your jobs write |
| Built-in `--shard=k/n`    | File count (Vitest), path hash (Jest), test count (Playwright) | None                                                   |

(As of December 2026.)

## Install

```sh
npm install --save-dev @masonlab/test-shards
```

Node.js 22.17 or later. Or run it without installing: `npx @masonlab/test-shards plan ...`.

## Vitest

```sh
ARGS=$(npx test-shards plan --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
```

`eval` keeps paths with spaces or brackets in one piece: the tool quotes them for the shell.

## Jest

```sh
ARGS=$(npx test-shards plan --runner jest --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx jest $ARGS --ci --reporters=default --reporters=jest-junit"
```

Put the arguments right after `jest`: Jest's list options, such as `--reporters`, take the words that follow them.
For the timings, set `JEST_JUNIT_ADD_FILE_ATTRIBUTE=true` so `jest-junit` writes each test's file.

## Playwright

On the command line:

```sh
ARGS=$(npx test-shards plan --runner playwright --dir e2e --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx playwright test $ARGS"
```

Or in `playwright.config.ts`, so a plain `npx playwright test` runs the shard named by two environment variables:

```ts
import { defineConfig } from '@playwright/test';
import { playwrightShard } from '@masonlab/test-shards';

export default defineConfig({
  testDir: 'e2e',
  ...playwrightShard({
    testDir: 'e2e',
    shard: process.env.SHARD,
    total: process.env.SHARDS,
    timings: 'ci/test-timings.json',
  }),
});
```

Without `SHARD` and `SHARDS` (a local run), it changes nothing.

## Angular

Angular's `ng test` (the `@angular/build:unit-test` builder, Vitest by default) takes `--include` and `--exclude`
instead of Vitest's file filters. Plan from the workspace folder with `--dir` set to the project's `sourceRoot`:

```sh
ARGS=$(npx test-shards plan --runner angular --dir src --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx ng test --watch=false --reporters=default --reporters=junit --output-file=reports/ng-test.xml $ARGS"
```

`--exclude` on the command line replaces the test target's `exclude` option: if `angular.json` sets one, pass the same
globs to `plan` as `--ignore` and to `ng test` as `--exclude`. See the
[Angular guide](https://docs.masonlab.one/packages/test-shards/npm/angular/).

## Nx

In an Nx workspace, `--runner nx` splits projects instead of files: every project that has the target (`test` by
default), balanced by seconds per project, as `nx run-many` arguments. The last shard excludes the others' projects,
so a new project still runs.

```sh
ARGS=$(npx test-shards plan --runner nx --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx nx run-many -t test $ARGS"
```

`--target e2e` plans another target; `--first shop-e2e` puts a project on shard 1 before the rest are balanced.
`test-shards learn --nx` sums report timings per project. See the
[Nx guide](https://docs.masonlab.one/packages/test-shards/npm/nx/).

## GitHub Actions

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - id: shard
        uses: masonlab-one/test-shards/npm@npm-v0
        with:
          runner: vitest
          shard: ${{ matrix.shard }}
          total: 4
          timings: ci/test-timings.json
      - name: Test (${{ steps.shard.outputs.count }} files, about ${{ steps.shard.outputs.seconds }} s)
        env:
          ARGS: ${{ steps.shard.outputs.args }}
        run: eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/shard.xml $ARGS"
```

The [GitHub Actions guide](https://docs.masonlab.one/packages/test-shards/npm/github-actions/) adds a job that
refreshes the timings from the shards' reports. GitLab CI, CircleCI, Azure Pipelines and others:
[Other CI systems](https://docs.masonlab.one/packages/test-shards/npm/other-ci/).

## Timings

```sh
npx test-shards learn reports/*.xml --previous ci/test-timings.json -o ci/test-timings.json
```

```json
{
  "src/checkout/payment.test.ts": 51.4,
  "src/search/index.test.ts": 41.3,
  "src/cart.test.ts": 12.2,
  "src/money/rounding.test.ts": 0.25
}
```

`learn` reads JUnit XML from Vitest, `jest-junit` and Playwright, and the JSON reports of Vitest, Jest (`--json`)
and Playwright. Commit the file and refresh it now and then; stale timings only make the shards less even, never
wrong.

## See the plan

```text
$ npx test-shards plan --shard 1 --total 3 --timings ci/test-timings.json --format list
1 51.4 src/checkout/payment.test.ts
2 41.3 src/search/index.test.ts
3 26.75* src/new-feature.test.ts
3 12.2 src/cart.test.ts
3 0.25 src/money/rounding.test.ts
# shard 1: 51.4 s, 1 file
# shard 2: 41.3 s, 1 file
# shard 3: 39.2 s, 3 files (catch-all)
# * = no timing; estimated
```

## Documentation

Full guide, from install to every option: **<https://docs.masonlab.one/packages/test-shards/>** (source in
[docs/npm/](https://github.com/masonlab-one/test-shards/tree/main/docs/npm)). The same repository holds the .NET
tool, [MasonLab.TestShards](https://github.com/masonlab-one/test-shards#readme).

## Licence

Licensed under either of [MIT](https://github.com/masonlab-one/test-shards/blob/main/LICENSE-MIT) or
[Apache-2.0](https://github.com/masonlab-one/test-shards/blob/main/LICENSE-APACHE), at your option.
