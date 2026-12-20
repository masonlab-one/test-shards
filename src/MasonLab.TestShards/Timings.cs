using System.Globalization;
using System.Text.Json;

namespace MasonLab.TestShards;

/// <summary>
/// Seconds per test class. The file is either text, one <c>seconds name</c> pair per line (<c>#</c> starts a comment),
/// or a JSON object <c>{ "Namespace.Class": 12.5 }</c>. A name may leave out its assembly's name as a prefix.
/// </summary>
internal sealed class Timings
{
    private readonly Dictionary<string, double> seconds;

    public Timings(IReadOnlyDictionary<string, double> seconds)
    {
        this.seconds = new Dictionary<string, double>(seconds, StringComparer.Ordinal);
    }

    public static Timings Empty { get; } = new(new Dictionary<string, double>());

    public int Count => seconds.Count;

    /// <exception cref="TestShardsException">The file is missing or malformed.</exception>
    public static Timings Load(string path)
    {
        if (!File.Exists(path))
        {
            throw new TestShardsException($"Timings file '{path}' does not exist.");
        }
        return Parse(File.ReadAllText(path), path);
    }

    public static Timings Parse(string text, string source = "timings")
    {
        ArgumentNullException.ThrowIfNull(text);
        return text.TrimStart().StartsWith('{') ? ParseJson(text, source) : ParseText(text, source);
    }

    /// <summary>The seconds for <paramref name="testClass"/>, trying its full name, then the name without the assembly prefix.</summary>
    public bool TryGet(TestClass testClass, out double value)
    {
        ArgumentNullException.ThrowIfNull(testClass);
        if (seconds.TryGetValue(testClass.Name, out value))
        {
            return true;
        }
        var prefix = testClass.Assembly + ".";
        return testClass.Assembly.Length > 0
            && testClass.Name.StartsWith(prefix, StringComparison.Ordinal)
            && seconds.TryGetValue(testClass.Name[prefix.Length..], out value);
    }

    /// <summary>These timings, with every class in <paramref name="newer"/> taking its newer value.</summary>
    public Timings With(Timings newer)
    {
        ArgumentNullException.ThrowIfNull(newer);
        var merged = new Dictionary<string, double>(seconds, StringComparer.Ordinal);
        foreach (var (name, value) in newer.seconds)
        {
            merged[name] = value;
        }
        return new Timings(merged);
    }

    /// <summary>The timings as <c>seconds name</c> lines, slowest first, then by name.</summary>
    public string ToText()
    {
        var text = new System.Text.StringBuilder();
        foreach (var (name, value) in Sorted())
        {
            text.Append(Format(value)).Append(' ').Append(name).Append('\n');
        }
        return text.ToString();
    }

    /// <summary>The timings as a JSON object, slowest first, then by name.</summary>
    public string ToJson()
    {
        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer, new JsonWriterOptions { Indented = true }))
        {
            writer.WriteStartObject();
            foreach (var (name, value) in Sorted())
            {
                writer.WriteNumber(name, Math.Round(value, 3));
            }
            writer.WriteEndObject();
        }
        return System.Text.Encoding.UTF8.GetString(buffer.ToArray()) + "\n";
    }

    /// <summary>Seconds as written in timings and lists: invariant culture, at most three decimals.</summary>
    public static string Format(double value) => value.ToString("0.0##", CultureInfo.InvariantCulture);

    private IEnumerable<KeyValuePair<string, double>> Sorted() =>
        seconds.OrderByDescending(p => Math.Round(p.Value, 3)).ThenBy(p => p.Key, StringComparer.Ordinal);

    private static Timings ParseText(string text, string source)
    {
        var values = new Dictionary<string, double>(StringComparer.Ordinal);
        var number = 0;
        foreach (var raw in text.Split('\n'))
        {
            number++;
            var line = raw.Trim();
            if (line.Length == 0 || line[0] == '#')
            {
                continue;
            }
            var parts = line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length != 2 || !TryParseSeconds(parts[0], out var value))
            {
                throw new TestShardsException($"{source}:{number}: expected 'seconds name', got '{line}'.");
            }
            values[parts[1]] = value;
        }
        return new Timings(values);
    }

    private static Timings ParseJson(string text, string source)
    {
        try
        {
            using var document = JsonDocument.Parse(text);
            var values = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var property in document.RootElement.EnumerateObject())
            {
                if (property.Value.ValueKind != JsonValueKind.Number || property.Value.GetDouble() is var value && (value < 0 || !double.IsFinite(value)))
                {
                    throw new TestShardsException($"{source}: '{property.Name}' must be a number of seconds, zero or more.");
                }
                values[property.Name] = value;
            }
            return new Timings(values);
        }
        catch (JsonException ex)
        {
            throw new TestShardsException($"{source}: not valid JSON: {ex.Message}");
        }
    }

    private static bool TryParseSeconds(string text, out double value) =>
        double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value) && double.IsFinite(value) && value >= 0;
}
