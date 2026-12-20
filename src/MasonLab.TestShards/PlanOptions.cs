namespace MasonLab.TestShards;

/// <summary>How to split.</summary>
/// <param name="Total">Number of shards, 1 or more.</param>
/// <param name="SecondsPerTest">Fallback weight per test method for a class the timings file doesn't name.</param>
/// <param name="KeepCollections">Keep each named xUnit collection on one shard instead of spreading it.</param>
internal sealed record PlanOptions(int Total, double SecondsPerTest = 0.5, bool KeepCollections = false);
