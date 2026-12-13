using Lamella.Models;

namespace Lamella.Services;

/// <summary>Per-user layout diffs (hidden + order), one file per user, keyed by page scope.</summary>
public sealed class OverrideService
{
    private readonly JsonStore _store;
    private readonly Lock _gate = new();

    public OverrideService(JsonStore store)
    {
        _store = store;
    }

    public UserDiff? Get(Guid userId, string scope)
        => Load(userId).GetValueOrDefault(scope);

    public void Set(Guid userId, string scope, UserDiff diff)
    {
        lock (_gate)
        {
            var all = new Dictionary<string, UserDiff>(Load(userId), StringComparer.Ordinal)
            {
                [scope] = new UserDiff
                {
                    Hidden = diff.Hidden.Distinct(StringComparer.Ordinal).Take(200).ToList(),
                    Order = diff.Order.Distinct(StringComparer.Ordinal).Take(200).ToList()
                }
            };
            _store.Write(FilePath(userId), all);
        }
    }

    public void Clear(Guid userId, string scope)
    {
        lock (_gate)
        {
            var all = new Dictionary<string, UserDiff>(Load(userId), StringComparer.Ordinal);
            if (all.Remove(scope))
            {
                _store.Write(FilePath(userId), all);
            }
        }
    }

    /// <summary>Counts users with a diff for a scope (shown in the admin editor).</summary>
    public int CountFor(string scope)
        => _store.List("users").Count(u => Guid.TryParse(u, out var id) && Load(id).ContainsKey(scope));

    private Dictionary<string, UserDiff> Load(Guid userId)
        => _store.Read<Dictionary<string, UserDiff>>(FilePath(userId)) ?? [];

    private static string FilePath(Guid userId) => Path.Combine("users", userId.ToString("N") + ".json");
}
