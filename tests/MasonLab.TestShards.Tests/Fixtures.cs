namespace MasonLab.TestShards.Tests;

internal static class Fixtures
{
    public static TestClass Class(string name, string group = TestClass.NoGroup, int tests = 1, string assembly = "") =>
        new(name, group, tests, assembly);

    public static Timings Seconds(params (string Name, double Seconds)[] values) =>
        new(values.ToDictionary(v => v.Name, v => v.Seconds));

    /// <summary>Every class of the plan with the shards whose filter selects it, the catch-all included.</summary>
    public static Dictionary<string, List<int>> ShardsRunning(ShardPlan plan, IEnumerable<string> allClasses)
    {
        var running = allClasses.ToDictionary(c => c, _ => new List<int>(), StringComparer.Ordinal);
        for (var shard = 1; shard <= plan.Total; shard++)
        {
            var own = plan.ClassesOn(shard).Select(c => c.Class.Name).ToHashSet(StringComparer.Ordinal);
            var excluded = plan.ClassesNotOn(shard).Select(c => c.Class.Name).ToHashSet(StringComparer.Ordinal);
            foreach (var name in running.Keys)
            {
                if (plan.IsCatchAll(shard) ? !excluded.Contains(name) : own.Contains(name))
                {
                    running[name].Add(shard);
                }
            }
        }
        return running;
    }

    public static string TempFile(string content, string extension = ".txt")
    {
        var path = Path.Combine(Path.GetTempPath(), "test-shards-" + Guid.NewGuid().ToString("N") + extension);
        File.WriteAllText(path, content);
        return path;
    }
}
