using System.CommandLine;
using MasonLab.CommandLine;

namespace MasonLab.TestShards;

/// <summary>The command tree and how it runs.</summary>
internal static class TestShardsCli
{
    public static RootCommand Create() =>
        new RootCommand("Splits .NET test classes across parallel CI jobs by past run time.")
            .With(new PlanCommand(), new LearnCommand());

    /// <summary>Runs the tool: exit code 0 done, 1 an expected failure (missing file, bad report), 2 a usage error.</summary>
    public static int Run(IReadOnlyList<string> args, TextWriter? output = null, TextWriter? error = null)
    {
        var options = new CommandLineRunOptions
        {
            MessagePrefix = "test-shards: ",
            Output = output ?? Console.Out,
            Error = error ?? Console.Error,
        }.Handle<TestShardsException>(ExitCodes.Failed);
        return Create().Run(args, options);
    }
}
