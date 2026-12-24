# Use Jest

_Step 3 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Jest takes test path patterns as arguments: regular expressions matched against each test file's absolute path. The
tool prints one escaped, end-anchored expression per file for shards 1 to N-1, and one expression that matches every
path except the other shards' files for the last shard.

## Flow

```mermaid
flowchart LR
    F["test files<br/>(Jest's default testMatch)"] --> P["test-shards plan --runner jest"]
    T["ci/test-timings.json"] --> P
    P -->|"shards 1 to N-1"| A["'(?:^|/)src/a\.test\.ts$' ..."]
    P -->|"last shard"| E["'^(?!.*(?:^|/)(?:src/a\.test\.ts|...)$)'"]
    A --> J["jest ARGS --ci ..."]
    E --> J
```

## Run a shard

```sh
export JEST_JUNIT_OUTPUT_FILE=reports/jest.xml JEST_JUNIT_ADD_FILE_ATTRIBUTE=true
ARGS=$(npx test-shards plan --runner jest --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx jest $ARGS --ci --reporters=default --reporters=jest-junit"
```

Put the arguments **right after `jest`**. Options that take a list, such as `--reporters` or `--testPathIgnorePatterns`,
take every word after them, so arguments placed after one would become reporters.

## Options that matter for Jest

| Option | Use it when |
| --- | --- |
| `--runner jest` | Always: it picks the expression form and Jest's default patterns. |
| `<pattern>...` | Your `testMatch` differs from Jest's default (`__tests__` folders and `*.test.*` / `*.spec.*`). |
| `--ignore <glob>` | Your `testPathIgnorePatterns` leaves out more than `node_modules`. |

Run `plan` in Jest's `rootDir`. The expressions are matched against absolute paths, so they also work from a parent
folder.

## How the filters stay exact

- Each path is escaped (brackets, parentheses, `$`, `+` and the rest), anchored at its end and at a folder boundary:
  `src/a.test.ts` matches `/repo/src/a.test.ts`, not `/repo/xsrc/a.test.ts`.
- Files whose paths end with one another stay on one shard.
- Jest turns `/` into `\` on Windows itself, so the same arguments work there.
- An empty shard gets `--passWithNoTests` and an expression that matches nothing.

## Timings from Jest

`jest-junit` leaves the file out of its report unless asked:

```sh
JEST_JUNIT_ADD_FILE_ATTRIBUTE=true npx jest --reporters=default --reporters=jest-junit
```

Or use Jest's own JSON: `npx jest --json --outputFile=reports/jest.json`. `test-shards learn` reads both; a
`jest-junit` report without file names fails with a message that names the setting.

## Compared with `--shard`

Jest's built-in `--shard=k/n` splits files by a hash of their paths, not by time. Use one or the other.

---

<!-- nav -->
- Previous: [Use Vitest](vitest.md)
- [Documentation home](../README.md)
- Next: [Use Playwright](playwright.md)
