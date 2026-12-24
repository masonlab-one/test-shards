# Run on other CI systems with npm

_Step 9 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Every CI below can run N copies of a test job. The tool only needs two numbers per copy: which shard this is (counted
from 1) and how many shards there are. Each example plans its shard, runs it with a JUnit report, and keeps the report
for a follow-up job that runs `test-shards learn`. The examples use Vitest; for Jest, Playwright or Angular swap the
plan and test lines as on their pages ([Jest](jest.md), [Playwright](playwright.md), [Angular](angular.md)).

| CI | How it runs N copies | Shard number | Shard count |
| --- | --- | --- | --- |
| [GitLab CI](#gitlab-ci) | `parallel: N` | `CI_NODE_INDEX` (from 1) | `CI_NODE_TOTAL` |
| [CircleCI](#circleci) | `parallelism: N` | `CIRCLE_NODE_INDEX` (from 0) | `CIRCLE_NODE_TOTAL` |
| [Azure Pipelines](#azure-pipelines) | `strategy: parallel: N` | `System.JobPositionInPhase` (from 1) | `System.TotalJobsInPhase` |
| [Bitbucket Pipelines](#bitbucket-pipelines) | `parallel:` steps | set per step | set per step |
| [Buildkite](#buildkite) | `parallelism: N` | `BUILDKITE_PARALLEL_JOB` (from 0) | `BUILDKITE_PARALLEL_JOB_COUNT` |
| Jenkins, TeamCity | a matrix | the axis value | fixed |

## Flow

```mermaid
flowchart LR
    C["CI starts N copies"] --> S["each copy: npm ci, plan shard k of N"]
    S --> T["the runner with the shard's arguments"]
    T --> R["JUnit report per shard"]
    R --> L["follow-up job: test-shards learn"]
    L --> F["updated timings file"]
```

## GitLab CI

```yaml
test:
  image: node:24
  parallel: 4
  script:
    - npm ci
    - ARGS=$(npx test-shards plan --shard "$CI_NODE_INDEX" --total "$CI_NODE_TOTAL" --timings ci/test-timings.json)
    - eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
  artifacts:
    when: always
    paths: [reports/]
    reports:
      junit: reports/*.xml

timings:
  image: node:24
  needs: [test]
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
  script:
    - npx --yes @masonlab/test-shards learn reports/*.xml --previous ci/test-timings.json -o ci/test-timings.json
  artifacts:
    paths: [ci/test-timings.json]
```

## CircleCI

CircleCI counts from 0, so add one:

```yaml
jobs:
  test:
    docker:
      - image: cimg/node:24.0
    parallelism: 4
    steps:
      - checkout
      - run: npm ci
      - run: |
          ARGS=$(npx test-shards plan --shard $((CIRCLE_NODE_INDEX + 1)) --total "$CIRCLE_NODE_TOTAL" --timings ci/test-timings.json)
          eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
      - store_test_results:
          path: reports
      - store_artifacts:
          path: reports
```

## Azure Pipelines

```yaml
jobs:
  - job: test
    strategy:
      parallel: 4
    pool:
      vmImage: ubuntu-latest
    steps:
      - task: UseNode@1
        inputs:
          version: 24.x
      - script: npm ci
      - script: |
          ARGS=$(npx test-shards plan --shard "$(System.JobPositionInPhase)" --total "$(System.TotalJobsInPhase)" --timings ci/test-timings.json)
          eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
      - task: PublishTestResults@2
        condition: always()
        inputs:
          testResultsFormat: JUnit
          testResultsFiles: reports/*.xml
```

## Bitbucket Pipelines

Bitbucket runs the parallel steps you list; give each its number:

```yaml
pipelines:
  default:
    - parallel:
        - step:
            name: shard 1
            image: node:24
            script:
              - npm ci
              - ARGS=$(npx test-shards plan --shard 1 --total 3 --timings ci/test-timings.json)
              - eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=test-results/vitest.xml $ARGS"
        - step:
            name: shard 2
            image: node:24
            script:
              - npm ci
              - ARGS=$(npx test-shards plan --shard 2 --total 3 --timings ci/test-timings.json)
              - eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=test-results/vitest.xml $ARGS"
        - step:
            name: shard 3
            image: node:24
            script:
              - npm ci
              - ARGS=$(npx test-shards plan --shard 3 --total 3 --timings ci/test-timings.json)
              - eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=test-results/vitest.xml $ARGS"
```

Bitbucket picks up JUnit files under `test-results/` by itself.

## Buildkite

Buildkite counts from 0:

```yaml
steps:
  - label: ":vitest: shard %n"
    parallelism: 4
    command: |
      npm ci
      ARGS=$(npx test-shards plan --shard $((BUILDKITE_PARALLEL_JOB + 1)) --total "$BUILDKITE_PARALLEL_JOB_COUNT" --timings ci/test-timings.json)
      eval "npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/vitest.xml $ARGS"
    artifact_paths: reports/*.xml
```

## Jenkins and TeamCity

Use a matrix with a `SHARD` axis of `1` to `4` and the two lines from GitLab with `--shard "$SHARD" --total 4`. Keep
each shard's JUnit report (Jenkins: `junit 'reports/*.xml'`; TeamCity: the XML report processing feature) and run
`learn` on all of them in a follow-up step.

---

<!-- nav -->
- Previous: [Run on GitHub Actions with npm](github-actions.md)
- [Documentation home](../README.md)
- Next: [Reference](reference.md)
