using System.Text;
using System.Text.Json;

namespace MasonLab.TestShards;

/// <summary>Writes a shard of a plan in each <see cref="OutputFormat"/>, and as GitHub Actions step outputs.</summary>
internal static class PlanWriter
{
    public static string Write(ShardPlan plan, int shard, OutputFormat format)
    {
        ArgumentNullException.ThrowIfNull(plan);
        return format switch
        {
            OutputFormat.Vstest => FilterWriter.Vstest(plan, shard) + "\n",
            OutputFormat.Xunit => FilterWriter.ShellLine(FilterWriter.Xunit(plan, shard)) + "\n",
            OutputFormat.Classes => string.Concat(SelectedOrExcluded(plan, shard).Select(c => c.Class.Name + "\n")),
            OutputFormat.List => List(plan),
            OutputFormat.Json => Json(plan, shard),
            _ => throw new ArgumentOutOfRangeException(nameof(format)),
        };
    }

    /// <summary>
    /// <c>key=value</c> lines for <c>$GITHUB_OUTPUT</c>: vstest-filter, xunit-args, classes (the number placed on the
    /// shard), seconds (their expected total) and catch-all (true on the last shard).
    /// </summary>
    public static string GitHubOutputs(ShardPlan plan, int shard)
    {
        ArgumentNullException.ThrowIfNull(plan);
        return new StringBuilder()
            .Append("vstest-filter=").Append(FilterWriter.Vstest(plan, shard)).Append('\n')
            .Append("xunit-args=").Append(FilterWriter.ShellLine(FilterWriter.Xunit(plan, shard))).Append('\n')
            .Append("classes=").Append(plan.ClassesOn(shard).Count).Append('\n')
            .Append("seconds=").Append(Timings.Format(plan.SecondsOn(shard))).Append('\n')
            .Append("catch-all=").Append(plan.IsCatchAll(shard) ? "true" : "false").Append('\n')
            .ToString();
    }

    private static IReadOnlyList<WeightedClass> SelectedOrExcluded(ShardPlan plan, int shard) =>
        plan.IsCatchAll(shard) ? plan.ClassesNotOn(shard) : plan.ClassesOn(shard);

    private static string List(ShardPlan plan)
    {
        var text = new StringBuilder();
        foreach (var assigned in plan.Items)
        {
            foreach (var weighted in assigned.Item.Classes)
            {
                text.Append(assigned.Shard).Append(' ')
                    .Append(Timings.Format(weighted.Seconds)).Append(weighted.Measured ? " " : "* ")
                    .Append(weighted.Class.Group).Append(' ')
                    .Append(weighted.Class.Name).Append('\n');
            }
        }
        for (var shard = 1; shard <= plan.Total; shard++)
        {
            text.Append("# shard ").Append(shard).Append(": ")
                .Append(Timings.Format(plan.SecondsOn(shard))).Append(" s, ")
                .Append(plan.ClassesOn(shard).Count).Append(plan.ClassesOn(shard).Count == 1 ? " class" : " classes")
                .Append(plan.IsCatchAll(shard) ? " (catch-all)" : string.Empty).Append('\n');
        }
        text.Append("# * = no timing; estimated from the number of tests\n");
        return text.ToString();
    }

    private static string Json(ShardPlan plan, int shard)
    {
        using var buffer = new MemoryStream();
        using (var json = new Utf8JsonWriter(buffer, new JsonWriterOptions { Indented = true }))
        {
            json.WriteStartObject();
            json.WriteNumber("shard", shard);
            json.WriteNumber("total", plan.Total);
            json.WriteBoolean("catchAll", plan.IsCatchAll(shard));
            json.WriteNumber("seconds", Math.Round(plan.SecondsOn(shard), 3));
            json.WriteString("vstestFilter", FilterWriter.Vstest(plan, shard));
            json.WriteStartArray("xunitArgs");
            foreach (var argument in FilterWriter.Xunit(plan, shard))
            {
                json.WriteStringValue(argument);
            }
            json.WriteEndArray();
            json.WriteStartArray("classes");
            foreach (var weighted in plan.ClassesOn(shard))
            {
                json.WriteStartObject();
                json.WriteString("name", weighted.Class.Name);
                json.WriteString("group", weighted.Class.Group);
                json.WriteNumber("seconds", weighted.Seconds);
                json.WriteBoolean("measured", weighted.Measured);
                json.WriteEndObject();
            }
            json.WriteEndArray();
            json.WriteStartArray("excluded");
            foreach (var weighted in plan.IsCatchAll(shard) ? plan.ClassesNotOn(shard) : [])
            {
                json.WriteStringValue(weighted.Class.Name);
            }
            json.WriteEndArray();
            json.WriteEndObject();
        }
        return Encoding.UTF8.GetString(buffer.ToArray()) + "\n";
    }
}
