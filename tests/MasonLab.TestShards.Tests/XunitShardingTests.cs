namespace MasonLab.TestShards.Tests;

/// <summary>Runs the sample project in shards through Microsoft.Testing.Platform with the xUnit v3 class filters, and checks that the shards together ran every test exactly once.</summary>
[Collection(SampleProjectDefinition.Name)]
[Trait("Category", "EndToEnd")]
public sealed class XunitShardingTests(SampleProject sample)
{
    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(5)]
    [InlineData(20)]
    public async Task Xunit_filters_run_every_test_exactly_once(int total)
    {
        var expected = await Shards.RunAllAsync(sample);
        var ran = new List<string>();

        for (var shard = 1; shard <= total; shard++)
        {
            var args = Shards.Plan(sample.MtpAssembly, shard, total, "xunit").Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
            ran.AddRange(await Shards.RunShardAsync(sample.MtpDirectory, [sample.MtpAssembly, .. args]));
        }

        Assert.Equal(expected, ran.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task The_last_shard_runs_classes_the_plan_does_not_know()
    {
        // The class list leaves out most classes, as if they were added after the list was made.
        var classes = Fixtures.TempFile("Sample.FastTests\nSample.TheoryTests\nSample.OrdersTests Database\n");
        try
        {
            var expected = await Shards.RunAllAsync(sample);
            var ran = new List<string>();
            for (var shard = 1; shard <= 3; shard++)
            {
                var args = Shards.Run("plan", "--classes", classes, "-i", shard.ToString(System.Globalization.CultureInfo.InvariantCulture), "-n", "3", "-f", "xunit");
                ran.AddRange(await Shards.RunShardAsync(sample.MtpDirectory, [sample.MtpAssembly, .. args.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries)]));
            }

            Assert.Equal(expected, ran.Order(StringComparer.Ordinal));
        }
        finally
        {
            File.Delete(classes);
        }
    }
}
