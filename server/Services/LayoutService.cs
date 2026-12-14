using System.Text.Json;
using Lamella.Models;

namespace Lamella.Services;

/// <summary>
/// Admin layouts per scope, built-in defaults, and resolution with fallback:
/// lib:&lt;id&gt; → type:&lt;collectionType&gt; → built-in default.
/// </summary>
public sealed class LayoutService
{
    private readonly JsonStore _store;

    public LayoutService(JsonStore store)
    {
        _store = store;
    }

    /// <summary>Item kinds that have a Lamella details page.</summary>
    public static readonly string[] DetailKinds = ["movie", "series", "season", "episode", "boxset", "video"];

    /// <summary>Validates a scope string: home, type:&lt;type&gt;, lib:&lt;guid&gt; or details:&lt;kind&gt;.</summary>
    public static bool IsValidScope(string scope)
        => scope == "home"
           || (scope.StartsWith("details:", StringComparison.Ordinal) && DetailKinds.Contains(scope[8..]))
           || (scope.StartsWith("type:", StringComparison.Ordinal) && scope.Length > 5 && scope[5..].All(char.IsAsciiLetterLower))
           || (scope.StartsWith("lib:", StringComparison.Ordinal) && Guid.TryParse(scope[4..], out _));

    /// <summary>Gets the stored admin layout for exactly this scope, or null.</summary>
    public Layout? GetStored(string scope, bool draft = false)
        => _store.Read<Layout>(FilePath(scope, draft));

    /// <summary>Saves an admin layout (or a draft for preview).</summary>
    public void Save(Layout layout, bool draft = false)
    {
        layout.UpdatedUtc = DateTime.UtcNow;
        EnsureIds(layout);
        _store.Write(FilePath(layout.Scope, draft), layout);
    }

    /// <summary>Removes the stored layout so the scope falls back again.</summary>
    public void Reset(string scope)
    {
        _store.Delete(FilePath(scope, false));
        _store.Delete(FilePath(scope, true));
    }

    /// <summary>Lists scopes that have a stored admin layout.</summary>
    public IEnumerable<string> StoredScopes()
        => _store.List("layouts").Select(n => n.Replace('_', ':'));

    /// <summary>
    /// Resolves the layout for a page. Returns the layout and the scope it came from
    /// (a stored scope, or "default:&lt;type&gt;").
    /// </summary>
    public (Layout Layout, string From) Resolve(string pageScope, string? collectionType, bool draft)
    {
        var chain = new List<string> { pageScope };
        if (pageScope.StartsWith("lib:", StringComparison.Ordinal) && collectionType is not null)
        {
            chain.Add("type:" + collectionType);
        }

        foreach (var scope in chain)
        {
            var found = (draft ? GetStored(scope, true) : null) ?? GetStored(scope);
            if (found is not null)
            {
                return (found, scope);
            }
        }

        var key = pageScope == "home" || pageScope.StartsWith("details:", StringComparison.Ordinal) ? pageScope : collectionType ?? "mixed";
        return (Default(key), "default:" + key);
    }

