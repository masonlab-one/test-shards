# Contributing

Thanks for helping. A few rules keep the tool small and dependable:

1. **Small on purpose.** The tool plans shards and prints filters; it doesn't run tests or talk to services. Open an
   issue before adding a feature.
2. **Deterministic.** Every CI job computes its plan on its own, so the plan may depend only on the inputs: no hash
   order, file system order, clock or culture.
3. **Never skip, never repeat.** Any change to planning or filters must keep "every test runs on exactly one shard".
   The end-to-end tests build `tests/fixtures/ShardSample` and check it through Microsoft.Testing.Platform and VSTest;
   the npm package's run sample projects through Vitest, Jest and Playwright.
4. **Tests first.** Every behaviour change comes with a test in `tests/`, run on every target framework. Output and
   error messages are part of the behaviour: tests pin their exact text.
5. **Changelog.** Add a line under `[Unreleased]` in `CHANGELOG.md` (the .NET tool) or `npm/CHANGELOG.md` (the npm
   package).
6. **Link the issue.** Write `For #16` on its own line in the pull request, not `Fixes #16`: an issue closes when the
   release with its fix is published, not at merge.

No contributor licence agreement is needed: contributions are accepted under the project's MIT OR Apache-2.0 licence.

## Reporting security issues

See [SECURITY.md](https://github.com/masonlab-one/test-shards/blob/main/SECURITY.md). Please don't open a public
issue.

## Build and test

You need the .NET 11 SDK (it builds the .NET 10 target too) and the .NET 10 runtime. The end-to-end tests restore
xUnit packages from nuget.org.

```sh
dotnet test
dotnet format --verify-no-changes
dotnet pack src/MasonLab.TestShards -c Release -o artifacts
```

The build treats warnings as errors. Every file in `src/` holds one type, named like the file (a test checks it).

## Build and test the npm package

You need Node.js 24 (22.17 or later works). The end-to-end tests run Vitest, Jest and Playwright from the package's
dev dependencies; Playwright needs no browser for them.

```sh
cd npm
npm ci
npm run build
npm test             # unit and end-to-end tests (Vitest)
npm run lint         # ESLint (typescript-eslint strict, type-checked)
npm run typecheck
npm run format:check # Prettier
npm run api          # public API against etc/test-shards.api.md (npm run api:update to accept a change)
npm run lint:package # publint + are-the-types-wrong
```

Every file in `npm/src/` exports one unit, named like the file in kebab case, and `public-api.ts` only re-exports (a
test checks it). Exported API needs a doc comment. After upgrading a runner, regenerate the report fixtures with
`node --experimental-strip-types scripts/capture-reports.ts`.

## Releasing (maintainers)

The release flow, with the checks each step runs, is in
[RELEASING.md](https://github.com/masonlab-one/test-shards/blob/main/RELEASING.md).
