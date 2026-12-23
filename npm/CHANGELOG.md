# Changelog

All notable changes to the npm package `@masonlab/test-shards` are recorded here. The .NET tool in the same
repository has [its own changelog](https://github.com/masonlab-one/test-shards/blob/main/CHANGELOG.md). The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). The command line, its output formats, the timings file,
the exported API and the action's inputs and outputs are the public surface: from 1.0.0 on, breaking them needs a new
major version. npm releases are tagged `npm-vX.Y.Z`.

## [Unreleased]

## [0.2.0] - 2026-12-23

### Added

- `--runner nx` splits Nx projects instead of test files: `plan` asks `nx graph` for every project that has
  `--target` (`test` by default), or takes project names from the command line or `--files-from`, and prints
  `--projects=...` for `nx run-many` on shards 1 to N-1 and `--exclude=...` on the last shard, so a project the plan
  never saw still runs there. An empty shard prints `--exclude=*`, which runs no task.
- `--first <a,b>` (with `--runner nx`) puts the named projects on shard 1 before the rest are balanced.
- `learn --nx` sums report timings per Nx project (the deepest project root holding each file), and warns about
  files outside every project.
- Action inputs `target` and `first`; `runner: nx`.

## [0.1.0] - 2026-12-21

First release.

### Added

- `test-shards plan`: finds test files by glob (each runner's default patterns, or your own, with `--dir`,
  `--ignore` and `--files-from`), splits them over N shards longest-first by seconds per file, and prints one shard
  as runner arguments (`--format args`, the default), file paths, the whole plan (`--format list`) or JSON; writes
  GitHub Actions outputs with `--github-output`. Shards 1 to N-1 name their files; the last shard excludes the
  others' files, so test files the plan never saw still run, exactly once.
- Runner arguments for Vitest (file filters, `--exclude` on the last shard), Jest and Playwright (escaped path
  expressions, one negative expression on the last shard), with pass-with-no-tests for an empty shard. Files whose
  paths contain one another stay on one shard, so no filter runs a file twice.
- `--runner angular` for Angular's `ng test` (the `@angular/build:unit-test` builder): one `--include` per file, and
  `--exclude` per other shard's file on the last shard, with glob characters escaped as one-character classes so
  they work on Windows too; `--list-tests` with an `--include` that matches nothing for an empty shard. Default
  patterns `**/*.spec.ts` and `**/*.test.ts`. Also accepted by the action's `runner` input.
- `test-shards learn`: seconds per test file from JUnit XML (Vitest, `ng test`, `jest-junit`, Playwright) and from the
  JSON reports of Vitest, Jest and Playwright, merged with `--previous` timings, as JSON or text.
- `--seconds-per-file` for files with no timing; by default the median of the timed files.
- API: `planShards`, `shardFiles`, `playwrightShard` (a `testMatch` / `testIgnore` for a Playwright config),
  `runnerArgs`, `discoverFiles`, `defaultPatterns`, `learnTimings`, `Timings`, `ShardPlan` and `TestShardsError`.
- A composite GitHub Action in `npm/` (`masonlab-one/test-shards/npm`) that logs the plan and sets `args`, `files`,
  `count`, `seconds` and `catch-all` outputs.
- ES module with types, no runtime dependencies, Node.js 22.17 or later. Published with npm provenance.

[Unreleased]: https://github.com/masonlab-one/test-shards/compare/npm-v0.2.0...HEAD
[0.2.0]: https://github.com/masonlab-one/test-shards/compare/npm-v0.1.0...npm-v0.2.0
[0.1.0]: https://github.com/masonlab-one/test-shards/releases/tag/npm-v0.1.0
