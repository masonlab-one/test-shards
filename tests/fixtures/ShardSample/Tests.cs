// One file on purpose: the fixture covers many shapes of test class, and is not part of the package.
namespace Sample
{
    public sealed class FastTests
    {
        [Fact]
        public void One() => Recorder.Record(this);

        [Fact]
        public void Two() => Recorder.Record(this);
    }

    public sealed class FooTests
    {
        [Fact]
        public void Runs() => Recorder.Record(this);
    }

    // Starts with FooTests: a filter for FooTests must not pick it up.
    public sealed class FooTestsMore
    {
        [Fact]
        public void Runs() => Recorder.Record(this);
    }

    public sealed class TheoryTests
    {
        [Theory]
        [InlineData(1)]
        [InlineData(2)]
        [InlineData(3)]
        public void Numbers(int value) => Recorder.Record(this, value.ToString(System.Globalization.CultureInfo.InvariantCulture));
    }

    public static class Outer
    {
        public sealed class NestedTests
        {
            [Fact]
            public void Inside() => Recorder.Record(this);
        }
    }

    public abstract class ContractTests
    {
        [Fact]
        public void Inherited() => Recorder.Record(this);
    }

    public sealed class FirstContractTests : ContractTests
    {
    }

    public sealed class SecondContractTests : ContractTests
    {
        [Fact]
        public void Own() => Recorder.Record(this);
    }

    [CollectionDefinition("Database")]
    public sealed class DatabaseCollection
    {
    }

    [Collection("Database")]
    public sealed class OrdersTests
    {
        [Fact]
        public void Saves() => Recorder.Record(this);
    }

    [Collection(typeof(DatabaseCollection))]
    public sealed class CustomersTests
    {
        [Fact]
        public void Saves() => Recorder.Record(this);
    }

    [Collection<DatabaseCollection>]
    public sealed class InvoicesTests
    {
        [Fact]
        public void Saves() => Recorder.Record(this);

        [Fact]
        public void Loads() => Recorder.Record(this);
    }

    [Collection("Queue")]
    public sealed class QueueTests
    {
        [Fact]
        public void Sends() => Recorder.Record(this);
    }
}

// Ends with "Sample.FooTests": a VSTest substring filter for Sample.FooTests would also match it.
namespace Extra.Sample
{
    public sealed class FooTests
    {
        [Fact]
        public void Runs() => global::Sample.Recorder.Record(this);
    }
}
