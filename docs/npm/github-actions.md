# Run on GitHub Actions with npm

_Step 8 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

The action `masonlab-one/test-shards/npm` runs `test-shards plan` with `npx`, prints the plan in a collapsed log group
and sets the runner arguments as step outputs. It is a composite action that runs on Linux, macOS and Windows runners
with Node.js 22.17 or later.

## Flow

```mermaid
sequenceDiagram
    participant M as Matrix job (shard k of N)
    participant A as test-shards npm action
    participant T as Test runner
    M->>M: checkout, setup-node, npm ci
    M->>A: runner, shard k, total N, timings
    A->>A: npx @masonlab/test-shards plan (log group shows the whole plan)
    A-->>M: args, files, count, seconds, catch-all
    M->>T: eval "npx vitest run $ARGS"
    T-->>M: report uploaded as an artifact
```

## Vitest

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
          cache: npm
      - run: npm ci
      - id: shard
        uses: masonlab-one/test-shards/npm@npm-v0
        with:
          shard: ${{ matrix.shard }}
          total: 4
          timings: ci/test-timings.json
      - name: Test (${{ steps.shard.outputs.count }} files, about ${{ steps.shard.outputs.seconds }} s)
        env:
          ARGS: ${{ steps.shard.outputs.args }}
        run: eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/shard-${{ matrix.shard }}.xml $ARGS"
      - uses: actions/upload-artifact@v7
        if: always()
        with:
          name: reports-${{ matrix.shard }}
          path: reports/*.xml
```

Pass the output through an environment variable and `eval` it, never with `${{ }}` inside the script: the output is
quoted for bash, and `eval` keeps each path in one piece.

## Jest, Playwright and Angular

Set `runner:` and change the test step:

```yaml
      - id: shard
        uses: masonlab-one/test-shards/npm@npm-v0
        with:
          runner: jest
          shard: ${{ matrix.shard }}
          total: 4
          timings: ci/test-timings.json
      - name: Test
        env:
          ARGS: ${{ steps.shard.outputs.args }}
          JEST_JUNIT_OUTPUT_FILE: reports/shard-${{ matrix.shard }}.xml
          JEST_JUNIT_ADD_FILE_ATTRIBUTE: 'true'
        run: eval "npx jest $ARGS --ci --reporters=default --reporters=jest-junit"
```

For Playwright, `runner: playwright` and `dir: e2e` (your `testDir`), then
`eval "npx playwright test $ARGS --reporter=junit"`; or skip the action and use `playwrightShard()` in the config with
`SHARD: ${{ matrix.shard }}` and `SHARDS: 4` in the step's `env` ([Playwright](playwright.md#in-the-config)).

For Angular's `ng test`, `runner: angular` and `dir: src` (the project's `sourceRoot`):

```yaml
      - name: Test
        env:
          ARGS: ${{ steps.shard.outputs.args }}
        run: >-
          eval "npx ng test --watch=false --reporters=default --reporters=junit
          --output-file=reports/shard-${{ matrix.shard }}.xml $ARGS"
```

An empty shard writes no report ([Angular](angular.md#how-the-filters-stay-exact)).

For an Nx workspace, `runner: nx` splits projects instead of files; `target` and `first` pass `--target` and
`--first`:

```yaml
      - id: shard
        uses: masonlab-one/test-shards/npm@npm-v0
        with:
          runner: nx
          target: test
          shard: ${{ matrix.shard }}
          total: 4
          timings: ci/test-timings.json
      - name: Test
        env:
          ARGS: ${{ steps.shard.outputs.args }}
        run: eval "npx nx run-many -t test $ARGS"
```

Learn its timings with `test-shards learn --nx` ([Nx](nx.md#timings-per-project)).

## Without the action

The action only saves a few lines; `npx` does the same in any step:

```yaml
      - name: Test
        run: |
          ARGS=$(npx --yes @masonlab/test-shards plan --shard ${{ matrix.shard }} --total 4 --timings ci/test-timings.json)
          eval "npx vitest run $ARGS"
```

## Refresh the timings

Add a job after the matrix that learns from all shards' reports and uploads the file, or opens a pull request with it:

```yaml
  timings:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - uses: actions/download-artifact@v8
        with:
          pattern: reports-*
          merge-multiple: true
          path: reports
      - run: npx --yes @masonlab/test-shards learn reports/*.xml --previous ci/test-timings.json -o ci/test-timings.json
      - uses: actions/upload-artifact@v7
        with:
          name: test-timings
          path: ci/test-timings.json
```

## Inputs and outputs

See the [Reference](reference.md#github-action). Pin a package version with `version:` for repeatable builds; the
action's own tag `npm-v0` moves with each 0.x release.

## Failure modes

- **`No test file matches ...`:** the patterns found nothing in `working-directory`; check `dir`, `patterns` and the
  checkout.
- **Timings file missing:** a warning, and every file gets the same estimate.
- **Every shard runs everything:** the arguments were not passed (check the `env:` name), or `total` is 1.

---

<!-- nav -->
- Previous: [Learn timings](learn-timings.md)
- [Documentation home](../README.md)
- Next: [Run on other CI systems with npm](other-ci.md)
