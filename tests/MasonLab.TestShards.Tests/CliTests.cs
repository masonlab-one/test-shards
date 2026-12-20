namespace MasonLab.TestShards.Tests;

public sealed class CliTests
{
    [Fact]
    public void Plan_prints_the_vstest_filter_by_default()
    {
        var classes = Fixtures.TempFile("Ns.A\nNs.B Database\n# comment\n\nNs.C\n");
        var timings = Fixtures.TempFile("3 Ns.A\n2 Ns.B\n1 Ns.C\n");
        try
        {
            var (code, output, _) = Run("plan", "--classes", classes, "--timings", timings, "--shard", "1", "--total", "2");

            Assert.Equal(0, code);
            Assert.Equal("FullyQualifiedName~Ns.A.\n", output);
            Assert.Equal("--filter-not-class Ns.A --ignore-exit-code 8\n", Run("plan", "--classes", classes, "-t", timings, "-i", "2", "-n", "2", "-f", "xunit").Output);
            Assert.Equal("Ns.A\n", Run("plan", "--classes", classes, "-t", timings, "-i", "2", "-n", "2", "-f", "classes").Output);
        }
        finally
        {
            File.Delete(classes);
            File.Delete(timings);
        }
    }

    [Fact]
    public void List_shows_every_class_with_its_shard_and_a_summary()
    {
        var classes = Fixtures.TempFile("Ns.A\nNs.B Database\nNs.C\n");
        var timings = Fixtures.TempFile("3 Ns.A\n2 Ns.B\n");
        try
        {
            var output = Run("plan", "--classes", classes, "-t", timings, "-i", "1", "-n", "2", "-f", "list").Output;

            Assert.Equal(
                """
                1 3.0 - Ns.A
                2 0.5* - Ns.C
                2 2.0 Database Ns.B
                # shard 1: 3.0 s, 1 class
                # shard 2: 2.5 s, 2 classes (catch-all)
                # * = no timing; estimated from the number of tests

                """.ReplaceLineEndings("\n"),
                output);
        }
        finally
        {
            File.Delete(classes);
            File.Delete(timings);
        }
    }

    [Fact]
    public void Github_output_gets_every_value_and_json_describes_the_shard()
    {
        var classes = Fixtures.TempFile("Ns.A\nNs.B\n");
        var outputs = Fixtures.TempFile(string.Empty);
        try
        {
            var json = Run("plan", "--classes", classes, "-i", "2", "-n", "2", "-f", "json", "--github-output", outputs).Output;

            Assert.Equal(
                "vstest-filter=FullyQualifiedName!~Ns.A.\nxunit-args=--filter-not-class Ns.A --ignore-exit-code 8\nclasses=1\nseconds=0.5\ncatch-all=true\n",
                File.ReadAllText(outputs));
            Assert.Contains("\"catchAll\": true", json, StringComparison.Ordinal);
            Assert.Contains("\"excluded\": [\n    \"Ns.A\"\n  ]", json.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        }
        finally
        {
            File.Delete(classes);
            File.Delete(outputs);
        }
    }

    [Fact]
    public void Learn_writes_timings_and_keeps_previous_ones()
    {
        var report = Fixtures.TempFile("""<testsuites><testcase classname="Ns.A" time="1.5" /></testsuites>""", ".xml");
        var previous = Fixtures.TempFile("9 Ns.A\n4 Ns.Gone\n");
        var written = Path.ChangeExtension(Fixtures.TempFile(string.Empty), ".json");
        try
        {
            Assert.Equal("1.5 Ns.A\n", Run("learn", report).Output);
            Assert.Equal("4.0 Ns.Gone\n1.5 Ns.A\n", Run("learn", report, "--previous", previous).Output);
            Assert.Equal(0, Run("learn", report, "--json", "-o", written).Code);
            Assert.Equal("1.5 Ns.A\n", Timings.Load(written).ToText());
        }
        finally
        {
            File.Delete(report);
            File.Delete(previous);
            File.Delete(written);
        }
    }

    [Theory]
    [InlineData("test-shards: --shard 3 is more than --total 2.", "plan", "--classes", "x", "-i", "3", "-n", "2")]
    [InlineData("test-shards: Give at least one test assembly, or --classes.", "plan", "-i", "1", "-n", "2")]
    [InlineData("test-shards: Option '--shard' is required.", "plan", "x.dll", "-n", "2")]
    [InlineData("test-shards: Cannot parse argument 'tap' for option '--format'", "plan", "x.dll", "-i", "1", "-n", "2", "-f", "tap")]
    public void Usage_errors_exit_with_2(string message, params string[] args)
    {
        var (code, _, error) = Run(args);

        Assert.Equal(2, code);
        Assert.StartsWith(message, error, StringComparison.Ordinal);
    }

    [Fact]
    public void Missing_files_exit_with_1_and_one_line()
    {
        var (code, _, error) = Run("plan", "/no/such/Tests.dll", "-i", "1", "-n", "2");

        Assert.Equal(1, code);
        Assert.Equal("test-shards: Test assembly '/no/such/Tests.dll' does not exist. Build the test project first.\n", error.ReplaceLineEndings("\n"));
    }

    private static (int Code, string Output, string Error) Run(params string[] args)
    {
        using var output = new StringWriter { NewLine = "\n" };
        using var error = new StringWriter { NewLine = "\n" };
        var code = TestShardsCli.Run(args, output, error);
        return (code, output.ToString(), error.ToString());
    }
}
