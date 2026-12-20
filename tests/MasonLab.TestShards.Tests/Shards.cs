namespace MasonLab.TestShards.Tests;

/// <summary>Helpers for the end-to-end tests: the tool in-process, and the sample project in a child process.</summary>
internal static class Shards
{
    public static string Plan(string assembly, int shard, int total, string format) =>
        Run("plan", assembly, "-i", shard.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "-n", total.ToString(System.Globalization.CultureInfo.InvariantCulture), "-f", format);

    public static string Run(params string[] args)
    {
        using var output = new StringWriter { NewLine = "\n" };
        using var error = new StringWriter();
        var code = TestShardsCli.Run(args, output, error);
        Assert.True(code == 0, error.ToString());
        return output.ToString();
    }

    /// <summary>Every test of the sample project, from one unfiltered run.</summary>
    public static async Task<List<string>> RunAllAsync(SampleProject sample) =>
        [.. (await RunShardAsync(sample.MtpDirectory, [sample.MtpAssembly])).Order(StringComparer.Ordinal)];

    /// <summary>Runs dotnet with the arguments and returns the tests that ran, as the sample project logs them.</summary>
    public static async Task<List<string>> RunShardAsync(string directory, string[] args)
    {
        var log = Path.Combine(directory, "ran-" + Guid.NewGuid().ToString("N") + ".log");
        var (code, output) = await SampleProject.RunAsync(directory, new Dictionary<string, string> { ["SHARD_LOG"] = log }, args);
        Assert.True(code == 0, $"dotnet {string.Join(' ', args)} exited with {code}:\n{output}");
        return File.Exists(log) ? [.. File.ReadAllLines(log)] : [];
    }
}
