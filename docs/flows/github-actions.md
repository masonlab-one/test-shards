# Run on GitHub Actions

_Step 4 of 8 in the [reading order](../README.md#reading-order)._

The action `masonlab-one/test-shards` installs the tool, prints the plan in a collapsed log group and sets the filter
as step outputs. It is a composite action that runs on Linux, macOS and Windows runners with .NET 10 or later.

## Flow

```mermaid
sequenceDiagram
    participant M as Matrix job (shard k of N)
    participant A as test-shards action
    participant T as dotnet test
    M->>M: checkout, setup-dotnet, dotnet build
    M->>A: assemblies, shard k, total N, timings
    A->>A: dotnet tool update MasonLab.TestShards
    A->>A: test-shards plan (log group shows the whole plan)
    A-->>M: vstest-filter, xunit-args, classes, seconds, catch-all
    M->>T: dotnet test with the filter
    T-->>M: report uploaded as an artifact
```

## VSTest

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
      - uses: actions/setup-dotnet@v6
        with:
          dotnet-version: 10.0.x
      - run: dotnet build -c Release
      - id: shard
        uses: masonlab-one/test-shards@v0
        with:
          assemblies: tests/**/bin/Release/net10.0/*.Tests.dll
          shard: ${{ matrix.shard }}
          total: 4
          timings: .github/test-timings.txt
      - name: Test (${{ steps.shard.outputs.classes }} classes, about ${{ steps.shard.outputs.seconds }} s)
        env:
          FILTER: ${{ steps.shard.outputs.vstest-filter }}
        run: dotnet test --no-build -c Release --filter "$FILTER" --logger trx --results-directory reports
      - uses: actions/upload-artifact@v7
        if: always()
        with:
          name: reports-${{ matrix.shard }}
          path: reports/*.trx
```

## Microsoft.Testing.Platform with xUnit v3

With `"test": { "runner": "Microsoft.Testing.Platform" }` in `global.json`, `dotnet test` takes the xUnit v3 class
filters directly. Pass the output unquoted, so each class name is its own argument:

```yaml
      - name: Test
        env:
          XUNIT_ARGS: ${{ steps.shard.outputs.xunit-args }}
        run: dotnet test --no-build -c Release $XUNIT_ARGS --report-xunit-junit --results-directory reports
```

Running the test executable directly works the same way: `./Shop.Tests $XUNIT_ARGS`.

## Refresh the timings

Add a job after the matrix that learns from all shards' reports and uploads the file, or opens a pull request with it:

```yaml
  timings:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-dotnet@v6
        with:
          dotnet-version: 10.0.x
      - uses: actions/download-artifact@v8
        with:
          pattern: reports-*
          merge-multiple: true
          path: reports
      - run: |
          dotnet tool install --tool-path .tools MasonLab.TestShards
          .tools/test-shards learn reports/*.trx --previous .github/test-timings.txt -o .github/test-timings.txt
      - uses: actions/upload-artifact@v7
        with:
          name: test-timings
          path: .github/test-timings.txt
```

## Inputs and outputs

See the [Reference](../reference.md#github-action). Pin a tool version with `version:` for repeatable builds.

## Failure modes

- **`No file matches '...'`:** the glob found nothing; build before the action, and check the configuration and
  framework folders in the path.
- **Timings file missing:** a warning, and every class is estimated from its number of tests.
- **The tool can't run:** the runner needs a .NET 10 or later runtime; add `actions/setup-dotnet`.

---

<!-- nav -->
- Previous: [Learn timings](learn-timings.md)
- [Documentation home](../README.md)
- Next: [Run on GitLab CI](gitlab-ci.md)
