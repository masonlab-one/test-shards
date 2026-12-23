<p align="center"><img src="https://raw.githubusercontent.com/masonlab-one/test-shards/main/assets/logo.png" alt="MasonLab" width="96"></p>

# MasonLab Test Shards

[![CI](https://github.com/masonlab-one/test-shards/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/masonlab-one/test-shards/actions/workflows/ci.yml)
[![NuGet](https://img.shields.io/nuget/vpre/MasonLab.TestShards?label=NuGet)](https://www.nuget.org/packages/MasonLab.TestShards)
[![npm](https://img.shields.io/npm/v/@masonlab/test-shards?label=npm)](https://www.npmjs.com/package/@masonlab/test-shards)
[![.NET](https://img.shields.io/badge/.NET-10.0%20%7C%2011.0-512BD4)](https://dotnet.microsoft.com/)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](https://github.com/masonlab-one/test-shards#licence)
[![Docs](https://img.shields.io/badge/docs-docs.masonlab.one-2563EB)](https://docs.masonlab.one/packages/test-shards/)

Split a test suite across parallel CI jobs **by how long each part took last time**, and get the filter for each job.
Two packages share the planner's rules (longest first by seconds, a catch-all last shard, plans every job computes on
its own):

| Package | For | Splits by | Get it |
| --- | --- | --- | --- |
| **MasonLab.TestShards** | .NET: xUnit, MSTest, NUnit on VSTest or Microsoft.Testing.Platform | Test class | `dotnet tool install MasonLab.TestShards` |
| [**@masonlab/test-shards**](https://github.com/masonlab-one/test-shards/tree/main/npm#readme) | JavaScript and TypeScript: Vitest, Jest, Playwright, Angular `ng test`; Nx `run-many` | Test file (Nx: project) | `npm install -D @masonlab/test-shards` |

Each comes with a GitHub Action and ready-made pipelines for other CI systems. The rest of this page is about the .NET
tool; the npm package has [its own README](https://github.com/masonlab-one/test-shards/tree/main/npm#readme).

## .NET

A `dotnet` tool plus a GitHub Action, with ready-made pipelines for GitLab CI, Azure Pipelines, CircleCI, Bitbucket
Pipelines, Jenkins, Buildkite and TeamCity.

```text
$ test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll --shard 2 --total 4 --timings ci/test-timings.txt
FullyQualifiedName~Shop.Tests.CheckoutTests.|FullyQualifiedName~Shop.Tests.SearchTests.
```

- **Balanced by time, not by count.** Longest-first assignment over seconds per class, learned from the JUnit, TRX or
  xUnit XML reports your jobs already write. A class with no timing yet gets an estimate from its number of tests.
- **xUnit collection aware.** Classes in one `[Collection]` run one after another, so a slow collection is spread over
  the shards instead of piling up on one; `--keep-collections` keeps each collection on one shard instead.
  `[assembly: CollectionBehavior(DisableTestParallelization = true)]` is understood too.
- **Nothing skipped, nothing twice.** Shards 1 to N-1 run their own classes; the last shard runs *everything the others
  don't*, so a test class added since the timings were made still runs, exactly once.
- **No test run to plan.** Test classes are read from the built assembly's metadata: no test host, no
  `--list-tests`, any target framework.
- **Both test platforms.** Prints a VSTest `dotnet test --filter` expression or xUnit v3 `--filter-class` /
  `--filter-not-class` arguments for Microsoft.Testing.Platform.
- **Deterministic.** Every job computes the same plan from the same inputs, independently, with no coordinator.

## Why another splitter

| | Splits by | xUnit collections | Runs in |
| --- | --- | --- | --- |
| **MasonLab.TestShards** | Seconds per class from your own reports | Spread or kept together | Any CI (GitHub Action included) |
| [Meziantou.ShardedTest](https://www.nuget.org/packages/Meziantou.ShardedTest) | Number of tests | Not considered | Any CI |
| [CircleCI test splitting](https://circleci.com/docs/parallelism-faster-jobs/) | Timings | Not considered | CircleCI only |
| [Knapsack Pro](https://knapsackpro.com/) | Timings (hosted service) | Not considered | Any CI, paid |

(As of December 2026.)

## Install

```sh
dotnet tool install --global MasonLab.TestShards
```

The tool runs on .NET 10 or later.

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
      - name: Test
        env:
          FILTER: ${{ steps.shard.outputs.vstest-filter }}
        run: dotnet test --no-build -c Release --filter "$FILTER" --logger trx --results-directory reports
```

On Microsoft.Testing.Platform with xUnit v3, pass `${{ steps.shard.outputs.xunit-args }}` instead (unquoted, through
an environment variable). The [GitHub Actions guide](https://docs.masonlab.one/packages/test-shards/flows/github-actions/)
covers both, and a job that refreshes the timings from the shards' reports.

## GitLab CI

```yaml
test:
  parallel: 4
  script:
    - dotnet tool install --tool-path .tools MasonLab.TestShards
    - dotnet build -c Release
    - FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll
        --shard "$CI_NODE_INDEX" --total "$CI_NODE_TOTAL" --timings ci/test-timings.txt)
    # JUnit output needs the JunitXml.TestLogger package in the test project; GitLab shows JUnit reports.
    - dotnet test --no-build -c Release --filter "$FILTER" --logger "junit;LogFilePath=reports/{assembly}.xml"
  artifacts:
    when: always
    reports:
      junit: reports/*.xml
```

## Other CI systems

Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins, Buildkite and TeamCity each have a complete example
(split, run, keep reports, learn timings) in
[Other CI systems](https://github.com/masonlab-one/test-shards/blob/main/docs/flows/other-ci.md).

## Timings

```sh
test-shards learn reports/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
```

```text
51.4 Shop.Tests.Checkout.PaymentTests
41.3 Shop.Tests.Search.IndexTests
0.25 Shop.Tests.Money.RoundingTests
```

Commit the file and refresh it now and then; stale timings only make the shards less even, never wrong.

## See the plan

Every class with its shard, seconds and collection (an example):

```text
$ test-shards plan Shop.Tests.dll --shard 1 --total 3 --timings ci/test-timings.txt --format list
1 51.4 - Shop.Tests.Checkout.PaymentTests
2 41.3 - Shop.Tests.Search.IndexTests
3 12.0 Database Shop.Tests.Orders.CheckoutTests
...
# shard 1: 61.9 s, 14 classes
# shard 2: 60.2 s, 17 classes
# shard 3: 60.8 s, 21 classes (catch-all)
```

## Documentation

Full guide, from install to every option, for both packages: **<https://docs.masonlab.one/packages/test-shards/>**
(source in [docs/](https://github.com/masonlab-one/test-shards/tree/main/docs)).

## Licence

Licensed under either of [MIT](https://github.com/masonlab-one/test-shards/blob/main/LICENSE-MIT) or
[Apache-2.0](https://github.com/masonlab-one/test-shards/blob/main/LICENSE-APACHE), at your option.
