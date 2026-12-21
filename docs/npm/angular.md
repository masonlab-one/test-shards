# Angular

_Step 5 of 9 in the [npm reading order](../README.md#npm-package-reading-order)._

Angular's `ng test` runs unit tests through the `@angular/build:unit-test` builder, with Vitest by default. The
builder finds the test files itself and takes no Vitest file filters; it takes `--include` and `--exclude` globs
instead, relative to the project's source folder. With `--runner angular`, the tool prints one `--include` per file for
shards 1 to N-1, and one `--exclude` per other shard's file for the last shard.

Checked with Angular 22.3 (`@angular/build` 22.3.2, Vitest 5.1) on an application and a library project, including
files in folders named `[id]`, `(group)` and `with space`, and a test file the plan never saw. Karma (`runner: karma`
in the builder's options) has not been tried.

## Flow

```mermaid
flowchart LR
    F["*.spec.ts and *.test.ts<br/>under --dir src"] --> P["test-shards plan<br/>--runner angular"]
    T["ci/test-timings.json"] --> P
    P -->|"shards 1 to N-1"| A["--include src/app/a.spec.ts ..."]
    P -->|"last shard"| E["--exclude src/app/a.spec.ts ..."]
    A --> N["ng test --watch=false ARGS"]
    E --> N
    N --> R["JUnit report"] --> L["test-shards learn"] --> T
```

## Run a shard

From the workspace folder (the one with `angular.json`), with `--dir` set to the project's `sourceRoot` from
`angular.json`:

```sh
ARGS=$(npx test-shards plan --runner angular --dir src --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx ng test --watch=false --reporters=default --reporters=junit --output-file=reports/ng-test.xml $ARGS"
```

In a workspace with several projects, name the project: a bare `ng test` tests every project, and the other
projects would run all their files on every shard.

```sh
ARGS=$(npx test-shards plan --runner angular --dir projects/my-lib --shard "$SHARD" --total 4)
eval "npx ng test my-lib --watch=false $ARGS"
```

`eval` keeps paths with spaces or brackets in one piece: the tool quotes them for the shell.

## Options that matter for Angular

| Option | Use it when |
| --- | --- |
| `--runner angular` | Always: it picks the `--include` / `--exclude` form and the builder's default patterns. |
| `--dir <sourceRoot>` | Always: the project's `sourceRoot`, such as `src` for the first application. |
| `<pattern>...` | The test target's `include` option differs from the default `**/*.spec.ts` and `**/*.test.ts`. |
| `--ignore <glob>` | The test target's `exclude` option leaves files out (see below). |

Plan one project at a time: the builder reads each path relative to that project's source folder. Run `plan` in the
workspace folder, so every path starts with the source folder (`src/app/...`), which the builder strips before
matching.

### When the test target sets `exclude`

`--exclude` on the command line replaces the `exclude` option in `angular.json`; it doesn't add to it. On the last
shard, the files you excluded there would run. Give those globs to `plan` as `--ignore` (both are relative to the
source folder) and to `ng test` as `--exclude` on every shard:

```sh
ARGS=$(npx test-shards plan --runner angular --dir src --ignore 'app/legacy/**' --shard "$SHARD" --total 4)
eval "npx ng test --watch=false --exclude 'app/legacy/**' $ARGS"
```

An `include` option needs no such care: shards 1 to N-1 name their files, and the last shard keeps the target's
`include`.

## How the filters stay exact

- The builder takes a plain path as that one file, so `src/app/a.spec.ts` does not also run `src/app/ba.spec.ts`.
- Brackets, parentheses, braces, `*`, `?`, `+` and `@` are glob characters to the builder. The tool escapes each as a
  one-character class (`[id]` becomes `[[]id[]]`), not with a backslash, because the builder turns backslashes into
  `/` on Windows.
- The last shard excludes the other shards' files by their exact paths. A file the patterns missed, or one added since
  the file list was made, is not excluded, so it runs there, once.
- An empty shard (more shards than files) gets `--list-tests --include no-test-file-in-this-shard/`: the builder lists
  no file and exits with 0, without building or running anything, and writes no report. The builder has no
  pass-with-no-tests option, so plain `--include` arguments that match nothing would fail with `No tests found`.
- The last shard has no such flag: if it has no files of its own and finds nothing new, `ng test` fails with
  `No tests found`. Use no more shards than test files.
- A path that starts with `!` is read as a negated glob; keep test folders and files from starting with `!`.

## Timings from `ng test`

The builder passes `--reporters` and `--output-file` to Vitest. Either report works with `test-shards learn`, and both
name files by their workspace paths, as `plan` does:

```sh
npx ng test --watch=false --reporters=default --reporters=junit --output-file=reports/ng-test.xml
npx ng test --watch=false --reporters=json --output-file=reports/ng-test.json
```

`--output-file` is shared by every reporter that writes a file, so pick one of the two per run. To write both, set
each reporter's own `outputFile` in the test target's `reporters` option in `angular.json`. See
[Learn timings](learn-timings.md).

## See what a shard runs

`--list-tests` prints the test files the builder would run and exits, so you can check a shard's arguments without
running it:

```sh
eval "npx ng test --list-tests $(npx test-shards plan --runner angular --dir src --shard 1 --total 4)"
```

## Running Vitest directly instead

If your workspace runs Vitest itself rather than through `ng test` (for example with `@analogjs/vitest-angular`), use
the default `--runner vitest`: see [Vitest](vitest.md).

---

<!-- nav -->
- Previous: [Playwright](playwright.md)
- [Documentation home](../README.md)
- Next: [Learn timings](learn-timings.md)
