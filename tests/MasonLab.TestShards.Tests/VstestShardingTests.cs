namespace MasonLab.TestShards.Tests;

/// <summary>Runs the sample project in shards through VSTest with <c>dotnet test --filter</c>, and checks that the shards together ran every test exactly once.</summary>
[Collection(SampleProjectDefinition.Name)]
[Trait("Category", "EndToEnd")]
public sealed class VstestShardingTests(SampleProject sample)
{
    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    [InlineData(4)]
    public async Task Vstest_filters_run_every_test_exactly_once(int total)
    {
        var expected = await Shards.RunAllAsync(sample);
        var ran = new List<string>();

        for (var shard = 1; shard <= total; shard++)
        {
            var filter = Shards.Plan(sample.VstestAssembly, shard, total, "vstest").TrimEnd('\n');
            ran.AddRange(await Shards.RunShardAsync(sample.VstestDirectory,
                ["test", "--no-build", "-c", "Release", .. SampleProject.VstestProperties, "--filter", filter]));
        }

        Assert.Equal(expected, ran.Order(StringComparer.Ordinal));
    }
}
