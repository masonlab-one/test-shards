namespace MasonLab.TestShards.Tests;

public sealed class ClassDiscoveryTests
{
    [Fact]
    public void Finds_test_classes_with_their_collections_and_test_counts()
    {
        var classes = Discover("""
            using Xunit;
            namespace Shop
            {
                public sealed class OrdersTests
                {
                    [Fact] public void Saves() { }
                    [Theory, InlineData(1), InlineData(2)] public void Counts(int n) { }
                    public void Helper() { }
                }
                [Collection("Database")] public sealed class CustomersTests { [Fact] public void A() { } }
                [Collection(typeof(DatabaseCollection))] public sealed class InvoicesTests { [Fact] public void A() { } }
                [Collection<DatabaseCollection>] public sealed class PaymentsTests { [Fact] public void A() { } }
                [Collection(typeof(Undefined))] public sealed class RefundsTests { [Fact] public void A() { } }
                [CollectionDefinition("Database")] public sealed class DatabaseCollection { }
                public sealed class Undefined { }
                public static class Outer
                {
                    public sealed class NestedTests { [Fact] public void A() { } }
                }
                public sealed class NotATestClass { public void A() { } }
            }
            """);

        Assert.Equal(
            [
                "Shop.CustomersTests Database 1",
                "Shop.InvoicesTests Database 1",
                "Shop.OrdersTests - 2",
                "Shop.Outer+NestedTests - 1",
                "Shop.PaymentsTests Database 1",
                "Shop.RefundsTests Shop.Undefined 1",
            ],
            classes);
    }

    [Fact]
    public void Counts_inherited_tests_skips_abstract_and_generic_classes()
    {
        var classes = Discover("""
            using Xunit;
            public abstract class ContractTests { [Fact] public void Inherited() { } }
            [Collection("Shared")] public abstract class SharedBase { [Fact] public void A() { } }
            public sealed class FirstTests : ContractTests { }
            public sealed class SecondTests : ContractTests { [Fact] public void Own() { } }
            public sealed class FromSharedTests : SharedBase { }
            public class GenericTests<T> { [Fact] public void A() { } }
            public static class StaticTests { [Fact] public static void A() { } }
            """);

        Assert.Equal(["FirstTests - 1", "FromSharedTests Shared 1", "SecondTests - 2"], classes);
    }

    [Fact]
    public void Attributes_derived_from_fact_count_and_so_do_mstest_and_nunit()
    {
        var classes = Discover("""
            public sealed class RetryFactAttribute : Xunit.FactAttribute { }
            public sealed class SlowAttribute : Xunit.TheoryAttribute { }
            public sealed class CustomTests { [RetryFact] public void A() { } [Slow] public void B() { } }
            [Microsoft.VisualStudio.TestTools.UnitTesting.TestClass]
            public sealed class MsTests { [Microsoft.VisualStudio.TestTools.UnitTesting.TestMethod] public void A() { } }
            public sealed class NUnitTests { [NUnit.Framework.Test] public void A() { } [NUnit.Framework.TestCase(1)] public void B(int n) { } }
            """);

        Assert.Equal(["CustomTests - 2", "MsTests - 1", "NUnitTests - 2"], classes);
    }

    [Theory]
    [InlineData("[assembly: Xunit.CollectionBehavior(DisableTestParallelization = true)]")]
    [InlineData("[assembly: Xunit.CollectionBehavior(Xunit.CollectionBehavior.CollectionPerAssembly)]")]
    public void An_assembly_without_parallel_collections_is_one_group(string attribute)
    {
        var classes = Discover(attribute + """

            [Xunit.Collection("Database")] public sealed class ATests { [Xunit.Fact] public void A() { } }
            public sealed class BTests { [Xunit.Fact] public void A() { } }
            """);

        Assert.Equal(["ATests * 1", "BTests * 1"], classes);
    }

    [Fact]
    public void Per_class_collections_keep_the_default_groups()
    {
        var classes = Discover("""
            [assembly: Xunit.CollectionBehavior(Xunit.CollectionBehavior.CollectionPerClass)]
            public sealed class ATests { [Xunit.Fact] public void A() { } }
            """);

        Assert.Equal(["ATests - 1"], classes);
    }

    [Fact]
    public void Remembers_the_assembly_name()
    {
        var path = Compiler.Compile("public sealed class ATests { [Xunit.Fact] public void A() { } }", "Billing.Tests");
        try
        {
            Assert.Equal("Billing.Tests", Assert.Single(ClassDiscovery.Read(path)).Assembly);
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public void Missing_files_and_non_assemblies_are_expected_failures()
    {
        var text = Fixtures.TempFile("not an assembly");
        try
        {
            Assert.Contains("does not exist", Assert.Throws<TestShardsException>(() => ClassDiscovery.Read("/no/such.dll")).Message, StringComparison.Ordinal);
            Assert.Contains("is not a .NET assembly", Assert.Throws<TestShardsException>(() => ClassDiscovery.Read(text)).Message, StringComparison.Ordinal);
        }
        finally
        {
            File.Delete(text);
        }
    }

    private static List<string> Discover(string source)
    {
        var path = Compiler.Compile(source);
        try
        {
            return [.. ClassDiscovery.Read(path).Select(c => $"{c.Name} {c.Group} {c.TestCount}").Order(StringComparer.Ordinal)];
        }
        finally
        {
            File.Delete(path);
        }
    }
}
