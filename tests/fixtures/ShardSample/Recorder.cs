using System.Runtime.CompilerServices;

namespace Sample;

public static class Recorder
{
    private static readonly Lock Gate = new();

    public static void Record(object test, string? data = null, [CallerMemberName] string method = "")
    {
        var path = Environment.GetEnvironmentVariable("SHARD_LOG") ?? throw new InvalidOperationException("SHARD_LOG is not set.");
        var line = test.GetType().FullName + "." + method + (data is null ? string.Empty : "(" + data + ")") + Environment.NewLine;
        lock (Gate)
        {
            File.AppendAllText(path, line);
        }
    }
}
