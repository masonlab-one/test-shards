# Reference

_Step 6 of 7 in the [reading order](README.md#reading-order)._

Everything the tool and the action accept and produce, in one place.

## test-shards plan

```text
test-shards plan [<assembly>...] [--classes <file>] --shard <k> --total <n> [--timings <file>]
                 [--seconds-per-test <s>] [--keep-collections] [--format <format>] [--github-output <file>]
```

| Option | Default | Effect |
| --- | --- | --- |
| `<assembly>...` | none | Built test assemblies to read classes from. |
| `--classes <file>` | none | Class list: `Namespace.Class [collection]` per line, `#` comments. |
| `--shard`, `-i` | required | This shard, 1 to `--total` (at most 1000). |
| `--total`, `-n` | required | Number of shards (1 to 1000). |
| `--timings`, `-t` | none | Timings file (below). |
| `--seconds-per-test` | `0.5` | Estimate per test method for a class with no timing. |
| `--keep-collections` | off | Keep each named xUnit collection on one shard. |
| `--format`, `-f` | `vstest` | What to print (below). |
| `--github-output <file>` | none | Also append the action outputs to this file. |

At least one assembly or `--classes` is required.

### Formats

| Format | Shards 1 to N-1 | Shard N (catch-all) |
| --- | --- | --- |
| `vstest` | `FullyQualifiedName~A.\|FullyQualifiedName~B.` | `FullyQualifiedName!~A.&FullyQualifiedName!~B.` |
| `xunit` | `--filter-class A B` | `--filter-not-class A B --ignore-exit-code 8` |
| `classes` | the classes placed here, one per line | the classes it leaves out |
| `list` | every class of every shard: `shard seconds group class`, `*` after estimated seconds, then a summary per shard | same |
| `json` | `shard`, `total`, `catchAll`, `seconds`, `vstestFilter`, `xunitArgs`, `classes` (name, group, seconds, measured), `excluded` | same |

Special cases: an empty shard prints `FullyQualifiedName=NoTestInThisShard` or
`--filter-class NoTestInThisShard --ignore-exit-code 8`; a single shard prints `FullyQualifiedName~.` or nothing.
VSTest filter operators in names (`\ ( ) & | = ! ~`) are escaped with a backslash. The `xunit` line quotes any
argument that isn't plain for a POSIX shell.

## test-shards learn

```text
test-shards learn <report>... [--previous <file>] [--json] [--output <file>]
```

| Option | Effect |
| --- | --- |
| `<report>...` | JUnit XML, TRX or xUnit XML files. |
| `--previous`, `-p` | Earlier timings; classes missing from the reports keep these. |
| `--json` | Write a JSON object instead of lines. |
| `--output`, `-o` | Write to a file instead of standard output. |

## Timings file

Either text, one `seconds name` pair per line, `#` comments, slowest first when written by `learn`:

```text
51.4 Shop.Tests.Checkout.PaymentTests
0.25 Money.RoundingTests
```

or a JSON object: `{ "Shop.Tests.Checkout.PaymentTests": 51.4 }`. A name may leave out its assembly's name in front
(`Money.RoundingTests` matches `Shop.Tests.Money.RoundingTests` in `Shop.Tests.dll`). Seconds are zero or more.

## GitHub Action

| Input | Default | Meaning |
| --- | --- | --- |
| `assemblies` | `''` | Paths or bash globs (`**` works), separated by spaces or new lines. |
| `classes` | `''` | Class list file. |
| `shard` | required | This shard, from 1. |
| `total` | required | Number of shards. |
| `timings` | `''` | Timings file; missing is a warning. |
| `seconds-per-test` | `0.5` | Estimate per test without a timing. |
| `keep-collections` | `false` | `true` keeps each collection on one shard. |
| `version` | latest | Tool version to install. |
| `source` | `''` | Extra NuGet source for the tool. |

| Output | Meaning |
| --- | --- |
| `vstest-filter` | Value for `dotnet test --filter`. |
| `xunit-args` | xUnit v3 arguments for Microsoft.Testing.Platform; use unquoted. |
| `classes` | Number of classes placed on this shard. |
| `seconds` | Their expected seconds. |
| `catch-all` | `true` on the last shard. |

## Exit codes

| Code | When |
| --- | --- |
| 0 | Done. |
| 1 | A file is missing or unreadable: assembly, class list, timings or report. One line on standard error. |
| 2 | Usage error: unknown option, `--shard` above `--total`, no assembly or class list. |

## Guarantees

- The plan depends only on the inputs: class names, groups, test counts, timings, options. Not on file order,
  machine or culture.
- Every test the runner finds runs on exactly one shard, as long as all shards use the same inputs.

---

<!-- nav -->
- Previous: [GitLab CI and other CI](flows/gitlab-ci.md)
- [Documentation home](README.md)
- Next: [Troubleshooting and FAQ](troubleshooting.md)
