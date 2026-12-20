# Contributing

Thanks for helping. A few rules keep the tool small and dependable:

1. **Small on purpose.** The tool plans shards and prints filters; it doesn't run tests or talk to services. Open an
   issue before adding a feature.
2. **Deterministic.** Every CI job computes its plan on its own, so the plan may depend only on the inputs: no hash
   order, file system order, clock or culture.
3. **Never skip, never repeat.** Any change to planning or filters must keep "every test runs on exactly one shard".
   The end-to-end tests build `tests/fixtures/ShardSample` and check it through Microsoft.Testing.Platform and VSTest.
4. **Tests first.** Every behaviour change comes with a test in `tests/`, run on every target framework. Output and
   error messages are part of the behaviour: tests pin their exact text.
5. **Changelog.** Add a line under `[Unreleased]` in `CHANGELOG.md`.

No contributor licence agreement is needed: contributions are accepted under the project's MIT OR Apache-2.0 licence.

## Reporting security issues

See [SECURITY.md](https://github.com/masonlab-one/test-shards/blob/main/SECURITY.md). Please don't open a public
issue.

## Build and test

You need the .NET 11 SDK (it builds the .NET 10 target too) and the .NET 10 runtime. The end-to-end tests restore
xUnit packages from nuget.org.

```sh
dotnet test
dotnet format --verify-no-changes
dotnet pack src/MasonLab.TestShards -c Release -o artifacts
```

The build treats warnings as errors. Every file in `src/` holds one type, named like the file (a test checks it).

## Releasing (maintainers)

The release flow, with the checks each step runs, is in
[RELEASING.md](https://github.com/masonlab-one/test-shards/blob/main/RELEASING.md).
