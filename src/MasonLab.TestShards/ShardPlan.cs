namespace MasonLab.TestShards;

/// <summary>
/// Every item with its shard. Shards 1 to N-1 run exactly the classes placed on them; shard N (the catch-all) runs
/// everything the others don't, which includes its own items and any test the discovery didn't see.
/// </summary>
internal sealed class ShardPlan(int total, IReadOnlyList<AssignedItem> items)
{
    public int Total { get; } = total;

    /// <summary>Items in placement order: largest group first, then slowest first.</summary>
    public IReadOnlyList<AssignedItem> Items { get; } = items;

    public bool IsCatchAll(int shard) => shard == Total;

    /// <summary>The classes placed on <paramref name="shard"/>, ordered by name.</summary>
    public IReadOnlyList<WeightedClass> ClassesOn(int shard) =>
        [.. Items.Where(i => i.Shard == shard).SelectMany(i => i.Item.Classes).OrderBy(c => c.Class.Name, StringComparer.Ordinal)];

    /// <summary>For the catch-all shard: the classes every other shard runs, ordered by name.</summary>
    public IReadOnlyList<WeightedClass> ClassesNotOn(int shard) =>
        [.. Items.Where(i => i.Shard != shard).SelectMany(i => i.Item.Classes).OrderBy(c => c.Class.Name, StringComparer.Ordinal)];

    /// <summary>Expected seconds of the classes placed on <paramref name="shard"/>.</summary>
    public double SecondsOn(int shard) => Items.Where(i => i.Shard == shard).Sum(i => i.Item.Milliseconds) / 1000.0;
}
