using System.Globalization;
using System.Xml;
using System.Xml.Linq;

namespace MasonLab.TestShards;

/// <summary>
/// Sums test durations per class from test reports: JUnit XML (<c>testcase classname= time=</c>), Visual Studio TRX,
/// and xUnit XML (<c>test type= time=</c>). The format is chosen by the root element, so reports can be mixed.
/// </summary>
internal static class TimingsLearner
{
    private static readonly XmlReaderSettings Settings = new() { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null };

    /// <exception cref="TestShardsException">A report is missing, is not XML, or is in an unknown format.</exception>
    public static Timings Learn(IEnumerable<string> reports)
    {
        ArgumentNullException.ThrowIfNull(reports);
        var totals = new Dictionary<string, double>(StringComparer.Ordinal);
        foreach (var path in reports)
        {
            if (!File.Exists(path))
            {
                throw new TestShardsException($"Report '{path}' does not exist.");
            }
            using var stream = File.OpenRead(path);
            Add(totals, stream, path);
        }
        return new Timings(totals);
    }

    public static void Add(Dictionary<string, double> totals, Stream report, string source)
    {
        ArgumentNullException.ThrowIfNull(totals);
        XDocument document;
        try
        {
            using var reader = XmlReader.Create(report, Settings);
            document = XDocument.Load(reader);
        }
        catch (XmlException ex)
        {
            throw new TestShardsException($"{source}: not valid XML: {ex.Message}");
        }
        var root = document.Root!;
        var times = root.Name.LocalName switch
        {
            "testsuites" or "testsuite" => JUnit(root),
            "TestRun" => Trx(root),
            "assemblies" or "assembly" => Xunit(root),
            _ => throw new TestShardsException(
                $"{source}: unknown report format <{root.Name.LocalName}>; expected JUnit (<testsuites>), TRX (<TestRun>) or xUnit XML (<assemblies>)."),
        };
        foreach (var (name, seconds) in times)
        {
            totals[name] = totals.GetValueOrDefault(name) + seconds;
        }
    }

    private static IEnumerable<(string Name, double Seconds)> JUnit(XElement root) =>
        root.DescendantsAndSelf().Where(e => e.Name.LocalName == "testcase")
            .Select(e => (Name: ClassName((string?)e.Attribute("classname")), Seconds: Seconds((string?)e.Attribute("time"))))
            .Where(t => t.Name.Length > 0);

    private static IEnumerable<(string Name, double Seconds)> Xunit(XElement root) =>
        root.DescendantsAndSelf().Where(e => e.Name.LocalName == "test")
            .Select(e => (Name: ClassName((string?)e.Attribute("type")), Seconds: Seconds((string?)e.Attribute("time"))))
            .Where(t => t.Name.Length > 0);

    /// <summary>TRX: each top-level result's duration, joined to its test definition's class by testId.</summary>
    private static IEnumerable<(string Name, double Seconds)> Trx(XElement root)
    {
        var classes = root.Descendants().Where(e => e.Name.LocalName == "UnitTest")
            .Select(e => (Id: (string?)e.Attribute("id"), Method: e.Elements().FirstOrDefault(m => m.Name.LocalName == "TestMethod")))
            .Where(t => t.Id is not null && t.Method is not null)
            .GroupBy(t => t.Id!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => ClassName((string?)g.First().Method!.Attribute("className")), StringComparer.OrdinalIgnoreCase);
        foreach (var result in root.Descendants().Where(e => e.Name.LocalName == "UnitTestResult" && e.Parent?.Name.LocalName == "Results"))
        {
            if ((string?)result.Attribute("testId") is { } id && classes.TryGetValue(id, out var name) && name.Length > 0)
            {
                yield return (name, Duration((string?)result.Attribute("duration")));
            }
        }
    }

    /// <summary>Drops an assembly qualification (<c>Ns.Class, Assembly, Version=...</c>) that some TRX writers add.</summary>
    private static string ClassName(string? value)
    {
        if (value is null)
        {
            return string.Empty;
        }
        var comma = value.IndexOf(',', StringComparison.Ordinal);
        return (comma < 0 ? value : value[..comma]).Trim();
    }

    private static double Seconds(string? value) =>
        double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var seconds) && double.IsFinite(seconds) && seconds > 0
            ? seconds
            : 0;

    private static double Duration(string? value) =>
        TimeSpan.TryParse(value, CultureInfo.InvariantCulture, out var duration) && duration > TimeSpan.Zero ? duration.TotalSeconds : 0;
}
