# Use Vitest

_Step 2 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Vitest takes file filters as arguments: `vitest run src/cart.test.ts` runs the test files whose path contains
`src/cart.test.ts`. The tool prints exactly those for shards 1 to N-1, and `--exclude` globs for the last shard.

## Flow

```mermaid
flowchart LR
    F["test files<br/>(Vitest's default patterns)"] --> P["test-shards plan<br/>--shard k --total N"]
    T["ci/test-timings.json"] --> P
    P -->|"shards 1 to N-1"| A["src/a.test.ts src/b.test.ts"]
    P -->|"last shard"| E["--exclude '**/src/a.test.ts*' ..."]
    A --> V["vitest run ARGS"]
    E --> V
```

## Run a shard

```sh
ARGS=$(npx test-shards plan --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
```

`eval` is needed because the tool quotes paths that hold spaces, brackets or other characters the shell treats
specially. In PowerShell, take one file per line instead (shards 1 to N-1 only; see the note below):

```powershell
$files = npx test-shards plan --shard 1 --total 4 --format files
npx vitest run @files
```

## Options that matter for Vitest

| Option | Use it when |
| --- | --- |
| `--runner vitest` | The default; nothing to pass. |
| `<pattern>...` | Your config's `test.include` differs from Vitest's default `**/*.{test,spec}.?(c\|m)[jt]s?(x)`. |
| `--ignore <glob>` | Your config's `test.exclude` leaves out more than `node_modules`. |
| `--dir <dir>` | Only part of the repository holds tests. Paths stay relative to the working folder. |

Run `plan` in the folder Vitest runs in (its `root`), so the paths match.

## How the filters stay exact

- A Vitest filter matches any path that **contains** it, so `a.test.ts` would also run `ba.test.ts`. The planner keeps
  files whose paths contain one another on one shard, so no file runs on two shards.
- The last shard excludes `**/<path>*` for each file of the other shards. A file the patterns missed, or one added
  since, is not excluded, so it runs there, once.
- An empty shard (more shards than files) gets `--passWithNoTests` and a filter that matches no file. An empty last
  shard keeps its `--exclude` globs and gets `--passWithNoTests` too.

## Timings from Vitest

Either reporter works with `test-shards learn`:

```sh
npx vitest run --reporter=junit --outputFile.junit=reports/vitest.xml
npx vitest run --reporter=json --outputFile.json=reports/vitest.json
```

The JUnit report counts each file's suite time, the JSON report each file's start to end. See
[Learn timings](learn-timings.md).

## Workspaces and projects

With several projects in one `vitest run`, plan once over all their test files, from the folder you run Vitest in:
the default pattern finds them all, or pass each project's patterns. Don't plan per package: one plan, one set of
arguments, one run per shard.

## Compared with `--shard`

Vitest's built-in `--shard=k/n` splits by file count. A suite with a few slow files gets uneven shards; timings fix
that. The two don't combine: use one or the other.

---

<!-- nav -->
- Previous: [Getting started](getting-started.md)
- [Documentation home](../README.md)
- Next: [Use Jest](jest.md)
