using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;

namespace MasonLab.TestShards;

/// <summary>
/// Finds test classes in a built test assembly by reading its metadata: nothing is loaded or run, so it works for any
/// target framework and without the test host. A class counts when it is concrete, not generic, and has at least one
/// method (its own or from a base class in the same assembly) marked with an xUnit <c>Fact</c>/<c>Theory</c> (or an
/// attribute derived from them), an MSTest <c>TestMethod</c> or an NUnit <c>Test</c>/<c>TestCase</c>.
/// </summary>
internal static class ClassDiscovery
{
    /// <summary>The group of every class when the assembly turns off parallel collections.</summary>
    public const string SerialAssembly = "*";

    private static readonly HashSet<string> NUnitTestAttributes =
        ["TestAttribute", "TestCaseAttribute", "TestCaseSourceAttribute", "TheoryAttribute"];

    /// <summary>Reads the test classes of one assembly.</summary>
    /// <exception cref="TestShardsException">The file is missing or is not a .NET assembly.</exception>
    public static IReadOnlyList<TestClass> Read(string path)
    {
        if (!File.Exists(path))
        {
            throw new TestShardsException($"Test assembly '{path}' does not exist. Build the test project first.");
        }
        try
        {
            using var stream = File.OpenRead(path);
            using var pe = new PEReader(stream);
            if (!pe.HasMetadata)
            {
                throw new TestShardsException($"'{path}' is not a .NET assembly.");
            }
            return Read(pe.GetMetadataReader());
        }
        catch (BadImageFormatException ex)
        {
            throw new TestShardsException($"'{path}' is not a .NET assembly: {ex.Message}");
        }
    }

    private static List<TestClass> Read(MetadataReader reader)
    {
        var assembly = reader.IsAssembly ? reader.GetString(reader.GetAssemblyDefinition().Name) : string.Empty;
        var serial = reader.IsAssembly && RunsSerially(reader, reader.GetAssemblyDefinition().GetCustomAttributes());
        var definitions = CollectionDefinitions(reader);
        var classes = new List<TestClass>();
        foreach (var handle in reader.TypeDefinitions)
        {
            var type = reader.GetTypeDefinition(handle);
            if ((type.Attributes & (TypeAttributes.Abstract | TypeAttributes.Interface)) != 0
                || type.GetGenericParameters().Count > 0
                || reader.GetString(type.Name).Contains('<', StringComparison.Ordinal))
            {
                continue;
            }
            var tests = CountTests(reader, handle);
            if (tests == 0)
            {
                continue;
            }
            var group = serial ? SerialAssembly : CollectionOf(reader, handle, definitions) ?? TestClass.NoGroup;
            classes.Add(new TestClass(AttributeTypeProvider.NameOf(reader, handle), group, tests, assembly));
        }
        return classes;
    }

    private static int CountTests(MetadataReader reader, TypeDefinitionHandle handle) =>
        SelfAndBases(reader, handle)
            .SelectMany(type => reader.GetTypeDefinition(type).GetMethods())
            .Count(method => reader.GetMethodDefinition(method).GetCustomAttributes()
                .Any(attribute => IsTestAttribute(reader, AttributeType(reader, attribute))));

    private static bool IsTestAttribute(MetadataReader reader, EntityHandle type)
    {
        for (var depth = 0; depth < 16 && !type.IsNil; depth++)
        {
            var (ns, name) = SplitName(reader, type);
            if (name.EndsWith("FactAttribute", StringComparison.Ordinal)
                || name.EndsWith("TheoryAttribute", StringComparison.Ordinal)
                || name.EndsWith("TestMethodAttribute", StringComparison.Ordinal)
                || (ns == "NUnit.Framework" && NUnitTestAttributes.Contains(name)))
            {
                return true;
            }
            // A custom attribute declared in this assembly: look at what it derives from.
            type = type.Kind == HandleKind.TypeDefinition ? reader.GetTypeDefinition((TypeDefinitionHandle)type).BaseType : default;
        }
        return false;
    }

    /// <summary>The collection named by <c>[Collection("name")]</c>, <c>[Collection(typeof(T))]</c> or <c>[Collection&lt;T&gt;]</c>.</summary>
    private static string? CollectionOf(MetadataReader reader, TypeDefinitionHandle handle, Dictionary<string, string> definitions)
    {
        foreach (var type in SelfAndBases(reader, handle))
        {
            foreach (var attributeHandle in reader.GetTypeDefinition(type).GetCustomAttributes())
            {
                var attribute = reader.GetCustomAttribute(attributeHandle);
                var attributeType = AttributeType(reader, attributeHandle);
                var (ns, name) = SplitName(reader, attributeType);
                if (ns != "Xunit" || !name.StartsWith("CollectionAttribute", StringComparison.Ordinal))
                {
                    continue;
                }
                if (attributeType.Kind == HandleKind.TypeSpecification)
                {
                    var full = AttributeTypeProvider.NameOf(reader, attributeType);
                    var open = full.IndexOf('<', StringComparison.Ordinal);
                    return open < 0 ? full : ByDefinition(full[(open + 1)..^1], definitions);
                }
                if (Decode(attribute) is { FixedArguments: [{ Value: string value, Type: var argumentType }] })
                {
                    return argumentType == "System.Type" ? ByDefinition(value, definitions) : value;
                }
            }
        }
        return null;
    }

