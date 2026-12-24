# npm reference

_Step 10 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Everything `@masonlab/test-shards` accepts and produces, in one place.

## How the plan is made

```mermaid
flowchart TD
    D["find test files<br/>(patterns, --dir, --ignore, or --files-from)"] --> W["weigh each file:<br/>its timing, or the estimate"]
    W --> J["join files whose paths contain one another"]
    J --> S["sort: slowest first, then by path"]
    S --> A["each to the shard with the least load,<br/>then the lowest number"]
    A --> O["shards 1 to N-1 name their files;<br/>shard N excludes the others'"]
```

1. **Files.** Globs relative to `--dir`, `node_modules` and `.git` always left out; paths come out relative to the
   working folder with `/`, sorted by code unit, so every machine gets the same list.
2. **Weights.** A file's timing is found by its exact path, or by the longest timing path that ends with it at a folder
   boundary (or that it ends with). Files with no timing get `--seconds-per-file`, by default the median of the timed
   files in the list, or 1 second without any.
3. **Joins.** Runner filters match by substring (Vitest) or path ending (Jest, Playwright), so a file whose path,
   ignoring case, is part of another file's path is kept on that file's shard. (Angular's `--include` matches exact
   paths; the plan is the same for every runner, so the joins apply there too.)
4. **Placement.** Longest-processing-time first: the slowest item goes to the least loaded shard, ties to the lowest
   shard number. Seconds are rounded to milliseconds first, so the plan never depends on floating-point order.
5. **Catch-all.** The last shard's arguments exclude the other shards' files instead of naming its own, so a test file
   the patterns missed, or added since, runs there, exactly once.

With `--runner nx`, the items are Nx projects instead of files: every project that has `--target` (from
`nx graph`), or the names given. Timings are found by exact name, nothing is joined, and `--first` projects are
placed on shard 1 before step 4. See [Nx](nx.md).

## test-shards plan

```text
test-shards plan [<pattern>...] --shard <k> --total <n> [--runner <runner>] [--dir <dir>] [--ignore <glob>]...
                 [--files-from <file>] [--timings <file>] [--seconds-per-file <s>] [--format <format>]
                 [--github-output <file>]
test-shards plan [<project>...] --runner nx --shard <k> --total <n> [--target <target>] [--first <a,b>]...
                 [--files-from <file>] [--timings <file>] [--seconds-per-file <s>] [--format <format>]
                 [--github-output <file>]
```

| Option | Default | Effect |
| --- | --- | --- |
| `<pattern>...` | the runner's default | Test file globs relative to `--dir`. Quote them so the shell doesn't expand them. With `nx`, project names. |
| `--shard`, `-i` | required | This shard, 1 to `--total`. |
| `--total`, `-n` | required | Number of shards (1 to 1000). |
| `--runner`, `-r` | `vitest` | `vitest`, `jest`, `playwright`, `angular` (`ng test`) or `nx` (`nx run-many`, split by project): the argument form and the default patterns. |
| `--dir`, `-d` | the working folder | Folder to search; the paths printed stay relative to the working folder. Not with `nx`. |
| `--ignore <glob>` | none | Leave out matching files (repeatable), relative to `--dir`. Not with `nx`. |
| `--files-from <file>` | none | Split the files (with `nx`, projects) listed in the file (one per line, `#` comments) instead of searching. |
| `--target <target>` | `test` | `nx` only: plan the projects that have this target. |
| `--first <a,b>` | none | `nx` only: put these projects on shard 1 before balancing the rest (repeatable, or comma-separated). A name not in the plan is an error. |
| `--timings`, `-t` | none | Timings file (below). |
| `--seconds-per-file <s>` | the median | Estimate for a file with no timing. |
| `--format`, `-f` | `args` | What to print (below). |
| `--github-output <file>` | none | Also append the action outputs to this file. |

Default patterns: Vitest `**/*.{test,spec}.?(c|m)[jt]s?(x)`; Jest `**/__tests__/**/*.?([mc])[jt]s?(x)` and
`**/?(*.)+(spec|test).?([mc])[jt]s?(x)`; Playwright `**/*.@(spec|test).?(c|m)[jt]s?(x)`; Angular `**/*.spec.ts`
and `**/*.test.ts` (the `ng test` builder's default `include`; plan with `--dir` set to the project's `sourceRoot`).

### Formats

| Format | Shards 1 to N-1 | Shard N (catch-all) |
| --- | --- | --- |
| `args`, Vitest | `src/a.test.ts src/b.test.ts` | `--exclude '**/src/c.test.ts*' ...` |
| `args`, Jest | `'(?:^\|/)src/a\.test\.ts$' ...` | `'^(?!.*(?:^\|/)(?:src/c\.test\.ts\|...)$)'` |
| `args`, Playwright | `'(?:^\|[\\/])src[\\/]a\.test\.ts$' ...` | `'^(?!.*(?:^\|[\\/])(?:...)$)'` |
| `args`, Angular | `--include src/app/a.spec.ts --include 'src/app/[[]id[]]/b.spec.ts' ...` | `--exclude src/app/c.spec.ts ...` |
| `args`, Nx | `--projects=shop,ui` | `--exclude=admin,api` |
| `files` | the shard's files, one per line | the files placed on it (not the catch-all exclusions) |
| `list` | every file of every shard: `shard seconds file`, `*` after an estimate, then a summary per shard | same |
| `json` | `shard`, `total`, `runner`, `catchAll`, `seconds`, `args` (array), `files` (path, seconds, measured), `excluded` | same |

