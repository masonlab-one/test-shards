namespace MasonLab.TestShards;

/// <summary>A test class with its expected run time.</summary>
/// <param name="Class">The class.</param>
/// <param name="Milliseconds">Expected run time, whole milliseconds so that sums and ties are exact.</param>
/// <param name="Measured">True when the time came from the timings file; false for the per-test fallback.</param>
internal sealed record WeightedClass(TestClass Class, long Milliseconds, bool Measured)
{
    public double Seconds => Milliseconds / 1000.0;
}
