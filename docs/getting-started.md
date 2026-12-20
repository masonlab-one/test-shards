# Getting started

_Step 1 of 8 in the [reading order](README.md#reading-order)._

Start here. This page takes a test suite from one CI job to four balanced ones, and links each step to the page that
explains it in depth.

## Requirements

- .NET 10 or later to run the tool. The test projects it reads may target any .NET version.
- Test classes written with xUnit (v2 or v3), MSTest or NUnit. Collection handling is xUnit's; the filters work for
  all three on VSTest, and for xUnit v3 on Microsoft.Testing.Platform.
- A CI that runs N copies of a job and tells each its number: a GitHub Actions matrix, GitLab `parallel:`, or your own.

## The journey

```mermaid
flowchart LR
    S1["1. Install"] --> S2["2. Look at a plan"]
    S2 --> S3["3. Run one shard"]
    S3 --> S4["4. Shard in CI"]
    S4 --> S5["5. Learn timings"]
    S5 --> S4
```

## 1. Install

```sh
dotnet tool install --global MasonLab.TestShards
```

In CI, `--tool-path .tools` keeps it inside the job.

## 2. Look at a plan

Build the tests, then ask for the plan of four shards:

```sh
dotnet build -c Release
test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll --shard 1 --total 4 --format list
```

Each line is `shard seconds group class`. With no timings yet, every class is estimated at half a second per test
(marked `*`). Details: [Plan a shard](flows/plan-a-shard.md).

## 3. Run one shard

VSTest (the default `dotnet test`):

```sh
FILTER=$(test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll --shard 1 --total 4)
dotnet test --no-build -c Release --filter "$FILTER"
```

Microsoft.Testing.Platform with xUnit v3:

```sh
ARGS=$(test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll --shard 1 --total 4 --format xunit)
dotnet test --no-build -c Release $ARGS
```

## 4. Shard in CI

On GitHub, the action does the install and plan and hands back the filter:
[GitHub Actions](flows/github-actions.md). On GitLab, `parallel: 4` and the two lines above with `$CI_NODE_INDEX` and
`$CI_NODE_TOTAL`: [GitLab CI](flows/gitlab-ci.md). Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins,
Buildkite and TeamCity: [Other CI systems](flows/other-ci.md).

## 5. Learn timings

Have each shard keep its test report, then turn them into a timings file and commit it:

```sh
test-shards learn reports/*.trx -o ci/test-timings.txt
```

Pass `--timings ci/test-timings.txt` to `plan` from then on. Details: [Learn timings](flows/learn-timings.md).

---

<!-- nav -->
- [Documentation home](README.md)
- Next: [Plan a shard](flows/plan-a-shard.md)
