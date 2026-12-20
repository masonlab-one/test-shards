namespace MasonLab.TestShards.Tests;

public sealed class ShardPlannerTests
{
    [Fact]
    public void Longest_first_balances_the_shards()
    {
        var classes = new[] { "A", "B", "C", "D", "E", "F" }.Select(n => Fixtures.Class("Ns." + n)).ToList();
        var timings = Fixtures.Seconds(("Ns.A", 8), ("Ns.B", 7), ("Ns.C", 6), ("Ns.D", 5), ("Ns.E", 4), ("Ns.F", 2));

        var plan = ShardPlanner.Plan(classes, timings, new PlanOptions(3));

        Assert.Equal([10.0, 11.0, 11.0], Enumerable.Range(1, 3).Select(plan.SecondsOn).Order());
        Assert.Equal(["Ns.A", "Ns.F"], plan.ClassesOn(1).Select(c => c.Class.Name));
    }

    [Fact]
    public void The_plan_does_not_depend_on_input_order()
    {
        var classes = Enumerable.Range(0, 40).Select(i => Fixtures.Class($"Ns.C{i:D2}", i % 3 == 0 ? "Db" : TestClass.NoGroup, i % 5 + 1)).ToList();
        var timings = Fixtures.Seconds([.. Enumerable.Range(0, 40).Where(i => i % 2 == 0).Select(i => ($"Ns.C{i:D2}", (double)(i % 7)))]);
        var expected = Describe(ShardPlanner.Plan(classes, timings, new PlanOptions(4)));

        foreach (var seed in new[] { 1, 2, 3 })
        {
            var shuffled = classes.ToList();
            new Random(seed).Shuffle(System.Runtime.InteropServices.CollectionsMarshal.AsSpan(shuffled));
            Assert.Equal(expected, Describe(ShardPlanner.Plan(shuffled, timings, new PlanOptions(4))));
        }
    }

    [Fact]
    public void Equal_weights_break_ties_by_name_and_lowest_shard()
    {
        var classes = new[] { "Ns.B", "Ns.A", "Ns.D", "Ns.C" }.Select(n => Fixtures.Class(n)).ToList();

        var plan = ShardPlanner.Plan(classes, Timings.Empty, new PlanOptions(2));

        Assert.Equal(["Ns.A", "Ns.C"], plan.ClassesOn(1).Select(c => c.Class.Name));
        Assert.Equal(["Ns.B", "Ns.D"], plan.ClassesOn(2).Select(c => c.Class.Name));
    }

    [Fact]
    public void A_collection_is_spread_over_the_shards_because_it_runs_serially()
    {
        // Four slow classes in one collection and four fast free ones: overall balance alone could stack the
        // collection on two shards, where its classes would wait for each other.
        var classes = new[] { "D1", "D2", "D3", "D4" }.Select(n => Fixtures.Class("Ns." + n, "Db"))
            .Concat(new[] { "F1", "F2", "F3", "F4" }.Select(n => Fixtures.Class("Ns." + n))).ToList();
        var timings = Fixtures.Seconds(("Ns.D1", 10), ("Ns.D2", 10), ("Ns.D3", 10), ("Ns.D4", 10),
            ("Ns.F1", 1), ("Ns.F2", 1), ("Ns.F3", 1), ("Ns.F4", 1));

        var plan = ShardPlanner.Plan(classes, timings, new PlanOptions(4));

        for (var shard = 1; shard <= 4; shard++)
        {
            Assert.Single(plan.ClassesOn(shard), c => c.Class.Group == "Db");
        }
    }

    [Fact]
    public void Keep_collections_puts_each_named_collection_on_one_shard()
    {
        var classes = new[] { "D1", "D2", "D3" }.Select(n => Fixtures.Class("Ns." + n, "Db"))
            .Concat(new[] { "Q1", "Q2" }.Select(n => Fixtures.Class("Ns." + n, "Queue")))
            .Concat(new[] { "F1", "F2", "F3" }.Select(n => Fixtures.Class("Ns." + n))).ToList();

        var plan = ShardPlanner.Plan(classes, Timings.Empty, new PlanOptions(3, KeepCollections: true));

        Assert.Single(Enumerable.Range(1, 3), s => plan.ClassesOn(s).Any(c => c.Class.Group == "Db"));
        Assert.Single(Enumerable.Range(1, 3), s => plan.ClassesOn(s).Any(c => c.Class.Group == "Queue"));
        Assert.Equal(3, plan.ClassesOn(plan.Items.Single(i => i.Item.Classes.Count == 3).Shard).Count);
    }

