# Troubleshooting and FAQ

_Step 7 of 7 in the [reading order](README.md#reading-order)._

## A test ran on no shard, or on two

Every shard must plan from the same inputs. If one job builds a different commit, reads a different timings file or a
different set of assemblies, the plans differ. Build once per job from the same commit, and pass the same paths.

## The shards are uneven

- Check `--format list`: classes marked `*` have no timing yet. Run `test-shards learn` on recent reports.
- One class may simply be longer than a shard should be. The tool never splits a class; split the class, or accept
  that its shard sets the pace.
- A large collection pinned by `--keep-collections` can't be balanced; drop the option unless the collection's classes
  depend on running in one process.

## Microsoft.Testing.Platform says "Zero tests ran" (exit code 8)

That shard selected nothing that exists. The `xunit` output adds `--ignore-exit-code 8` where that can happen (empty
shards and the catch-all shard). If you build arguments yourself, add it too.

## `dotnet test --filter` is ignored or rejected

Under Microsoft.Testing.Platform (`global.json` test runner set to it), `--filter` is not the VSTest filter. Use
`--format xunit` for xUnit v3, or run that project under VSTest.

## Why not `dotnet test --list-tests` to find the tests?

Listing runs the test host for each project and framework, prints display names rather than class names, and says
nothing about collections. Reading the assembly's metadata is quicker, needs no runtime for the target framework, and
sees the attributes that decide how xUnit runs the classes.

## Does it work with MSTest or NUnit?

Test classes are found for both, and the VSTest filter works with both. Collections are an xUnit idea; MSTest and
NUnit classes are all in the default group. The `xunit` format is for xUnit v3 only.

## Should collections be spread or kept together?

Spread (the default) is faster: the classes of a collection run one after another inside a job, so putting them on
different jobs runs them at the same time. Each job builds its own collection fixture either way. Keep them together
only if the classes rely on state another class of the collection left behind.

## Can I shard several test projects at once?

Yes: pass all their assemblies. Classes from all projects are balanced together, and each project's collections stay
separate. The VSTest filter applies to every project `dotnet test` runs. Pass one target framework's build of each
project: the classes are the same in each, and the plan applies to every framework the tests run on.

---

<!-- nav -->
- Previous: [Reference](reference.md)
- [Documentation home](README.md)
