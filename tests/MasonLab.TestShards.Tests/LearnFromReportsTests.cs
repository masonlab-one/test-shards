namespace MasonLab.TestShards.Tests;

/// <summary>Learns timings from the JUnit, TRX and xUnit XML reports the sample project writes.</summary>
[Collection(SampleProjectDefinition.Name)]
[Trait("Category", "EndToEnd")]
public sealed class LearnFromReportsTests(SampleProject sample)
{
    [Fact]
    public async Task Learns_timings_from_the_reports_the_platform_writes()
    {
        var results = Path.Combine(sample.MtpDirectory, "results-" + Guid.NewGuid().ToString("N"));
        await Shards.RunShardAsync(sample.MtpDirectory,
            [sample.MtpAssembly, "--report-xunit-junit", "--report-xunit-trx", "--report-xunit-xml", "--results-directory", results]);
        var reports = Directory.GetFiles(results).Order(StringComparer.Ordinal).ToArray();
        var expectedClasses = Shards.Plan(sample.MtpAssembly, 1, 1, "list").Split('\n')
            .Where(l => l.Length > 0 && l[0] != '#').Select(l => l.Split(' ')[3]).Order(StringComparer.Ordinal).ToList();

        Assert.Equal(3, reports.Length);
        foreach (var report in reports)
        {
            var learned = Timings.Parse(Shards.Run("learn", report));
            Assert.Equal(expectedClasses, expectedClasses.Where(c => learned.TryGet(Fixtures.Class(c), out _)));
        }
    }
}