`args` is one line quoted for a POSIX shell: use it with `eval`. An empty shard prints the runner's
pass-with-no-tests flag and a filter that matches nothing (for Angular, whose builder has no such flag,
`--list-tests --include no-test-file-in-this-shard/`; for Nx, `'--exclude=*'`, which runs no task). A last shard
with no planned files of its own also gets the pass-with-no-tests flag (not for Angular or Nx), so it passes when no
unplanned file turns up. A single shard prints nothing (everything runs). `json`'s `args` is the same list unquoted,
for scripts that start the runner themselves.

## test-shards learn

```text
test-shards learn <report>... [--previous <file>] [--output <file>] [--format json|text] [--root <dir>]
```

| Option | Default | Effect |
| --- | --- | --- |
| `<report>...` | required | JUnit XML, Vitest or Jest JSON, or Playwright JSON reports; a glob is expanded if the shell didn't. |
| `--previous`, `-p` | none | Earlier timings; files in the reports take the new value. A missing file is fine. |
| `--output`, `-o` | standard output | Write the timings here. |
| `--format`, `-f` | `json` | `json` or `text`. |
| `--root <dir>` | the working folder | Absolute report paths inside it become relative. |
| `--nx` | off | Sum the seconds per Nx project of the workspace at `--root` (the deepest project root holding each file), for `--runner nx`. Files outside every project are left out with a warning; none inside any project is an error. |

## Timings file

A JSON object of seconds per path (with `nx`, per project name), `{ "src/a.test.ts": 12.5 }`, or text with
`seconds path` lines (`#` comments; the path is the rest of the line). Paths use `/`. Seconds are zero or more;
`learn` writes at most three decimals, slowest first.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Done. |
| 1 | An expected failure: a missing timings file or report, a malformed report, no test file found; for Nx, no `nx` package, no project with the target, or a `--first` project not in the plan. |
| 2 | A usage error: a missing or unknown option, a value out of range. |

Messages go to standard error and start with `test-shards:`.

## API

```ts
import { playwrightShard, shardFiles, planShards, runnerArgs, learnTimings, Timings } from '@masonlab/test-shards';
```

| Export | What it does |
| --- | --- |
| `shardFiles(options)` | Finds the files, plans and returns one shard: `files`, `excluded`, `catchAll`, `seconds`, `plan`. |
| `playwrightShard(options)` | A `testMatch` (shards 1 to N-1) or `testIgnore` (last shard) for a Playwright config, or `{}`. |
| `planShards(files, options)` | The plan for a list of files: a `ShardPlan` with `filesOn`, `filesNotOn`, `secondsOn`, `isCatchAll`. |
| `runnerArgs(plan, shard, runner)` | The runner arguments of a shard, unquoted. |
| `discoverFiles(options)`, `defaultPatterns(runner)` | The file search `plan` uses. |
| `learnTimings(reports, options)` | Timings from report files. |
| `Timings` | `read`, `parse`, `get`, `with`, `entries`, `toJson`, `toText`. |
| `TestShardsError` | Thrown for expected failures. |

The package is an ES module with types. CommonJS configs (`jest.config.js`) can `require()` it on Node.js 22.12 and
later.

## GitHub Action

`masonlab-one/test-shards/npm@npm-v0`. Inputs:

| Input | Default | Effect |
| --- | --- | --- |
| `runner` | `vitest` | `vitest`, `jest`, `playwright`, `angular` or `nx`. |
| `shard` | required | This job's shard, from 1. |
| `total` | required | Number of shards. |
| `patterns` | the runner's default | Globs (with `nx`, project names), separated by spaces or new lines. |
| `target` | `''` (`test`) | `nx` only: the target the shards run. |
| `first` | `''` | `nx` only: projects for shard 1, separated by spaces, commas or new lines. |
| `dir` | `''` | Folder to search, relative to `working-directory`. |
| `ignore` | `''` | Globs to leave out, separated by spaces or new lines. |
| `timings` | `''` | Timings file; a missing file is a warning. |
| `seconds-per-file` | `''` (the median) | Estimate for a file with no timing. |
| `working-directory` | `.` | Folder the runner runs in. |
| `version` | `''` (latest) | Package version to run. |
| `package` | `@masonlab/test-shards` | Package to run, for example a packed `.tgz`. |

Outputs: `args` (one bash-quoted line, for `eval`), `files` (one per line), `count`, `seconds`, `catch-all`.

## Questions

- **Can I keep Vitest's or Jest's `--shard`?** No: use one or the other. `--shard` splits by count or hash.
- **Do the timings have to be complete?** No. Missing files get the estimate; files no longer there are ignored.
- **What about a monorepo?** Plan from the folder the runner runs in, over every test file that run covers.
- **Why are two files always on the same shard?** One's path is part of the other's, and the runner's filter for
  the shorter one would also run the longer one.

---

<!-- nav -->
- Previous: [Run on other CI systems with npm](other-ci.md)
- [Documentation home](../README.md)
