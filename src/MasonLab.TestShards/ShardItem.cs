namespace MasonLab.TestShards;

/// <summary>
/// What the planner places on one shard: usually one class, or several that must stay together (a collection with
/// <c>--keep-collections</c>, or classes whose names a VSTest substring filter can't tell apart).
/// </summary>
/// <param name="Classes">The classes, ordered by name.</param>
/// <param name="Group">The collection key the item is balanced within.</param>
internal sealed record ShardItem(IReadOnlyList<WeightedClass> Classes, string Group)
{
    public long Milliseconds { get; } = Classes.Sum(c => c.Milliseconds);

    public string FirstName => Classes[0].Class.Name;
}
