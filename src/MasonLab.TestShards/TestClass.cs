namespace MasonLab.TestShards;

/// <summary>A test class found in a test assembly or read from a class list.</summary>
/// <param name="Name">The full class name as test runners report it: <c>Namespace.Outer+Inner</c>.</param>
/// <param name="Group">The collection key: classes in one group run one after another inside a shard.</param>
/// <param name="TestCount">Test methods counted (declared and inherited), used for the fallback weight.</param>
/// <param name="Assembly">The simple name of the assembly the class came from, or empty.</param>
internal sealed record TestClass(string Name, string Group, int TestCount, string Assembly)
{
    /// <summary>The group of classes that run in parallel with every other class (xUnit's default).</summary>
    public const string NoGroup = "-";
}
