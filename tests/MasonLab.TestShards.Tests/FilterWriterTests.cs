namespace MasonLab.TestShards.Tests;

public sealed class FilterWriterTests
{
    private static readonly ShardPlan Plan = ShardPlanner.Plan(
        [Fixtures.Class("Ns.A"), Fixtures.Class("Ns.Outer+Nested"), Fixtures.Class("Ns.C")],
        Fixtures.Seconds(("Ns.A", 3), ("Ns.Outer+Nested", 2), ("Ns.C", 1)),
        new PlanOptions(3));

    [Fact]
    public void Own_shards_select_their_classes_with_a_trailing_dot()
    {
        Assert.Equal("FullyQualifiedName~Ns.A.", FilterWriter.Vstest(Plan, 1));
        Assert.Equal("FullyQualifiedName~Ns.Outer+Nested.", FilterWriter.Vstest(Plan, 2));
        Assert.Equal(["--filter-class", "Ns.A"], FilterWriter.Xunit(Plan, 1));
    }

    [Fact]
    public void The_last_shard_excludes_what_the_others_run()
    {
        Assert.Equal("FullyQualifiedName!~Ns.A.&FullyQualifiedName!~Ns.Outer+Nested.", FilterWriter.Vstest(Plan, 3));
        Assert.Equal(["--filter-not-class", "Ns.A", "Ns.Outer+Nested", "--ignore-exit-code", "8"], FilterWriter.Xunit(Plan, 3));
    }

    [Fact]
    public void Several_classes_are_joined_with_or()
    {
        var plan = ShardPlanner.Plan([Fixtures.Class("Ns.B"), Fixtures.Class("Ns.A")], Timings.Empty, new PlanOptions(1 + 1));
        var both = ShardPlanner.Plan(
            [Fixtures.Class("Ns.B"), Fixtures.Class("Ns.A"), Fixtures.Class("Ns.C"), Fixtures.Class("Ns.D"), Fixtures.Class("Ns.E")],
            Fixtures.Seconds(("Ns.A", 1), ("Ns.B", 1), ("Ns.C", 2), ("Ns.D", 2), ("Ns.E", 2)),
            new PlanOptions(3));

        Assert.Equal("FullyQualifiedName~Ns.A.", FilterWriter.Vstest(plan, 1));
        Assert.Equal("FullyQualifiedName~Ns.A.|FullyQualifiedName~Ns.C.", FilterWriter.Vstest(both, 1));
        Assert.Equal(["--filter-class", "Ns.B", "Ns.D"], FilterWriter.Xunit(both, 2));
    }

    [Fact]
    public void Empty_shards_select_nothing_and_one_shard_runs_everything()
    {
        var plan = ShardPlanner.Plan([Fixtures.Class("Ns.A")], Timings.Empty, new PlanOptions(3));
        var single = ShardPlanner.Plan([Fixtures.Class("Ns.A")], Timings.Empty, new PlanOptions(1));

        Assert.Equal("FullyQualifiedName=NoTestInThisShard", FilterWriter.Vstest(plan, 2));
        Assert.Equal(["--filter-class", "NoTestInThisShard", "--ignore-exit-code", "8"], FilterWriter.Xunit(plan, 2));
        Assert.Equal("FullyQualifiedName~.", FilterWriter.Vstest(single, 1));
        Assert.Empty(FilterWriter.Xunit(single, 1));
    }

    [Theory]
    [InlineData("Ns.Plain", "Ns.Plain")]
    [InlineData("Ns.Outer+Inner", "Ns.Outer+Inner")]
    [InlineData("Ns.Generic`1", "Ns.Generic`1")]
    [InlineData(@"Ns.Odd(1)&|=!~\", @"Ns.Odd\(1\)\&\|\=\!\~\\")]
    public void Escapes_vstest_operators(string name, string escaped)
    {
        Assert.Equal(escaped, FilterWriter.EscapeVstest(name));
    }

    [Fact]
    public void Shell_line_quotes_only_what_needs_it()
    {
        Assert.Equal("--filter-class Ns.Outer+Inner 'Ns.Generic`1' 'it'\\''s'", FilterWriter.ShellLine(["--filter-class", "Ns.Outer+Inner", "Ns.Generic`1", "it's"]));
    }
}
