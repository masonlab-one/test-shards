namespace MasonLab.TestShards;

/// <summary>What <c>test-shards plan</c> prints.</summary>
internal enum OutputFormat
{
    /// <summary>The value for <c>dotnet test --filter</c> (VSTest).</summary>
    Vstest,

    /// <summary>xUnit v3 arguments for Microsoft.Testing.Platform: <c>--filter-class</c> or <c>--filter-not-class</c>.</summary>
    Xunit,

    /// <summary>The shard's class names, one per line (for the catch-all shard: the names it leaves out).</summary>
    Classes,

    /// <summary>The whole plan as <c>shard seconds group name</c> lines, with a summary per shard.</summary>
    List,

    /// <summary>The shard as one JSON object.</summary>
    Json,
}
