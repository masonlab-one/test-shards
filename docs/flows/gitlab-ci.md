# Run on GitLab CI

_Step 5 of 8 in the [reading order](../README.md#reading-order)._

Any CI that runs N copies of a job and gives each its number can use the tool directly. On GitLab, `parallel: N` sets
`CI_NODE_INDEX` (from 1) and `CI_NODE_TOTAL`.

## Flow

```mermaid
flowchart LR
    P["parallel: 4"] --> J1["job 1/4"]
    P --> J2["job 2/4"]
    P --> J3["job 3/4"]
    P --> J4["job 4/4 runs the rest"]
    J1 --> R["JUnit reports"]
    J2 --> R
    J3 --> R
    J4 --> R
    R --> L["test-shards learn"]
```

## GitLab with VSTest

```yaml
test:
  image: mcr.microsoft.com/dotnet/sdk:10.0
  parallel: 4
  script:
    - dotnet tool install --tool-path .tools MasonLab.TestShards
    - dotnet build -c Release
    - FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll
        --shard "$CI_NODE_INDEX" --total "$CI_NODE_TOTAL" --timings ci/test-timings.txt)
    - dotnet test --no-build -c Release --filter "$FILTER" --logger "junit;LogFilePath=$CI_PROJECT_DIR/reports/{assembly}.xml"
  artifacts:
    when: always
    paths: [reports/]
    reports:
      junit: reports/*.xml
```

The JUnit logger comes from the `JunitXml.TestLogger` package in the test project. GitLab shows JUnit reports in merge
requests, and the same files feed `test-shards learn`.

## GitLab with Microsoft.Testing.Platform and xUnit v3

```yaml
    - ARGS=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll
        --shard "$CI_NODE_INDEX" --total "$CI_NODE_TOTAL" --timings ci/test-timings.txt --format xunit)
    - dotnet test --no-build -c Release $ARGS --report-xunit-junit --results-directory reports
```

## Refresh the timings

A job in a later stage gets every shard's artifacts:

```yaml
timings:
  stage: report
  image: mcr.microsoft.com/dotnet/sdk:10.0
  needs: [test]
  script:
    - dotnet tool install --tool-path .tools MasonLab.TestShards
    - .tools/test-shards learn reports/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
  artifacts:
    paths: [ci/test-timings.txt]
```

## Other CI

Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins, Buildkite and TeamCity: see [Other CI systems](other-ci.md).

---

<!-- nav -->
- Previous: [Run on GitHub Actions](github-actions.md)
- [Documentation home](../README.md)
- Next: [Run on other CI systems](other-ci.md)
