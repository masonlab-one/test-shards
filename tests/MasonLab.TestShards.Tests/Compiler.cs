using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace MasonLab.TestShards.Tests;

/// <summary>Compiles C# source to a temporary assembly, with stand-in xUnit, MSTest and NUnit attributes.</summary>
internal static class Compiler
{
    private const string Attributes = """
        namespace Xunit
        {
            public class FactAttribute : System.Attribute { }
            public class TheoryAttribute : FactAttribute { }
            [System.AttributeUsage(System.AttributeTargets.Method, AllowMultiple = true)]
            public sealed class InlineDataAttribute(params object[] data) : System.Attribute { }
            public sealed class CollectionAttribute : System.Attribute
            {
                public CollectionAttribute(string name) { }
                public CollectionAttribute(System.Type type) { }
            }
            public sealed class CollectionAttribute<T> : System.Attribute { }
            public sealed class CollectionDefinitionAttribute(string name) : System.Attribute
            {
                public bool DisableParallelization { get; set; }
            }
            public enum CollectionBehavior { CollectionPerAssembly, CollectionPerClass }
            [System.AttributeUsage(System.AttributeTargets.Assembly)]
            public sealed class CollectionBehaviorAttribute : System.Attribute
            {
                public CollectionBehaviorAttribute() { }
                public CollectionBehaviorAttribute(CollectionBehavior behavior) { }
                public bool DisableTestParallelization { get; set; }
            }
        }
        namespace Microsoft.VisualStudio.TestTools.UnitTesting
        {
            public sealed class TestClassAttribute : System.Attribute { }
            public sealed class TestMethodAttribute : System.Attribute { }
        }
        namespace NUnit.Framework
        {
            public sealed class TestAttribute : System.Attribute { }
            [System.AttributeUsage(System.AttributeTargets.Method, AllowMultiple = true)]
            public sealed class TestCaseAttribute(params object[] data) : System.Attribute { }
        }
        """;

    public static string Compile(string source, string assemblyName = "Shop.Tests")
    {
        var references = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!)
            .Split(Path.PathSeparator)
            .Where(p => Path.GetFileName(p).StartsWith("System.", StringComparison.Ordinal) || Path.GetFileName(p) is "netstandard.dll" or "mscorlib.dll")
            .Select(p => MetadataReference.CreateFromFile(p));
        var compilation = CSharpCompilation.Create(
            assemblyName,
            [CSharpSyntaxTree.ParseText(source), CSharpSyntaxTree.ParseText(Attributes)],
            references,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        var path = Path.Combine(Path.GetTempPath(), "test-shards-" + Guid.NewGuid().ToString("N") + ".dll");
        var result = compilation.Emit(path);
        Assert.True(result.Success, string.Join("\n", result.Diagnostics));
        return path;
    }
}