    /// <summary>Built-in default layout for home or a library type.</summary>
    public static Layout Default(string key)
    {
        var s = new List<SectionInstance>();
        switch (key)
        {
            case "details:movie":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("info", "details-info"));
                s.Add(Sec("cast", "cast", P(("title", "Cast"))));
                s.Add(Sec("similar", "row", P(("title", "More like this")), new DataSpec { Source = "similar", Limit = 16 }));
                break;
            case "details:series":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("episodes", "episodes", P(("title", "Episodes"))));
                s.Add(Sec("info", "details-info"));
                s.Add(Sec("cast", "cast", P(("title", "Cast"))));
                s.Add(Sec("similar", "row", P(("title", "More like this")), new DataSpec { Source = "similar", Limit = 16 }));
                break;
            case "details:season":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("episodes", "episodes", P(("title", "Episodes"))));
                s.Add(Sec("cast", "cast", P(("title", "Cast"))));
                break;
            case "details:episode":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("info", "details-info"));
                s.Add(Sec("episodes", "episodes", P(("title", "This season"))));
                s.Add(Sec("cast", "cast", P(("title", "Cast"))));
                break;
            case "details:boxset":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("items", "grid", P(("title", "In this collection")), new DataSpec { Source = "children", Limit = 100 }));
                break;
            case "details:video":
                s.Add(Sec("hero", "details-hero"));
                s.Add(Sec("info", "details-info"));
                break;
            case "home":
                s.Add(Sec("hero", "hero", null, new DataSpec { Source = "latest", Limit = 8 }));
                s.Add(Sec("continue", "continue", P(("title", "Continue watching"))));
                s.Add(Sec("nextup", "next-up", P(("title", "Next up"))));
                s.Add(Sec("latest", "row", P(("title", "Recently added")), new DataSpec { Source = "latest", Limit = 16 }));
                s.Add(Sec("top", "spec-shelf", P(("title", "Top rated"))));
                s.Add(Sec("unseen", "row", P(("title", "Haven't seen yet")), new DataSpec { Source = "query", Sort = "Random", Unplayed = true, ItemTypes = ["Movie"], Limit = 16 }));
                break;
            case "movies":
                s.Add(Sec("spotlight", "spotlight", null, new DataSpec { Source = "latest", Limit = 1 }));
                s.Add(Sec("continue", "continue", P(("title", "Continue watching"))));
                s.Add(Sec("top", "spec-shelf", P(("title", "Top rated"))));
                s.Add(Sec("ranked", "ranked", P(("title", "Top 10 in your library"))));
                s.Add(Sec("genres", "genre-wall", P(("title", "Genres"))));
                s.Add(Sec("decades", "decades", P(("title", "By decade"))));
                s.Add(Sec("collections", "collections", P(("title", "Collections"))));
                s.Add(Sec("all", "browse", P(("title", "All films"))));
                break;
            case "tvshows":
                s.Add(Sec("hero", "hero", null, new DataSpec { Source = "latest", Limit = 6 }));
                s.Add(Sec("nextup", "next-up", P(("title", "Next up"))));
                s.Add(Sec("latest", "row", P(("title", "Recently added")), new DataSpec { Source = "latest", Limit = 16 }));
                s.Add(Sec("top", "spec-shelf", P(("title", "Top rated"))));
                s.Add(Sec("networks", "studios", P(("title", "Networks"))));
                s.Add(Sec("genres", "genre-wall", P(("title", "Genres"))));
                s.Add(Sec("all", "browse", P(("title", "All series"))));
                break;
            case "music":
                s.Add(Sec("latest", "grid", P(("title", "Recently added")), new DataSpec { Source = "latest", Limit = 24 }));
                s.Add(Sec("random", "row", P(("title", "Something different")), new DataSpec { Source = "query", Sort = "Random", Limit = 16 }));
                s.Add(Sec("genres", "genre-wall", P(("title", "Genres"))));
                break;
            default:
                s.Add(Sec("latest", "row", P(("title", "Recently added")), new DataSpec { Source = "latest", Limit = 16 }));
                s.Add(Sec("all", "browse", P(("title", "All"))));
                break;
        }

        return new Layout { Scope = key == "home" || key.StartsWith("details:", StringComparison.Ordinal) ? key : "type:" + key, Sections = s };
    }

    /// <summary>Applies a user's diff: reorders and marks hidden sections. Unknown ids are ignored.</summary>
    public static List<SectionInstance> ApplyDiff(IReadOnlyList<SectionInstance> sections, UserDiff? diff, out HashSet<string> hidden)
    {
        hidden = new HashSet<string>(diff?.Hidden ?? [], StringComparer.Ordinal);
        if (diff is null || diff.Order.Count == 0)
        {
            return sections.ToList();
        }

        // Sections the user ordered come in their order; new admin sections keep their admin position.
        var rank = diff.Order.Select((id, i) => (id, i)).ToDictionary(x => x.id, x => x.i, StringComparer.Ordinal);
        var ordered = sections.Where(s => rank.ContainsKey(s.Id)).OrderBy(s => rank[s.Id]).ToList();
        var result = new List<SectionInstance>(sections.Count);
        var next = 0;
        foreach (var s in sections)
        {
            result.Add(rank.ContainsKey(s.Id) ? ordered[next++] : s);
        }

        return result;
    }

    private static void EnsureIds(Layout layout)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var s in layout.Sections)
        {
            if (string.IsNullOrWhiteSpace(s.Id) || !seen.Add(s.Id))
            {
                s.Id = "s-" + Guid.NewGuid().ToString("N")[..8];
                seen.Add(s.Id);
            }
        }
    }

    private static string FilePath(string scope, bool draft)
        => Path.Combine("layouts", draft ? "drafts" : string.Empty, scope.Replace(':', '_') + ".json");

    private static SectionInstance Sec(string id, string component, Dictionary<string, JsonElement>? props = null, DataSpec? data = null)
        => new() { Id = id, Component = component, Props = props ?? [], Data = data };

    private static Dictionary<string, JsonElement> P(params (string Key, object Value)[] pairs)
        => pairs.ToDictionary(p => p.Key, p => JsonSerializer.SerializeToElement(p.Value), StringComparer.Ordinal);
}