    [Fact]
    public void Every_class_runs_on_exactly_one_shard_and_the_last_shard_catches_the_rest()
    {
        var classes = Enumerable.Range(0, 25).Select(i => Fixtures.Class($"Ns.C{i}", tests: i % 4 + 1)).ToList();

        foreach (var total in new[] { 1, 2, 3, 7, 30 })
        {
            var plan = ShardPlanner.Plan(classes, Timings.Empty, new PlanOptions(total));
            var running = Fixtures.ShardsRunning(plan, classes.Select(c => c.Name).Append("Ns.AddedLater"));

            Assert.All(running.Values, shards => Assert.Single(shards));
            Assert.Equal([total], running["Ns.AddedLater"]);
        }
    }

    [Fact]
    public void Unknown_classes_weigh_half_a_second_per_test_by_default()
    {
        var classes = new[] { Fixtures.Class("Ns.Known", tests: 9), Fixtures.Class("Ns.New", tests: 4), Fixtures.Class("Ns.Empty", tests: 0) };

        var plan = ShardPlanner.Plan(classes, Fixtures.Seconds(("Ns.Known", 3.25)), new PlanOptions(1));
        var weights = plan.ClassesOn(1).ToDictionary(c => c.Class.Name);

        Assert.Equal((3.25, true), (weights["Ns.Known"].Seconds, weights["Ns.Known"].Measured));
        Assert.Equal((2.0, false), (weights["Ns.New"].Seconds, weights["Ns.New"].Measured));
        Assert.Equal(0.5, weights["Ns.Empty"].Seconds);
        Assert.Equal((9 + 4 + 1) * 0.25, ShardPlanner.Plan(classes, Timings.Empty, new PlanOptions(1, SecondsPerTest: 0.25)).SecondsOn(1));
    }

    [Fact]
    public void Classes_a_substring_filter_cannot_tell_apart_share_a_shard()
    {
        var classes = new[] { "Sample.FooTests", "Extra.Sample.FooTests", "Sample.FooTests.Inner", "Sample.FooTestsMore", "A", "B", "C" }
            .Select(n => Fixtures.Class(n)).ToList();

        var plan = ShardPlanner.Plan(classes, Timings.Empty, new PlanOptions(4));
        var shardOf = plan.Items.SelectMany(i => i.Item.Classes.Select(c => (c.Class.Name, i.Shard))).ToDictionary(p => p.Name, p => p.Shard);

        Assert.Equal(shardOf["Sample.FooTests"], shardOf["Extra.Sample.FooTests"]);
        Assert.Equal(shardOf["Sample.FooTests"], shardOf["Sample.FooTests.Inner"]);
        Assert.Single(plan.Items, i => i.Item.Classes.Any(c => c.Class.Name == "Sample.FooTestsMore") && i.Item.Classes.Count == 1);
    }

    [Fact]
    public void Duplicate_names_count_once()
    {
        var plan = ShardPlanner.Plan([Fixtures.Class("Ns.A"), Fixtures.Class("Ns.A")], Timings.Empty, new PlanOptions(2));

        Assert.Single(plan.Items);
    }

    [Fact]
    public void Rejects_bad_options()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ShardPlanner.Plan([], Timings.Empty, new PlanOptions(0)));
        Assert.Throws<ArgumentOutOfRangeException>(() => ShardPlanner.Plan([], Timings.Empty, new PlanOptions(2, SecondsPerTest: -1)));
    }

    private static string Describe(ShardPlan plan) =>
        string.Join("\n", plan.Items.SelectMany(i => i.Item.Classes.Select(c => $"{i.Shard} {c.Milliseconds} {c.Class.Group} {c.Class.Name}")));
}
