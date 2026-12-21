# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). The command line, its output formats and the action's
inputs and outputs are the public surface: from 1.0.0 on, breaking them needs a new major version.

This file covers the .NET tool `MasonLab.TestShards` (tags `vX.Y.Z`). The npm package `@masonlab/test-shards` has its
own versions and [its own changelog](https://github.com/masonlab-one/test-shards/blob/main/npm/CHANGELOG.md).

## [Unreleased]

## [0.1.1] - 2026-12-21

### Fixed

- `action.yml`: the Marketplace branding icon is now `grid`; GitHub does not accept `columns`.

## [0.1.0] - 2026-12-20

### Added

- `test-shards plan`: reads test classes, xUnit collections and test counts from built test assemblies (metadata only,
  nothing is loaded or run) or from a class list; splits them over N shards longest-first by seconds per class,
  balancing within each collection; prints a VSTest `--filter` expression, xUnit v3 `--filter-class` /
  `--filter-not-class` arguments for Microsoft.Testing.Platform, the class names, the whole plan (`--format list`) or
  JSON; writes GitHub Actions outputs with `--github-output`. The last shard runs everything the others don't.
- `--keep-collections` to keep each xUnit collection on one shard; `--seconds-per-test` for classes with no timing.
- `test-shards learn`: seconds per class from JUnit XML, TRX and xUnit XML reports, as text or JSON, merged with
  `--previous` timings.
- Ready-made pipelines for GitLab CI, Azure Pipelines, CircleCI, Bitbucket Pipelines, Jenkins, Buildkite and TeamCity in
  the docs.
- A composite GitHub Action (`action.yml`) that installs the tool, logs the plan and sets `vstest-filter`,
  `xunit-args`, `classes`, `seconds` and `catch-all` outputs.
- Targets .NET 10 and 11 (runs on later runtimes too); Source Link, symbol packages, deterministic CI builds, package
  README and icon.

[Unreleased]: https://github.com/masonlab-one/test-shards/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/masonlab-one/test-shards/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/masonlab-one/test-shards/releases/tag/v0.1.0
