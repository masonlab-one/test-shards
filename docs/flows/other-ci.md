# Run on other CI systems

_Step 6 of 8 in the [reading order](../README.md#reading-order)._

Every CI below can run N copies of a test job. The tool only needs two numbers per copy: which shard this is (counted
from 1) and how many shards there are. Each example builds once per job, plans its shard, runs it, keeps the test
report, and has a follow-up job that learns fresh timings from all reports.

| CI | How it runs N copies | Shard number | Shard count |
| --- | --- | --- | --- |
| [Azure Pipelines](#azure-pipelines) | `strategy: parallel: N` | `System.JobPositionInPhase` (from 1) | `System.TotalJobsInPhase` |
| [CircleCI](#circleci) | `parallelism: N` | `CIRCLE_NODE_INDEX` (from 0) | `CIRCLE_NODE_TOTAL` |
| [Bitbucket Pipelines](#bitbucket-pipelines) | `parallel:` steps | set per step | set per step |
| [Jenkins](#jenkins) | declarative `matrix` | axis value | fixed |
| [Buildkite](#buildkite) | `parallelism: N` | `BUILDKITE_PARALLEL_JOB` (from 0) | `BUILDKITE_PARALLEL_JOB_COUNT` |
| [TeamCity](#teamcity) | matrix build feature | matrix parameter | fixed |

GitHub Actions and GitLab CI have their own pages: [GitHub Actions](github-actions.md), [GitLab CI](gitlab-ci.md).

All examples use VSTest with a JUnit logger (the `JunitXml.TestLogger` package in the test project) because every CI
here reads JUnit. For xUnit v3 on Microsoft.Testing.Platform, swap the plan and test lines as shown in
[GitLab CI](gitlab-ci.md#gitlab-with-microsofttestingplatform-and-xunit-v3). Paths such as
`tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll` and `ci/test-timings.txt` are placeholders for your own.

## Flow

```mermaid
flowchart LR
    C["CI starts N copies"] --> S["each copy: build, plan shard k of N"]
    S --> T["dotnet test with the filter"]
    T --> R["JUnit report per shard"]
    R --> L["follow-up job: test-shards learn"]
    L --> F["updated timings file"]
```

## Azure Pipelines

`System.JobPositionInPhase` already counts from 1.

```yaml
jobs:
  - job: test
    pool:
      vmImage: ubuntu-latest
    strategy:
      parallel: 4
    steps:
      - task: UseDotNet@2
        inputs:
          version: 10.0.x
      - script: |
          dotnet tool install --tool-path .tools MasonLab.TestShards
          dotnet build -c Release
          FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
            --shard "$(System.JobPositionInPhase)" --total "$(System.TotalJobsInPhase)" --timings ci/test-timings.txt)
          dotnet test --no-build -c Release --filter "$FILTER" \
            --logger "junit;LogFilePath=$(Build.ArtifactStagingDirectory)/reports/{assembly}.xml"
        displayName: Test shard $(System.JobPositionInPhase) of $(System.TotalJobsInPhase)
      - task: PublishTestResults@2
        condition: always()
        inputs:
          testResultsFormat: JUnit
          testResultsFiles: $(Build.ArtifactStagingDirectory)/reports/*.xml
      - publish: $(Build.ArtifactStagingDirectory)/reports
        artifact: reports-$(System.JobPositionInPhase)
        condition: always()

  - job: timings
    dependsOn: test
    condition: always()
    pool:
      vmImage: ubuntu-latest
    steps:
      - download: current
        patterns: reports-*/*.xml
      - script: |
          dotnet tool install --tool-path .tools MasonLab.TestShards
          .tools/test-shards learn $(Pipeline.Workspace)/reports-*/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
      - publish: ci/test-timings.txt
        artifact: test-timings
```

## CircleCI

`CIRCLE_NODE_INDEX` counts from 0, so add one.

```yaml
version: 2.1

jobs:
  test:
    docker:
      - image: mcr.microsoft.com/dotnet/sdk:10.0
    parallelism: 4
    steps:
      - checkout
      - run: dotnet tool install --tool-path .tools MasonLab.TestShards
      - run: dotnet build -c Release
      - run:
          name: Test shard
          command: |
            FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
              --shard "$((CIRCLE_NODE_INDEX + 1))" --total "$CIRCLE_NODE_TOTAL" --timings ci/test-timings.txt)
            dotnet test --no-build -c Release --filter "$FILTER" \
              --logger "junit;LogFilePath=$PWD/reports/{assembly}.xml"
      - store_test_results:
          path: reports
      - persist_to_workspace:
          root: .
          paths: [reports]

  timings:
    docker:
      - image: mcr.microsoft.com/dotnet/sdk:10.0
    steps:
      - checkout
      - attach_workspace:
          at: .
      - run: |
          dotnet tool install --tool-path .tools MasonLab.TestShards
          .tools/test-shards learn reports/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
      - store_artifacts:
          path: ci/test-timings.txt

workflows:
  test:
    jobs:
      - test
      - timings:
          requires: [test]
```

Parallel copies of one job write the same workspace path; give each file a unique name, as `{assembly}` does with one
test project per shard. With several test projects, write to `reports/$CIRCLE_NODE_INDEX/` instead.

## Bitbucket Pipelines

Bitbucket runs a list of steps in parallel but gives them no index, so each step passes its own number to a small
script. Bitbucket picks up JUnit files in any `test-results` folder by itself, and passes artifacts of earlier steps to
later ones, which is how the last step sees every shard's reports.

`ci/test-shard.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
shard=$1 total=$2
dotnet tool install --tool-path .tools MasonLab.TestShards
dotnet build -c Release
filter=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
  --shard "$shard" --total "$total" --timings ci/test-timings.txt)
dotnet test --no-build -c Release --filter "$filter" \
  --logger "junit;LogFilePath=$PWD/test-results/shard-$shard/{assembly}.xml"
```

`bitbucket-pipelines.yml`:

```yaml
image: mcr.microsoft.com/dotnet/sdk:10.0

pipelines:
  default:
    - parallel:
        - step:
            name: Test shard 1
            script: [bash ci/test-shard.sh 1 4]
            artifacts: [test-results/**]
        - step:
            name: Test shard 2
            script: [bash ci/test-shard.sh 2 4]
            artifacts: [test-results/**]
        - step:
            name: Test shard 3
            script: [bash ci/test-shard.sh 3 4]
            artifacts: [test-results/**]
        - step:
            name: Test shard 4
            script: [bash ci/test-shard.sh 4 4]
            artifacts: [test-results/**]
    - step:
        name: Learn timings
        script:
          - dotnet tool install --tool-path .tools MasonLab.TestShards
          - .tools/test-shards learn test-results/*/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
        artifacts: [ci/test-timings.txt]
```

## Jenkins

A declarative `matrix` runs one cell per shard. `stash` hands each report to the timings stage.

```groovy
pipeline {
  agent none
  stages {
    stage('Test') {
      matrix {
        agent { docker { image 'mcr.microsoft.com/dotnet/sdk:10.0' } }
        axes {
          axis {
            name 'SHARD'
            values '1', '2', '3', '4'
          }
        }
        stages {
          stage('Shard') {
            steps {
              sh '''
                dotnet tool install --tool-path .tools MasonLab.TestShards
                dotnet build -c Release
                FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
                  --shard "$SHARD" --total 4 --timings ci/test-timings.txt)
                dotnet test --no-build -c Release --filter "$FILTER" \
                  --logger "junit;LogFilePath=$WORKSPACE/reports/shard-$SHARD/{assembly}.xml"
              '''
            }
            post {
              always {
                junit "reports/shard-${SHARD}/*.xml"
                stash name: "reports-${SHARD}", includes: "reports/shard-${SHARD}/*.xml"
              }
            }
          }
        }
      }
    }
    stage('Timings') {
      agent { docker { image 'mcr.microsoft.com/dotnet/sdk:10.0' } }
      steps {
        script {
          ['1', '2', '3', '4'].each { unstash "reports-${it}" }
        }
        sh '''
          dotnet tool install --tool-path .tools MasonLab.TestShards
          .tools/test-shards learn reports/*/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
        '''
        archiveArtifacts artifacts: 'ci/test-timings.txt'
      }
    }
  }
}
```

## Buildkite

`BUILDKITE_PARALLEL_JOB` counts from 0, so add one.

```yaml
steps:
  - label: ":dotnet: Test shard %n"
    key: test
    parallelism: 4
    plugins:
      - docker#v5.12.0:
          image: mcr.microsoft.com/dotnet/sdk:10.0
          propagate-environment: true
    command: |
      dotnet tool install --tool-path .tools MasonLab.TestShards
      dotnet build -c Release
      FILTER=$(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
        --shard "$((BUILDKITE_PARALLEL_JOB + 1))" --total "$BUILDKITE_PARALLEL_JOB_COUNT" --timings ci/test-timings.txt)
      dotnet test --no-build -c Release --filter "$FILTER" \
        --logger "junit;LogFilePath=$PWD/reports/shard-$BUILDKITE_PARALLEL_JOB/{assembly}.xml"
    artifact_paths: "reports/**/*.xml"

  - wait: ~
    continue_on_failure: true

  - label: ":stopwatch: Learn timings"
    plugins:
      - docker#v5.12.0:
          image: mcr.microsoft.com/dotnet/sdk:10.0
          propagate-environment: true
    command: |
      buildkite-agent artifact download "reports/**/*.xml" .
      dotnet tool install --tool-path .tools MasonLab.TestShards
      .tools/test-shards learn reports/*/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt
    artifact_paths: "ci/test-timings.txt"
```

The docker plugin needs `buildkite-agent` mounted for the artifact download (it is by default on hosted agents); if it
is not, run the timings step without the plugin on an agent that has the .NET SDK.

## TeamCity

The matrix build feature (TeamCity 2023.11 and later) starts one build per value of a parameter. Turn on "Group
artifacts from matrix builds in separate directories" so the reports of each shard stay apart.

```kotlin
import jetbrains.buildServer.configs.kotlin.*
import jetbrains.buildServer.configs.kotlin.buildFeatures.xmlReport
import jetbrains.buildServer.configs.kotlin.buildFeatures.XmlReport
import jetbrains.buildServer.configs.kotlin.buildSteps.script
import jetbrains.buildServer.configs.kotlin.matrix

object Test : BuildType({
    name = "Test"
    artifactRules = "reports => reports"

    steps {
        script {
            name = "Test shard %Shard% of 4"
            dockerImage = "mcr.microsoft.com/dotnet/sdk:10.0"
            scriptContent = """
                dotnet tool install --tool-path .tools MasonLab.TestShards
                dotnet build -c Release
                FILTER=${'$'}(.tools/test-shards plan tests/Shop.Tests/bin/Release/net10.0/Shop.Tests.dll \
                  --shard "%Shard%" --total 4 --timings ci/test-timings.txt)
                dotnet test --no-build -c Release --filter "${'$'}FILTER" \
                  --logger "junit;LogFilePath=reports/{assembly}.xml"
            """.trimIndent()
        }
    }

    features {
        matrix {
            param("Shard", listOf(value("1"), value("2"), value("3"), value("4")))
        }
        xmlReport {
            reportType = XmlReport.XmlReportType.JUNIT
            rules = "reports/*.xml"
        }
    }
})
```

A downstream build with an artifact dependency on `Test` receives `Shard=1/reports/*.xml` and so on, and runs
`test-shards learn Shard=*/reports/*.xml --previous ci/test-timings.txt -o ci/test-timings.txt`. TeamCity's own
"parallel tests" feature also splits suites; use one or the other, not both.

## Keeping timings in the repository

Each example leaves the new timings file as an artifact. To use it on the next run, commit it back (a scheduled job
that opens a pull request is the usual way), or have the test job download the latest artifact instead of reading the
committed file. The tool works without timings too: unknown classes get the fallback weight, and the last shard runs
whatever the plan missed, so stale timings make shards uneven but never skip a test.

---

<!-- nav -->
- Previous: [Run on GitLab CI](gitlab-ci.md)
- [Documentation home](../README.md)
- Next: [Reference](../reference.md)
