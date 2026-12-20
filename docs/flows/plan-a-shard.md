# Plan a shard

_Step 2 of 8 in the [reading order](../README.md#reading-order)._

`test-shards plan` turns test assemblies and timings into the filter for one shard. Every job runs it on its own with
the same inputs and gets its own part of the same plan.

## When it runs

In each parallel job, after the build and before `dotnet test`.

## Flow

```mermaid
flowchart TD
    A["Test assemblies (.dll)"] --> D["Find test classes, collections and test counts"]
    L["Class list (optional)"] --> D
    T["Timings file (optional)"] --> W["Weigh each class"]
    D --> W
    W --> I["Join classes that must share a shard"]
    I --> P["Longest first: least loaded shard in the group, then overall"]
    P --> F{"Last shard?"}
    F -- no --> O["Run the classes placed here"]
    F -- yes --> C["Run everything the other shards don't"]
```

## Steps

1. **Find classes.** The assembly's metadata is read without loading it: no test host, no `--list-tests`, so it works
   for any target framework and takes milliseconds. A class counts when it is concrete, not generic, and has at least
   one method (its own or inherited from a base class in the same assembly) marked `[Fact]`, `[Theory]` or an attribute
   derived from them, MSTest `[TestMethod]`, or NUnit `[Test]`/`[TestCase]`/`[TestCaseSource]`. Nested classes are named
   `Namespace.Outer+Inner`, as test runners report them.
2. **Find groups.** `[Collection("name")]`, `[Collection(typeof(T))]` and `[Collection<T>]` (on the class or a base
   class) put a class in a group; a type with `[CollectionDefinition("name")]` maps to that name. If the assembly has
   `[assembly: CollectionBehavior(DisableTestParallelization = true)]` or
   `CollectionBehavior(CollectionBehavior.CollectionPerAssembly)`, all its classes form one group. Other classes are in
   the default group `-`, where xUnit runs them in parallel. With several assemblies, groups are per assembly.
3. **Weigh.** Seconds from the timings file, matched by full class name or by the name without the assembly name in
   front. A class with no timing weighs `--seconds-per-test` (0.5 by default) times its number of tests.
4. **Join.** VSTest filters match by substring: `FullyQualifiedName~Shop.FooTests.` also matches tests of
   `Extra.Shop.FooTests`. Such classes become one item, so no test runs on two shards. `--keep-collections` also joins
   each named collection into one item.
5. **Place.** Items go largest group first, then slowest first, then by name. Each goes to the shard with the least
   time in its own group, then the least time overall, then the lowest number. Spreading a group matters because a
   collection's classes run one after another inside a job, while different collections run in parallel.
6. **Filter.** Shards 1 to N-1 select the classes placed on them; shard N excludes the classes placed elsewhere.

## Example

```sh
test-shards plan Shop.Tests.dll --shard 2 --total 3 --timings ci/test-timings.txt --format vstest
test-shards plan Shop.Tests.dll --shard 3 --total 3 --timings ci/test-timings.txt --format xunit
```

```text
FullyQualifiedName~Shop.Tests.Search.IndexTests.|FullyQualifiedName~Shop.Tests.Money.RoundingTests.
--filter-not-class Shop.Tests.Search.IndexTests Shop.Tests.Money.RoundingTests Shop.Tests.Checkout.PaymentTests --ignore-exit-code 8
```

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `--shard`, `-i` | required | This shard, 1 to `--total`. |
| `--total`, `-n` | required | Number of shards. |
| `--timings`, `-t` | none | Seconds per class. |
| `--classes` | none | A class list instead of, or besides, assemblies. |
| `--seconds-per-test` | `0.5` | Estimate per test for classes without a timing. |
| `--keep-collections` | off | One shard per named collection. |
| `--format`, `-f` | `vstest` | `vstest`, `xunit`, `classes`, `list` or `json`. |
| `--github-output` | none | Also append the action outputs to this file. |

## Failure modes

- **An assembly is missing:** exit code 1, `Test assembly '...' does not exist. Build the test project first.`
- **A class the plan doesn't know** (added since the build that was read, or not recognised): it runs on the last
  shard.
- **More shards than classes:** some shards are empty. VSTest runs zero tests and succeeds; the xUnit arguments add
  `--ignore-exit-code 8` so Microsoft.Testing.Platform doesn't fail a run with zero tests.

---

<!-- nav -->
- Previous: [Getting started](../getting-started.md)
- [Documentation home](../README.md)
- Next: [Learn timings](learn-timings.md)
