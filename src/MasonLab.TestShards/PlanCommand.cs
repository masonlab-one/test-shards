using System.CommandLine;
using MasonLab.CommandLine;

namespace MasonLab.TestShards;

/// <summary><c>test-shards plan &lt;assembly&gt;... --shard 2 --total 4 [--timings file] [--format xunit]</c>.</summary>
internal sealed class PlanCommand : Command
{
    private readonly Argument<string[]> assemblies = new("assemblies")
    {
        Description = "Built test assemblies (.dll) to read test classes from.",
        Arity = ArgumentArity.ZeroOrMore,
    };

    private readonly Option<string?> classes = new("--classes")
    {
        Description = "Read classes from a text file instead: 'Namespace.Class [collection]' per line.",
    };

    private readonly Option<int> shard = new Option<int>("--shard", "-i")
    {
        Description = "This shard's number, from 1 to --total.",
        Required = true,
    }.InRange(1, 1000);

    private readonly Option<int> total = new Option<int>("--total", "-n")
    {
        Description = "How many shards run in parallel.",
        Required = true,
    }.InRange(1, 1000);

    private readonly Option<string?> timings = new("--timings", "-t")
    {
        Description = "Seconds per class: 'seconds name' lines or a JSON object (see 'test-shards learn').",
    };

    private readonly Option<double> secondsPerTest = new Option<double>("--seconds-per-test")
    {
        Description = "Estimate for a class the timings file doesn't name, per test method.",
        DefaultValueFactory = _ => 0.5,
    }.InRange(0, 3600);

    private readonly Option<bool> keepCollections = new("--keep-collections")
    {
        Description = "Keep each named xUnit collection on one shard instead of spreading its classes.",
    };

    private readonly Option<OutputFormat> format = new Option<OutputFormat>("--format", "-f")
    {
        Description = "What to print: vstest (a --filter value), xunit (--filter-class arguments), classes, list or json.",
        DefaultValueFactory = _ => OutputFormat.Vstest,
    }.DefinedNamesOnly();

    private readonly Option<string?> githubOutput = new("--github-output")
    {
        Description = "Also append vstest-filter, xunit-args, classes, seconds and catch-all to this file ($GITHUB_OUTPUT).",
    };

    public PlanCommand()
        : base("plan", "Print the test filter for one shard.")
    {
        this.With(assemblies, classes, shard, total, timings, secondsPerTest, keepCollections, format, githubOutput).Does(Run);
    }

    private int Run(ParseResult result)
    {
        var (index, count) = (result.GetValue(shard), result.GetValue(total));
        if (index > count)
        {
            throw new CommandLineUsageException($"--shard {index} is more than --total {count}.");
        }
        var paths = result.GetValue(assemblies) ?? [];
        var list = result.GetValue(classes);
        if (paths.Length == 0 && list is null)
        {
            throw new CommandLineUsageException("Give at least one test assembly, or --classes.");
        }

        var found = paths.SelectMany(ClassDiscovery.Read).ToList();
        if (list is not null)
        {
            found.AddRange(ClassListReader.Read(list));
        }
        if (paths.Length > 1)
        {
            // Collections are per assembly: the same name in two assemblies is two groups.
            found = [.. found.Select(c => c.Group == TestClass.NoGroup ? c : c with { Group = c.Assembly + ":" + c.Group })];
        }
        var weights = result.GetValue(timings) is { } file ? Timings.Load(file) : Timings.Empty;
        var plan = ShardPlanner.Plan(found, weights, new PlanOptions(count, result.GetValue(secondsPerTest), result.GetValue(keepCollections)));

        result.InvocationConfiguration.Output.Write(PlanWriter.Write(plan, index, result.GetValue(format)));
        if (result.GetValue(githubOutput) is { } outputs)
        {
            File.AppendAllText(outputs, PlanWriter.GitHubOutputs(plan, index));
        }
        return ExitCodes.Succeeded;
    }
}
