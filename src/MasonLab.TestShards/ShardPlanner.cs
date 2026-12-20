namespace MasonLab.TestShards;

/// <summary>
/// Longest-processing-time-first split. Items are taken largest group first, then slowest first, then by name, and
/// each goes to the shard with the least load in its own group, then the least load overall, then the lowest index.
/// Balancing inside each group matters because xUnit runs a collection's classes one after another: spreading a slow
/// collection over the shards shortens every shard, while classes in different collections run in parallel anyway.
/// The result depends only on the inputs, never on file or hash order, so every CI job computes the same plan.
/// </summary>
internal static class ShardPlanner
{
    public static ShardPlan Plan(IEnumerable<TestClass> classes, Timings timings, PlanOptions options)
    {
        ArgumentNullException.ThrowIfNull(classes);
        ArgumentNullException.ThrowIfNull(timings);
        ArgumentNullException.ThrowIfNull(options);
        ArgumentOutOfRangeException.ThrowIfLessThan(options.Total, 1);
        ArgumentOutOfRangeException.ThrowIfNegative(options.SecondsPerTest);

        var weighted = classes
            .GroupBy(c => c.Name, StringComparer.Ordinal).Select(g => g.First())
            .OrderBy(c => c.Name, StringComparer.Ordinal)
            .Select(c => Weigh(c, timings, options.SecondsPerTest))
            .ToList();
        var items = Items(weighted, options.KeepCollections);
        return new ShardPlan(options.Total, Assign(items, options.Total));
    }

    private static WeightedClass Weigh(TestClass testClass, Timings timings, double secondsPerTest)
    {
        if (timings.TryGet(testClass, out var seconds))
        {
            return new WeightedClass(testClass, ToMilliseconds(seconds), Measured: true);
        }
        return new WeightedClass(testClass, ToMilliseconds(Math.Max(1, testClass.TestCount) * secondsPerTest), Measured: false);
    }

    private static long ToMilliseconds(double seconds) => (long)Math.Round(seconds * 1000, MidpointRounding.AwayFromZero);

    /// <summary>
    /// Joins classes that must share a shard. A VSTest filter <c>FullyQualifiedName~A.B.</c> also matches tests of a class
    /// <c>X.A.B</c> or <c>A.B.C</c>, so such classes stay together and no test runs on two shards.
    /// </summary>
    private static List<ShardItem> Items(List<WeightedClass> classes, bool keepCollections)
    {
        var parent = Enumerable.Range(0, classes.Count).ToArray();
        int Find(int i)
        {
            while (parent[i] != i)
            {
                i = parent[i];
            }
            return i;
        }
        void Join(int a, int b)
        {
            var (ra, rb) = (Find(a), Find(b));
            if (ra != rb)
            {
                parent[Math.Max(ra, rb)] = Math.Min(ra, rb);
            }
        }

        // Every substring of "Name." that ends in a dot, looked up among the other classes' probes.
        var probes = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < classes.Count; i++)
        {
            probes[classes[i].Class.Name + "."] = i;
        }
        var lookup = probes.GetAlternateLookup<ReadOnlySpan<char>>();
        for (var j = 0; j < classes.Count; j++)
        {
            var probe = classes[j].Class.Name + ".";
            for (var end = 0; end < probe.Length; end++)
            {
                if (probe[end] != '.')
                {
                    continue;
                }
                for (var start = 0; start < end; start++)
                {
                    if (lookup.TryGetValue(probe.AsSpan(start, end + 1 - start), out var i) && i != j)
                    {
                        Join(i, j);
                    }
                }
            }
        }
        if (keepCollections)
        {
            foreach (var group in Enumerable.Range(0, classes.Count)
                .Where(i => classes[i].Class.Group is not TestClass.NoGroup and not ClassDiscovery.SerialAssembly)
                .GroupBy(i => classes[i].Class.Group, StringComparer.Ordinal))
            {
                foreach (var member in group.Skip(1))
                {
                    Join(group.First(), member);
                }
            }
        }

        return [.. Enumerable.Range(0, classes.Count)
            .GroupBy(Find)
            .Select(g => g.Select(i => classes[i]).ToList())
            .Select(members => new ShardItem(members, GroupOf(members, keepCollections)))];
    }

    private static string GroupOf(List<WeightedClass> members, bool keepCollections)
    {
        var groups = members.Select(m => m.Class.Group).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToList();
        // A kept-together collection is one block: balance it against the other blocks, not inside itself.
        if (keepCollections && groups is [var only] && only is not TestClass.NoGroup and not ClassDiscovery.SerialAssembly)
        {
            return TestClass.NoGroup;
        }
        return groups[0];
    }

    private static List<AssignedItem> Assign(List<ShardItem> items, int total)
    {
        var groupTotals = items.GroupBy(i => i.Group, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.Sum(i => i.Milliseconds), StringComparer.Ordinal);
        var ordered = items
            .OrderByDescending(i => groupTotals[i.Group])
            .ThenBy(i => i.Group, StringComparer.Ordinal)
            .ThenByDescending(i => i.Milliseconds)
            .ThenBy(i => i.FirstName, StringComparer.Ordinal);

        var load = new long[total + 1];
        var groupLoad = new Dictionary<string, long[]>(StringComparer.Ordinal);
        var assigned = new List<AssignedItem>(items.Count);
        foreach (var item in ordered)
        {
            if (!groupLoad.TryGetValue(item.Group, out var inGroup))
            {
                groupLoad[item.Group] = inGroup = new long[total + 1];
            }
            var best = 1;
            for (var shard = 2; shard <= total; shard++)
            {
                if (inGroup[shard] < inGroup[best] || (inGroup[shard] == inGroup[best] && load[shard] < load[best]))
                {
                    best = shard;
                }
            }
            inGroup[best] += item.Milliseconds;
            load[best] += item.Milliseconds;
            assigned.Add(new AssignedItem(best, item));
        }
        return assigned;
    }
}
