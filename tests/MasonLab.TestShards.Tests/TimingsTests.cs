namespace MasonLab.TestShards.Tests;

public sealed class TimingsTests
{
    [Fact]
    public void Reads_seconds_name_lines_with_comments_and_crlf()
    {
        var timings = Timings.Parse("# measured\r\n51.4 Checkout.PaymentTests\r\n\r\n  0.25   Search.IndexTests  \n");

        Assert.Equal(2, timings.Count);
        Assert.True(timings.TryGet(Fixtures.Class("Checkout.PaymentTests"), out var seconds));
        Assert.Equal(51.4, seconds);
    }

    [Fact]
    public void Reads_a_json_object()
    {
        var timings = Timings.Parse("""{ "Ns.A": 1.5, "Ns.B+Inner": 0 }""");

        Assert.True(timings.TryGet(Fixtures.Class("Ns.B+Inner"), out var seconds));
        Assert.Equal(0, seconds);
    }

    [Fact]
    public void A_name_may_leave_out_the_assembly_prefix()
    {
        var timings = Timings.Parse("4 Search.IndexTests\n");

        Assert.True(timings.TryGet(Fixtures.Class("Shop.Tests.Search.IndexTests", assembly: "Shop.Tests"), out var seconds));
        Assert.Equal(4, seconds);
        Assert.False(timings.TryGet(Fixtures.Class("Other.Search.IndexTests", assembly: "Shop.Tests"), out _));
    }

    [Theory]
    [InlineData("1.5\n", "timings:1: expected 'seconds name', got '1.5'.")]
    [InlineData("x Ns.A\n", "timings:1: expected 'seconds name', got 'x Ns.A'.")]
    [InlineData("# ok\n-1 Ns.A\n", "timings:2: expected 'seconds name', got '-1 Ns.A'.")]
    [InlineData("1 Ns.A extra\n", "timings:1: expected 'seconds name', got '1 Ns.A extra'.")]
    [InlineData("""{ "Ns.A": "fast" }""", "timings: 'Ns.A' must be a number of seconds, zero or more.")]
    [InlineData("""{ "Ns.A": -2 }""", "timings: 'Ns.A' must be a number of seconds, zero or more.")]
    public void Malformed_files_name_the_line(string text, string message)
    {
        Assert.Equal(message, Assert.Throws<TestShardsException>(() => Timings.Parse(text)).Message);
    }

    [Fact]
    public void Broken_json_is_reported()
    {
        Assert.StartsWith("timings: not valid JSON", Assert.Throws<TestShardsException>(() => Timings.Parse("{ nope")).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Writes_slowest_first_then_by_name_and_reads_back()
    {
        var timings = Fixtures.Seconds(("Ns.B", 2), ("Ns.A", 2), ("Ns.C", 10.12345), ("Ns.D", 0.0004));

        Assert.Equal("10.123 Ns.C\n2.0 Ns.A\n2.0 Ns.B\n0.0 Ns.D\n", timings.ToText());
        Assert.Equal(timings.ToText(), Timings.Parse(timings.ToJson()).ToText());
        Assert.Equal(timings.ToText(), Timings.Parse(timings.ToText()).ToText());
    }

    [Fact]
    public void Newer_timings_replace_older_and_keep_the_rest()
    {
        var merged = Fixtures.Seconds(("Ns.A", 1), ("Ns.B", 2)).With(Fixtures.Seconds(("Ns.B", 5), ("Ns.C", 3)));

        Assert.Equal("5.0 Ns.B\n3.0 Ns.C\n1.0 Ns.A\n", merged.ToText());
    }

    [Fact]
    public void A_missing_file_is_an_expected_failure()
    {
        Assert.Throws<TestShardsException>(() => Timings.Load("/no/such/timings.txt"));
    }
}
