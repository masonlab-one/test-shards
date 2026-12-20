using System.CommandLine;
using MasonLab.CommandLine;

namespace MasonLab.TestShards;

/// <summary><c>test-shards learn &lt;report&gt;... [--previous timings.txt] [--json] [-o timings.txt]</c>.</summary>
internal sealed class LearnCommand : Command
{
    private readonly Argument<string[]> reports = new("reports")
    {
        Description = "JUnit XML, TRX or xUnit XML reports from the shard jobs of one run.",
        Arity = ArgumentArity.OneOrMore,
    };

    private readonly Option<string?> previous = new("--previous", "-p")
    {
        Description = "Earlier timings: classes missing from the reports keep these seconds.",
    };

    private readonly Option<bool> json = new("--json")
    {
        Description = "Write a JSON object instead of 'seconds name' lines.",
    };

    private readonly Option<string?> output = new("--output", "-o")
    {
        Description = "Write to this file instead of standard output.",
    };

    public LearnCommand()
        : base("learn", "Sum test time per class from test reports, as a timings file.")
    {
        this.With(reports, previous, json, output).Does(Run);
    }

    private int Run(ParseResult result)
    {
        var learned = TimingsLearner.Learn(result.GetValue(reports) ?? []);
        if (result.GetValue(previous) is { } earlier)
        {
            learned = Timings.Load(earlier).With(learned);
        }
        var text = result.GetValue(json) ? learned.ToJson() : learned.ToText();
        if (result.GetValue(output) is { } file)
        {
            File.WriteAllText(file, text);
        }
        else
        {
            result.InvocationConfiguration.Output.Write(text);
        }
        return ExitCodes.Succeeded;
    }
}
