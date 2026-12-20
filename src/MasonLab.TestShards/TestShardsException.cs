namespace MasonLab.TestShards;

// Internal on purpose: the tool has no public API, and the exception never leaves the process.
#pragma warning disable S3871
/// <summary>An expected failure (missing file, unreadable report): printed as one line, exit code 1.</summary>
internal sealed class TestShardsException : Exception
{
    public TestShardsException()
    {
    }

    public TestShardsException(string message)
        : base(message)
    {
    }

    public TestShardsException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}
