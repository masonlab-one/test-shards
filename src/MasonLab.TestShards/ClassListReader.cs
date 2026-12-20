namespace MasonLab.TestShards;

/// <summary>
/// Reads test classes from a text file instead of an assembly: one class per line as <c>Namespace.Class</c>, optionally
/// followed by whitespace and a group (collection) name. Blank lines and lines starting with <c>#</c> are skipped.
/// </summary>
internal static class ClassListReader
{
    /// <exception cref="TestShardsException">The file is missing.</exception>
    public static IReadOnlyList<TestClass> Read(string path)
    {
        if (!File.Exists(path))
        {
            throw new TestShardsException($"Class list '{path}' does not exist.");
        }
        return Parse(File.ReadAllLines(path));
    }

    public static IReadOnlyList<TestClass> Parse(IEnumerable<string> lines)
    {
        var classes = new List<TestClass>();
        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (line.Length == 0 || line[0] == '#')
            {
                continue;
            }
            var parts = line.Split((char[]?)null, 2, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            classes.Add(new TestClass(parts[0], parts.Length > 1 ? parts[1] : TestClass.NoGroup, 1, string.Empty));
        }
        return classes;
    }
}
