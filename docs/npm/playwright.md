# Use Playwright

_Step 4 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Playwright Test can take a shard two ways: arguments on the command line, like Vitest and Jest, or a `testMatch` /
`testIgnore` from `playwrightShard()` in `playwright.config.ts`.

## Flow

```mermaid
flowchart LR
    F["files under testDir"] --> P["playwrightShard() in the config<br/>or test-shards plan --runner playwright"]
    T["ci/test-timings.json"] --> P
    P -->|"shards 1 to N-1"| M["testMatch: this shard's files"]
    P -->|"last shard"| I["testIgnore: the other shards' files"]
    M --> R["playwright test"]
    I --> R
```

## In the config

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

Then `SHARD=2 SHARDS=4 npx playwright test` runs shard 2. Without the two variables, or with `SHARDS=1`, the config is
unchanged and every test runs. The options:

| Option | Default | Effect |
| --- | --- | --- |
| `shard`, `total` | none | This shard and the count; numbers or strings, as environment variables give them. |
| `testDir` | the working folder | Where to look for test files: the config's `testDir`. |
| `patterns` | Playwright's default `**/*.@(spec\|test).?(c\|m)[jt]s?(x)` | Your `testMatch` globs, if you changed it. |
| `ignore` | none | Globs to leave out, relative to `testDir`. |
| `timings` | none | A timings file (a missing file counts as no timings) or a `Timings` object. |
| `secondsPerFile` | the median | The estimate for a file with no timing. |
| `cwd` | the working folder | The folder timings paths and `testDir` are relative to. |

`testMatch` and `testIgnore` hold exact absolute paths, so the config only selects files; projects, retries and
workers stay as you set them. An empty shard matches no file: add `--pass-with-no-tests` to the command if you run more
shards than files.

## On the command line

```sh
ARGS=$(npx test-shards plan --runner playwright --dir e2e --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx playwright test $ARGS"
```

Playwright reads each argument as a regular expression for the file path. The tool escapes each path, anchors it at
its end and accepts either path separator, so the arguments work on Windows too. The last shard gets one expression
that matches every path except the other shards' files.

## Projects

With several projects (browsers), every project runs each file of the shard, and a file's timing from a report is the
sum over the projects, which is what the shard spends on it.

## Timings from Playwright

```sh
PLAYWRIGHT_JUNIT_OUTPUT_FILE=reports/e2e.xml npx playwright test --reporter=junit
PLAYWRIGHT_JSON_OUTPUT_FILE=reports/e2e.json npx playwright test --reporter=json
```

The JUnit report names files relative to `testDir` (`cart.spec.ts`); the JSON report's paths are joined to its root
folder and made relative to where `learn` runs (`e2e/cart.spec.ts`). Both match `e2e/cart.spec.ts` when planning: a
timing applies to every file whose path ends with it at a folder boundary.

## Compared with `--shard`

Playwright's built-in `--shard=k/n` splits by test count, in file order. It doesn't know that one file takes minutes
and another seconds. Use one or the other.

---

<!-- nav -->
- Previous: [Use Jest](jest.md)
- [Documentation home](../README.md)
- Next: [Use Angular](angular.md)