    /// <summary>A collection given by type takes the name of that type's <c>[CollectionDefinition]</c>, when it has one.</summary>
    private static string ByDefinition(string typeName, Dictionary<string, string> definitions)
    {
        var comma = typeName.IndexOf(',', StringComparison.Ordinal);
        var name = comma < 0 ? typeName : typeName[..comma].Trim();
        return definitions.TryGetValue(name, out var defined) ? defined : name;
    }

    private static Dictionary<string, string> CollectionDefinitions(MetadataReader reader)
    {
        var definitions = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var handle in reader.TypeDefinitions)
        {
            foreach (var attributeHandle in reader.GetTypeDefinition(handle).GetCustomAttributes())
            {
                var (ns, name) = SplitName(reader, AttributeType(reader, attributeHandle));
                if (ns == "Xunit" && name == "CollectionDefinitionAttribute"
                    && Decode(reader.GetCustomAttribute(attributeHandle)) is { FixedArguments: [{ Value: string defined }, ..] })
                {
                    definitions[AttributeTypeProvider.NameOf(reader, handle)] = defined;
                }
            }
        }
        return definitions;
    }

    /// <summary>
    /// True for <c>[assembly: CollectionBehavior(DisableTestParallelization = true)]</c> or
    /// <c>[assembly: CollectionBehavior(CollectionBehavior.CollectionPerAssembly)]</c>: every class then runs one after
    /// another, so they form one group.
    /// </summary>
    private static bool RunsSerially(MetadataReader reader, CustomAttributeHandleCollection attributes)
    {
        foreach (var attributeHandle in attributes)
        {
            var (ns, name) = SplitName(reader, AttributeType(reader, attributeHandle));
            if (ns != "Xunit" || name != "CollectionBehaviorAttribute" || Decode(reader.GetCustomAttribute(attributeHandle)) is not { } value)
            {
                continue;
            }
            // CollectionBehavior.CollectionPerAssembly is 0.
            if (value.FixedArguments is [{ Value: int behavior }] && behavior == 0)
            {
                return true;
            }
            if (value.NamedArguments.Any(a => a is { Name: "DisableTestParallelization", Value: true }))
            {
                return true;
            }
        }
        return false;
    }

    private static IEnumerable<TypeDefinitionHandle> SelfAndBases(MetadataReader reader, TypeDefinitionHandle handle)
    {
        EntityHandle current = handle;
        for (var depth = 0; depth < 32 && current.Kind == HandleKind.TypeDefinition && !current.IsNil; depth++)
        {
            var definition = (TypeDefinitionHandle)current;
            yield return definition;
            current = reader.GetTypeDefinition(definition).BaseType;
        }
    }

    private static EntityHandle AttributeType(MetadataReader reader, CustomAttributeHandle handle)
    {
        var constructor = reader.GetCustomAttribute(handle).Constructor;
        return constructor.Kind switch
        {
            HandleKind.MemberReference => reader.GetMemberReference((MemberReferenceHandle)constructor).Parent,
            HandleKind.MethodDefinition => reader.GetMethodDefinition((MethodDefinitionHandle)constructor).GetDeclaringType(),
            _ => default,
        };
    }

    private static (string Namespace, string Name) SplitName(MetadataReader reader, EntityHandle type)
    {
        switch (type.Kind)
        {
            case HandleKind.TypeReference:
                var reference = reader.GetTypeReference((TypeReferenceHandle)type);
                return (reader.GetString(reference.Namespace), reader.GetString(reference.Name));
            case HandleKind.TypeDefinition:
                var definition = reader.GetTypeDefinition((TypeDefinitionHandle)type);
                return (reader.GetString(definition.Namespace), reader.GetString(definition.Name));
            case HandleKind.TypeSpecification:
                // A generic attribute: name it after its generic type, e.g. CollectionAttribute`1.
                var full = AttributeTypeProvider.NameOf(reader, type);
                var open = full.IndexOf('<', StringComparison.Ordinal);
                var generic = open < 0 ? full : full[..open];
                var dot = generic.LastIndexOf('.');
                return dot < 0 ? (string.Empty, generic) : (generic[..dot], generic[(dot + 1)..]);
            default:
                return (string.Empty, string.Empty);
        }
    }

    private static CustomAttributeValue<string>? Decode(CustomAttribute attribute)
    {
        try
        {
            return attribute.DecodeValue(AttributeTypeProvider.Instance);
        }
        catch (Exception ex) when (ex is BadImageFormatException or InvalidOperationException or ArgumentException)
        {
            return null;
        }
    }
}
