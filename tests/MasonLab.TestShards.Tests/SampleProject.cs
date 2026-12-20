using System.Diagnostics;
using System.Reflection;
using System.Runtime.Versioning;

namespace MasonLab.TestShards.Tests;

/// <summary>
/// The xUnit v3 project in tests/fixtures/ShardSample, copied out of the repository (so the repository's global.json and
/// build files don't apply) and built twice for the running target framework: once as a Microsoft.Testing.Platform
/// executable and once for VSTest. Built once per test run and shared by the end-to-end test classes.
/// </summary>
public sealed class SampleProject : IAsyncLifetime
{
    private readonly string root = Path.Combine(Path.GetTempPath(), "test-shards-e2e-" + Guid.NewGuid().ToString("N"));

    public static string TargetFramework { get; } =
        "net" + new FrameworkName(typeof(SampleProject).Assembly.GetCustomAttribute<TargetFrameworkAttribute>()!.FrameworkName).Version.ToString(2);

    public static string Dotnet { get; } = Environment.GetEnvironmentVariable("DOTNET_HOST_PATH") is { Length: > 0 } host ? host : "dotnet";

    public string MtpDirectory => Path.Combine(root, "mtp");

    public string VstestDirectory => Path.Combine(root, "vstest");

    public string MtpAssembly => Assembly(MtpDirectory);

    public string VstestAssembly => Assembly(VstestDirectory);

    /// <summary>MSBuild properties for the VSTest copy: this target framework, and the platform runner off.</summary>
    public static string[] VstestProperties { get; } =
        ["-p:FixtureTargetFramework=" + TargetFramework, "-p:UseMicrosoftTestingPlatformRunner=false", "-p:IsTestingPlatformApplication=false"];

    public async ValueTask InitializeAsync()
    {
        var source = Path.Combine(RepoRoot(), "tests", "fixtures", "ShardSample");
        Copy(source, MtpDirectory);
        Copy(source, VstestDirectory);
        await Task.WhenAll(
            Build(MtpDirectory, []),
            Build(VstestDirectory, VstestProperties));
    }

    public ValueTask DisposeAsync()
    {
        try
        {
            Directory.Delete(root, recursive: true);
        }
        catch (IOException)
        {
            // A test host may still hold a file; the temp folder is cleaned up eventually.
        }
        return ValueTask.CompletedTask;
    }

    public static async Task<(int Code, string Output)> RunAsync(string workingDirectory, IReadOnlyDictionary<string, string> environment, params string[] args)
    {
        var start = new ProcessStartInfo(Dotnet) { WorkingDirectory = workingDirectory, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var arg in args)
        {
            start.ArgumentList.Add(arg);
        }
        foreach (var (name, value) in environment)
        {
            start.Environment[name] = value;
        }
        // Keep the child away from this test run's own platform settings.
        start.Environment.Remove("TESTINGPLATFORM_EXPERIMENTAL_VSTEST_RUNSETTINGS");
        start.Environment["DOTNET_CLI_TELEMETRY_OPTOUT"] = "1";
        start.Environment["DOTNET_NOLOGO"] = "1";
        using var process = Process.Start(start)!;
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(5));
        await process.WaitForExitAsync(timeout.Token);
        return (process.ExitCode, await output + await error);
    }

    private static async Task Build(string directory, string[] properties)
    {
        var (code, output) = await RunAsync(directory, new Dictionary<string, string>(),
            ["build", "-c", "Release", "-p:FixtureTargetFramework=" + TargetFramework, .. properties]);
        Assert.True(code == 0, "Building the sample project failed:\n" + output);
    }

    private static string Assembly(string directory) => Path.Combine(directory, "bin", "Release", TargetFramework, "ShardSample.dll");

    private static void Copy(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var file in Directory.EnumerateFiles(from).Where(f => f.EndsWith(".cs", StringComparison.Ordinal) || f.EndsWith("proj", StringComparison.Ordinal) || f.EndsWith(".props", StringComparison.Ordinal)))
        {
            File.Copy(file, Path.Combine(to, Path.GetFileName(file)));
        }
    }

    private static string RepoRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !directory.EnumerateFiles("*.slnx").Any())
        {
            directory = directory.Parent;
        }
        return directory?.FullName ?? throw new InvalidOperationException("No .slnx found above the test output.");
    }
}
