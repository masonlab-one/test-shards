using System.Text;

namespace MasonLab.TestShards.Tests;

public sealed class TimingsLearnerTests
{
    [Fact]
    public void Sums_junit_test_cases_per_class()
    {
        const string junit = """
            <?xml version="1.0" encoding="utf-8"?>
            <testsuites>
              <testsuite name="Shop.Tests">
                <testcase classname="Shop.OrdersTests" name="Saves" time="1.25" />
                <testcase classname="Shop.OrdersTests" name="Loads" time="0.75" />
                <testcase classname="Shop.Outer+NestedTests" name="Inside" time="0.5" />
                <testcase classname="Shop.NoTimeTests" name="Runs" />
                <testcase name="NoClass" time="9" />
              </testsuite>
            </testsuites>
            """;

        Assert.Equal("2.0 Shop.OrdersTests\n0.5 Shop.Outer+NestedTests\n0.0 Shop.NoTimeTests\n", Learn(junit));
    }

    [Fact]
    public void Reads_a_single_junit_testsuite_root()
    {
        Assert.Equal("3.0 Ns.A\n", Learn("""<testsuite><testcase classname="Ns.A" name="x" time="3" /></testsuite>"""));
    }

    [Fact]
    public void Joins_trx_results_to_their_class_and_ignores_inner_results()
    {
        const string trx = """
            <?xml version="1.0" encoding="utf-8"?>
            <TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
              <Results>
                <UnitTestResult testId="aaaa" testName="Saves" duration="00:00:01.5000000">
                  <InnerResults>
                    <UnitTestResult testId="aaaa" duration="00:00:01.0000000" />
                  </InnerResults>
                </UnitTestResult>
                <UnitTestResult testId="bbbb" testName="Loads" duration="00:00:00.2500000" />
                <UnitTestResult testId="cccc" testName="Other" duration="00:00:02" />
                <UnitTestResult testId="unknown" testName="Lost" duration="00:00:09" />
              </Results>
              <TestDefinitions>
                <UnitTest name="Saves" id="aaaa"><TestMethod className="Shop.OrdersTests" name="Saves" /></UnitTest>
                <UnitTest name="Loads" id="BBBB"><TestMethod className="Shop.OrdersTests" name="Loads" /></UnitTest>
                <UnitTest name="Other" id="cccc"><TestMethod className="Shop.OtherTests, Shop.Tests, Version=1.0.0.0" name="Other" /></UnitTest>
              </TestDefinitions>
            </TestRun>
            """;

        Assert.Equal("2.0 Shop.OtherTests\n1.75 Shop.OrdersTests\n", Learn(trx));
    }

    [Fact]
    public void Reads_xunit_xml()
    {
        const string xunit = """
            <assemblies>
              <assembly name="Shop.Tests.dll">
                <collection name="Database">
                  <test name="Saves" type="Shop.OrdersTests" method="Saves" time="0.125" result="Pass" />
                  <test name="Loads" type="Shop.OrdersTests" method="Loads" time="0.125" result="Pass" />
                </collection>
              </assembly>
            </assemblies>
            """;

        Assert.Equal("0.25 Shop.OrdersTests\n", Learn(xunit));
    }

    [Fact]
    public void Adds_up_across_reports()
    {
        var totals = new Dictionary<string, double>();
        TimingsLearner.Add(totals, Stream("""<testsuites><testcase classname="Ns.A" time="1" /></testsuites>"""), "one");
        TimingsLearner.Add(totals, Stream("""<testsuites><testcase classname="Ns.A" time="2" /></testsuites>"""), "two");

        Assert.Equal(3, totals["Ns.A"]);
    }

    [Theory]
    [InlineData("<html />", "report.xml: unknown report format <html>; expected JUnit (<testsuites>), TRX (<TestRun>) or xUnit XML (<assemblies>).")]
    [InlineData("not xml", "report.xml: not valid XML")]
    [InlineData("<!DOCTYPE x [<!ENTITY e 'boom'>]><testsuites />", "report.xml: not valid XML")]
    public void Refuses_what_it_cannot_read(string content, string message)
    {
        var error = Assert.Throws<TestShardsException>(() => TimingsLearner.Add([], Stream(content), "report.xml"));

        Assert.StartsWith(message, error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_missing_report_is_an_expected_failure()
    {
        Assert.Throws<TestShardsException>(() => TimingsLearner.Learn(["/no/such/report.xml"]));
    }

    private static string Learn(string report)
    {
        var path = Fixtures.TempFile(report, ".xml");
        try
        {
            return TimingsLearner.Learn([path]).ToText();
        }
        finally
        {
            File.Delete(path);
        }
    }

    private static MemoryStream Stream(string text) => new(Encoding.UTF8.GetBytes(text));
}
