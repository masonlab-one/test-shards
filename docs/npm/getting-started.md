# Getting started with JavaScript and TypeScript

_Step 1 of 10 in the [npm reading order](../README.md#npm-package-reading-order)._

Start here. This page takes a Vitest, Jest, Playwright or Angular (`ng test`) suite from one CI job to four balanced
ones, and links each step to the page that explains it in depth.

## Requirements

- Node.js 22.17 or later.
- Vitest, Jest, Playwright Test, or Angular's `ng test` with its default Vitest runner. The unit is the test file: a
  runner runs each file on one shard.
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
npm install --save-dev @masonlab/test-shards
```

Or run it without installing: `npx @masonlab/test-shards`. The command is `test-shards`.

## 2. Look at a plan

From the folder you run your tests in, ask for the plan of four shards:

```sh
npx test-shards plan --shard 1 --total 4 --format list
```

Each line is `shard seconds file`. The tool finds test files with the runner's default patterns (Vitest unless you pass
`--runner jest`, `--runner playwright` or `--runner angular`). With no timings yet, every file gets the same estimate,
marked `*`, so the first plan splits by count. How the plan is made: [Reference](reference.md#how-the-plan-is-made).

## 3. Run one shard

Without `--format`, `plan` prints the arguments that make the runner run this shard, quoted for the shell:

```sh
ARGS=$(npx test-shards plan --shard 1 --total 4)
eval "npx vitest run $ARGS"
```

Shards 1 to 3 name their files. Shard 4, the last, names the files the others run and excludes them, so it also runs
any test file the plan did not see. Each runner has its page: [Vitest](vitest.md), [Jest](jest.md),
[Playwright](playwright.md), [Angular](angular.md). In an Nx workspace you can split projects instead of files:
[Nx](nx.md).

## 4. Shard in CI

On GitHub, the action plans the shard and hands back the arguments: [GitHub Actions](github-actions.md). Elsewhere,
the two lines above with the CI's shard number and count: [Other CI systems](other-ci.md).

## 5. Learn timings

Have each shard write a JUnit or JSON report, then turn them into a timings file and commit it:

```sh
npx test-shards learn reports/*.xml -o ci/test-timings.json
```

Pass `--timings ci/test-timings.json` to `plan` from then on. Details: [Learn timings](learn-timings.md).

---

<!-- nav -->
- [Documentation home](../README.md)
- Next: [Use Vitest](vitest.md)
