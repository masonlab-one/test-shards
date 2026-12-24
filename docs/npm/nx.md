# Use Nx

_Step 6 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

In an Nx workspace, `nx run-many` already runs one target over many projects. With `--runner nx`, the tool splits the
projects instead of the test files: it asks Nx for every project that has the target (`test` by default), balances
them by their seconds from earlier runs, and prints `--projects=...` for shards 1 to N-1 and `--exclude=...` for the
last shard. Each project's own test runner then runs all of that project's files, with its own configuration.

Checked with Nx 24.2 (`nx graph --file=stdout`, `nx run-many`), including a project with no `test` target and an
empty shard.

## Flow

```mermaid
flowchart LR
    G["nx graph<br/>projects with the target"] --> P["test-shards plan<br/>--runner nx"]
    T["ci/test-timings.json<br/>seconds per project"] --> P
    P -->|"shards 1 to N-1"| A["--projects=shop,ui"]
    P -->|"last shard"| E["--exclude=shop,ui,..."]
    A --> N["nx run-many -t test ARGS"]
    E --> N
    N --> R["reports"] --> L["test-shards learn --nx"] --> T
```

## Run a shard

From the workspace root, with the `nx` package installed:

```sh
ARGS=$(npx test-shards plan --runner nx --shard "$SHARD" --total 4 --timings ci/test-timings.json)
eval "npx nx run-many -t test $ARGS"
```

`eval` keeps the empty shard's `'--exclude=*'` from reaching Nx with its quotes. For another target, pass the same
name to both commands:

```sh
ARGS=$(npx test-shards plan --runner nx --target e2e --shard "$SHARD" --total 4 --timings ci/e2e-timings.json)
eval "npx nx run-many -t e2e $ARGS"
```

## Options that matter for Nx

| Option | Use it when |
| --- | --- |
| `--runner nx` | Always: it splits projects and prints `nx run-many` arguments. |
| `--target <name>` | The target is not `test`. Only projects that have it are planned. |
| `--first <a,b>` | A project must start early, for example a slow one whose shard should not also get others. Listed projects go on shard 1 first; the rest are balanced around them. |
| `<project>...` or `--files-from <file>` | You want to split a fixed list of projects instead of asking Nx. |

`--dir`, `--ignore` and file patterns don't apply to projects and are refused with `--runner nx`.

## How the split stays exact

- Shards 1 to N-1 name their projects with `--projects`. Nx matches the names exactly.
- The last shard runs `--exclude` with every project placed on another shard, so a project that the timings don't
  know, or one added since the plan was made, still runs there, once.
- A shard with no project of its own (more shards than projects) prints `--exclude=*`, quoted for the shell: Nx runs
  no task and exits with code 0. A single shard prints nothing, so every project runs.
- Each name is a whole project: names that contain one another (`shop` and `shop-e2e`) are planned as separate
  projects, unlike file paths.
- Dependencies of the target (`dependsOn`, such as `^build`) still run on every shard that needs them. Nx caching keeps
  that cheap when the cache is shared between jobs.

## Timings per project

`test-shards learn --nx` reads the same reports as for test files, then sums the seconds of each file into the Nx
project whose root holds it (the deepest one, if roots nest). Run it from the workspace root:

```sh
npx test-shards learn --nx reports/*.json --previous ci/test-timings.json --output ci/test-timings.json
```

The report paths must be absolute or relative to the workspace root. Vitest's and Jest's JSON reports
(`--reporter=json`, `jest --json`) use absolute paths, so they work as they are; a JUnit report written inside a
project names files relative to that project, so it can't be placed. Give each project its own report file, because
`nx run-many` passes the same arguments to every project. For example, in each project's Vitest config, an absolute
path built from the config file's own location:

```ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    reporters: ['default', 'json'],
    outputFile: { json: fileURLToPath(new URL('../../reports/shop.json', import.meta.url)) },
  },
});
```

Files outside every project root are left out with a warning that names them. If no file in the reports is inside a
project, `learn` fails instead of writing empty timings.

A project that Nx restored from its cache didn't run, so it may write no report. Its earlier timing stays, because
`--previous` keeps every project the new reports don't mention. See [Learn timings](learn-timings.md).

## In GitHub Actions

```yaml
      - id: shard
        uses: masonlab-one/test-shards/npm@npm-v0
        with:
          runner: nx
          shard: ${{ matrix.shard }}
          total: 4
          timings: ci/test-timings.json
      - name: Test
        env:
          ARGS: ${{ steps.shard.outputs.args }}
        run: eval "npx nx run-many -t test $ARGS"
```

The action's `target` and `first` inputs pass `--target` and `--first`. See [GitHub Actions](github-actions.md).

---

<!-- nav -->
- Previous: [Use Angular](angular.md)
- [Documentation home](../README.md)
- Next: [Learn timings](learn-timings.md)
