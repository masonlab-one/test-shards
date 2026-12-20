namespace MasonLab.TestShards;

/// <summary>An item and the shard (1-based) the longest-first pass put it on.</summary>
internal sealed record AssignedItem(int Shard, ShardItem Item);
