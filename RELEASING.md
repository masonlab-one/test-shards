# Releasing

This repository ships two packages with their own versions and tags:

| Package | Registry | Tag | Workflow | Environment |
| --- | --- | --- | --- | --- |
| `MasonLab.TestShards` (.NET tool, root `action.yml`) | nuget.org | `vX.Y.Z` | `release.yml` | `nuget` |
| `@masonlab/test-shards` (`npm/`, `npm/action.yml`) | npm | `npm-vX.Y.Z` | `release-npm.yml` | `npm` |

After either workflow has published, the `issues` workflow comments the version on the issues fixed in that tag and
closes them: `area: dotnet` issues after a `v*` release, `area: npm` issues after an `npm-v*` one.

## .NET tool

How a change reaches nuget.org. No API key is stored anywhere; publishing uses nuget.org trusted publishing.

### Flow

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Contributor
    actor M as Maintainer
    participant GH as GitHub
    participant CI as ci workflow
    participant RW as release workflow
    participant NG as nuget.org

    Dev->>GH: Pull request to main
    GH->>CI: test (with the end-to-end shard runs), format check, pack, tool install
    CI-->>GH: required check "dotnet"
    M->>GH: Squash-merge
    M->>GH: Create release with tag vX.Y.Z on main
    GH->>RW: push tag v*
    RW->>RW: Fail unless the tag is on main and CHANGELOG.md has the version
    RW->>RW: dotnet test, then dotnet pack -p:Version=X.Y.Z
    RW-->>M: Waits for "nuget" environment approval
    M->>RW: Approve
    RW->>NG: NuGet/login trades the GitHub OIDC token for a 1-hour key
    RW->>NG: dotnet nuget push (skip duplicates)
```

### Before tagging

1. The tool has no public .NET API (every type is internal), so the `PublicAPI.*.txt` files stay empty.
2. Rename `[Unreleased]` in `CHANGELOG.md` to the version and date, and add a fresh `[Unreleased]`.
3. Merge that change to `main`.
4. After publishing, move the action's major tag (`v0`, later `v1`) to the release commit so `uses:
   masonlab-one/test-shards@v0` picks it up.

### Guards

- `main` is protected: no force-push, no deletion, pull request and the `dotnet` check required.
- The release workflow refuses tags that are not on `main` or have no section in `CHANGELOG.md`.
- The `nuget` environment needs a maintainer's approval before anything is published.
- A version on nuget.org cannot be deleted, only unlisted. Use a new version to fix a bad release.

## npm package

How a change reaches npm. No token is stored; publishing uses npm trusted publishing and attaches a provenance
statement that links the package to the workflow run.

### npm flow

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Contributor
    actor M as Maintainer
    participant GH as GitHub
    participant CI as ci workflow
    participant RW as release-npm workflow
    participant NPM as npm registry

    Dev->>GH: Pull request to main
    GH->>CI: node job: format, lint, typecheck, build, test (with the end-to-end<br/>shard runs), API report, publint and attw, pack, install
    CI-->>GH: node and node-windows checks
    M->>GH: Squash-merge
    M->>GH: Create release with tag npm-vX.Y.Z on main
    GH->>RW: push tag npm-v*
    RW->>RW: Fail unless the tag is on main, matches npm/package.json<br/>and has a section in npm/CHANGELOG.md
    RW->>RW: npm ci, lint, build, test, API report, package lint
    RW-->>M: Waits for "npm" environment approval
    M->>RW: Approve
    RW->>NPM: npm publish --provenance --access public<br/>(dist-tag "next" for prereleases)
```

### Before tagging an npm release

1. Set the version in `npm/package.json` (and run `npm install` in `npm/` so `package-lock.json` matches).
2. If the public API changed, update the report: `npm run build && npm run api:update` in `npm/`, and commit `etc/`.
3. Rename `[Unreleased]` in `npm/CHANGELOG.md` to the version and date, and add a fresh `[Unreleased]`.
4. Merge to `main`, then create the GitHub release with tag `npm-vX.Y.Z` (for example `npm-v0.1.0`).
5. After publishing, move the action's major tag (`npm-v0`, later `npm-v1`) to the release commit so
   `uses: masonlab-one/test-shards/npm@npm-v0` picks it up. The release workflow ignores that tag.

### First publish (once)

npm trusted publishing can only be set up for a package that already exists, so the very first version is published
by hand as a placeholder, and 0.1.0 goes through the workflow with provenance like every later version.

1. On npmjs.com, sign in as an owner of the `masonlab` organisation (two-factor authentication on).
2. Publish a placeholder 0.0.0 from an empty folder, outside the repository:

   ```sh
   mkdir test-shards-placeholder && cd test-shards-placeholder
   cat > package.json <<'JSON'
   {
     "name": "@masonlab/test-shards",
     "version": "0.0.0",
     "description": "Placeholder; the first real release is 0.1.0.",
     "license": "MIT OR Apache-2.0",
     "repository": { "type": "git", "url": "git+https://github.com/masonlab-one/test-shards.git", "directory": "npm" }
   }
   JSON
   npm publish --access public
   ```

3. On npmjs.com, open the package's **Settings**, **Trusted Publisher**, choose **GitHub Actions** and enter:
   organisation or user `masonlab-one`, repository `test-shards`, workflow filename `release-npm.yml`, environment
   left blank. Allow the **npm publish** action; without it the workflow fails with `ENEEDAUTH`.
4. In the GitHub repository settings, create the environment `npm`: required reviewer the maintainer, deployment
   tags limited to `npm-v*`, no secrets.
5. Release 0.1.0 as in [Before tagging](#before-tagging-an-npm-release) and approve the `npm` deployment.
6. Once 0.1.0 is on npm, set the package's **Publishing access** to "Require two-factor authentication and disallow
   tokens", so only the workflow can publish.

### npm guards

- `main` is protected: pull request and the `dotnet` check required, no force-push. The `node` checks run on every
  pull request too.
- The release job refuses tags that are not on `main` or that do not match the package version.
- The `npm` environment needs a maintainer's approval.
- A published npm version cannot be reused, even after it is unpublished.
