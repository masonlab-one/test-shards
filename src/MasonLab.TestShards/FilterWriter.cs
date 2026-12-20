using System.Text;

namespace MasonLab.TestShards;

/// <summary>Writes a shard of a plan as a test runner filter.</summary>
internal static class FilterWriter
{
    /// <summary>A class name that matches no test: what an empty shard runs.</summary>
    public const string NoTestPlaceholder = "NoTestInThisShard";

    /// <summary>
    /// The <c>dotnet test --filter</c> value. Shards 1 to N-1: <c>FullyQualifiedName~A.|FullyQualifiedName~B.</c>; the
    /// trailing dot stops <c>A</c> from matching <c>AB</c>. Shard N: <c>FullyQualifiedName!~A.&amp;...</c> for every class the
    /// other shards run. Filter operators in names are escaped with a backslash.
    /// </summary>
    public static string Vstest(ShardPlan plan, int shard)
    {
        ArgumentNullException.ThrowIfNull(plan);
        if (plan.IsCatchAll(shard))
        {
            var others = plan.ClassesNotOn(shard);
            return others.Count == 0
                ? "FullyQualifiedName~."
                : string.Join("&", others.Select(c => "FullyQualifiedName!~" + EscapeVstest(c.Class.Name) + "."));
        }
        var own = plan.ClassesOn(shard);
        return own.Count == 0
            ? "FullyQualifiedName=" + NoTestPlaceholder
            : string.Join("|", own.Select(c => "FullyQualifiedName~" + EscapeVstest(c.Class.Name) + "."));
    }

    /// <summary>
    /// xUnit v3 arguments for Microsoft.Testing.Platform (<c>dotnet test</c> in MTP mode, or the test executable):
    /// <c>--filter-class A B</c>, <c>--filter-not-class A B --ignore-exit-code 8</c> for the catch-all shard, or nothing
    /// when one shard runs everything. An empty shard selects a class that doesn't exist. Shards that may end up with no
    /// test pass <c>--ignore-exit-code 8</c>, because the platform otherwise fails a run with zero tests.
    /// </summary>
    public static IReadOnlyList<string> Xunit(ShardPlan plan, int shard)
    {
        ArgumentNullException.ThrowIfNull(plan);
        if (plan.IsCatchAll(shard))
        {
            var others = plan.ClassesNotOn(shard);
            return others.Count == 0 ? [] : ["--filter-not-class", .. others.Select(c => c.Class.Name), "--ignore-exit-code", "8"];
        }
        var own = plan.ClassesOn(shard);
        return own.Count == 0
            ? ["--filter-class", NoTestPlaceholder, "--ignore-exit-code", "8"]
            : ["--filter-class", .. own.Select(c => c.Class.Name)];
    }

    /// <summary>Arguments as one shell-safe line: plain tokens as they are, others in single quotes.</summary>
    public static string ShellLine(IEnumerable<string> arguments) =>
        string.Join(" ", arguments.Select(a => a.Length > 0 && a.All(IsShellSafe) ? a : "'" + a.Replace("'", "'\\''", StringComparison.Ordinal) + "'"));

    public static string EscapeVstest(string value)
    {
        ArgumentNullException.ThrowIfNull(value);
        var escaped = new StringBuilder(value.Length);
        foreach (var c in value)
        {
            if (c is '\\' or '(' or ')' or '&' or '|' or '=' or '!' or '~')
            {
                escaped.Append('\\');
            }
            escaped.Append(c);
        }
        return escaped.ToString();
    }

    private static bool IsShellSafe(char c) => char.IsAsciiLetterOrDigit(c) || c is '_' or '.' or '+' or '-' or '/' or ',' or '=' or ':';
}
