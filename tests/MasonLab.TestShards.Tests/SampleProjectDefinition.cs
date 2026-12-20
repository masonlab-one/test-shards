namespace MasonLab.TestShards.Tests;

/// <summary>The end-to-end test classes share one build of the sample project.</summary>
[CollectionDefinition(Name)]
public sealed class SampleProjectDefinition : ICollectionFixture<SampleProject>
{
    public const string Name = "Sample project";
}
