# MasonLab Test Shards documentation

How the tools split a test suite over parallel CI jobs, from first install to every option. Two packages, one set of
rules:

- **.NET** (`MasonLab.TestShards`, a `dotnet` tool): splits test classes. Start at
  [Getting started](getting-started.md); the [.NET reading order](#reading-order) follows.
- **JavaScript and TypeScript** (`@masonlab/test-shards` on npm, for Vitest, Jest, Playwright and Angular's `ng test`): splits test files.
  Start at [Getting started with npm](npm/getting-started.md); the [npm reading order](#npm-package-reading-order)
  follows.

The project [README](https://github.com/masonlab-one/test-shards#readme) has the short pitch and quick examples.

## Reading order

New to the tool? Read [Getting started](getting-started.md) first. It walks the whole journey and links each step to
its flow page; every page ends with links to the previous and next page in this order.

| Step | Page | What it covers |
| --- | --- | --- |
| 1 | [Getting started](getting-started.md) | Start here: install to a sharded CI run, one step at a time. |
| 2 | [Plan a shard](flows/plan-a-shard.md) | How classes are found, weighed, placed on shards and turned into filters. |
| 3 | [Learn timings](flows/learn-timings.md) | Seconds per class from JUnit, TRX and xUnit XML reports, and keeping them fresh. |
| 4 | [Run on GitHub Actions](flows/github-actions.md) | The action, a matrix, both test platforms, and a job that refreshes timings. |
| 5 | [Run on GitLab CI](flows/gitlab-ci.md) | `parallel:` with `CI_NODE_INDEX` and `CI_NODE_TOTAL`, and a timings job. |
| 6 | [Run on other CI systems](flows/other-ci.md) | Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins, Buildkite and TeamCity. |
| 7 | [Reference](reference.md) | Every command, option, output format, file format, action input and output, and exit code. |
| 8 | [Troubleshooting and FAQ](troubleshooting.md) | Fixes for the problems people hit first, and answers to common questions. |

## npm package reading order

New to the npm package? Read [Getting started](npm/getting-started.md) first; every page ends with links to the
previous and next page in this order.

| Step | Page | What it covers |
| --- | --- | --- |
| 1 | [Getting started](npm/getting-started.md) | Start here: install to a sharded CI run, one step at a time. |
| 2 | [Use Vitest](npm/vitest.md) | File filters, `--exclude` on the last shard, reporters for timings. |
| 3 | [Use Jest](npm/jest.md) | Path expressions, where to put them, `jest-junit` file names. |
| 4 | [Use Playwright](npm/playwright.md) | `playwrightShard()` in the config, or arguments on the command line; projects. |
| 5 | [Use Angular](npm/angular.md) | `ng test` with `--include` and `--exclude`, escaped globs, one project at a time. |
| 6 | [Use Nx](npm/nx.md) | Split Nx projects for `nx run-many`, `--first`, and timings per project. |
| 7 | [Learn timings](npm/learn-timings.md) | Seconds per file from JUnit and JSON reports, and keeping them fresh. |
| 8 | [Run on GitHub Actions with npm](npm/github-actions.md) | The npm action, a matrix, and a job that refreshes timings. |
| 9 | [Run on other CI systems with npm](npm/other-ci.md) | GitLab CI, CircleCI, Azure Pipelines, Bitbucket, Buildkite, Jenkins, TeamCity. |
| 10 | [Reference](npm/reference.md) | How the plan is made, every option, format, API export, action input and output. |

## Terms

- **Shard:** one of the N parallel jobs. Shards are numbered from 1.
- **Catch-all shard:** the last shard. It runs every test the other shards don't, so tests the plan never saw still run.
- **Item:** what the planner places: one test class (or, for npm, one test file), or several that must stay on one
  shard.
- **Group:** the xUnit collection a class belongs to. Classes in one group run one after another inside a job.
- **Timings:** seconds per test class (.NET) or test file (npm) from earlier runs.
- **VSTest / Microsoft.Testing.Platform (MTP):** the two ways `dotnet test` runs tests. They take different filters.
