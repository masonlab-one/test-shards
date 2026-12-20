# MasonLab.TestShards documentation

How the tool splits a .NET test suite over parallel CI jobs, from first install to every option. New here? Go to
[Getting started](getting-started.md). The project [README](https://github.com/masonlab-one/test-shards#readme) has the
short pitch and quick examples.

## Reading order

New to the tool? Read [Getting started](getting-started.md) first. It walks the whole journey and links each step to
its flow page; every page ends with links to the previous and next page in this order.

| Step | Page | What it covers |
| --- | --- | --- |
| 1 | [Getting started](getting-started.md) | Start here: install to a sharded CI run, one step at a time. |
| 2 | [Plan a shard](flows/plan-a-shard.md) | How classes are found, weighed, placed on shards and turned into filters. |
| 3 | [Learn timings](flows/learn-timings.md) | Seconds per class from JUnit, TRX and xUnit XML reports, and keeping them fresh. |
| 4 | [GitHub Actions](flows/github-actions.md) | The action, a matrix, both test platforms, and a job that refreshes timings. |
| 5 | [GitLab CI](flows/gitlab-ci.md) | `parallel:` with `CI_NODE_INDEX` and `CI_NODE_TOTAL`, and a timings job. |
| 6 | [Other CI systems](flows/other-ci.md) | Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins, Buildkite and TeamCity. |
| 7 | [Reference](reference.md) | Every command, option, output format, file format, action input and output, and exit code. |
| 8 | [Troubleshooting and FAQ](troubleshooting.md) | Fixes for the problems people hit first, and answers to common questions. |

## Terms

- **Shard:** one of the N parallel jobs. Shards are numbered from 1.
- **Catch-all shard:** the last shard. It runs every test the other shards don't, so tests the plan never saw still run.
- **Item:** what the planner places: one test class, or several that must stay on one shard.
- **Group:** the xUnit collection a class belongs to. Classes in one group run one after another inside a job.
- **Timings:** seconds per test class from earlier runs.
- **VSTest / Microsoft.Testing.Platform (MTP):** the two ways `dotnet test` runs tests. They take different filters.
