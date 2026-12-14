using System.Text.Json;
using System.Text.Json.Serialization;

namespace Lamella.Models;

/// <summary>Shared JSON settings for files and API payloads.</summary>
public static class Json
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };
}

// ---- layouts ------------------------------------------------------------------

/// <summary>Declarative data request for a section.</summary>
public sealed class DataSpec
{
    /// <summary>latest | query | resume | nextup | genres | collections | none.</summary>
    public string Source { get; set; } = "none";

    /// <summary>CommunityRating | DateCreated | Random | SortName | PremiereDate | ProductionYear | Runtime | PlayCount.</summary>
    public string? Sort { get; set; }

    /// <summary>asc | desc.</summary>
    public string? Order { get; set; }

    public int? Limit { get; set; }

    /// <summary>Item kinds, e.g. "Movie", "Series". Defaults from the page's library type.</summary>
    public string[]? ItemTypes { get; set; }

    public string? Genre { get; set; }

    public string? Studio { get; set; }

    /// <summary>First year of a decade filter, e.g. 1990 → 1990–1999.</summary>
    public int? Decade { get; set; }

    public bool? Unplayed { get; set; }

    public bool? Favorites { get; set; }

    /// <summary>Returns a copy with any non-null field of <paramref name="over"/> applied.</summary>
    public DataSpec Merge(DataSpec? over)
    {
        if (over is null)
        {
            return (DataSpec)MemberwiseClone();
        }

        return new DataSpec
        {
            Source = string.IsNullOrEmpty(over.Source) || over.Source == "none" ? Source : over.Source,
            Sort = over.Sort ?? Sort,
            Order = over.Order ?? Order,
            Limit = over.Limit ?? Limit,
            ItemTypes = over.ItemTypes ?? ItemTypes,
            Genre = over.Genre ?? Genre,
            Studio = over.Studio ?? Studio,
            Decade = over.Decade ?? Decade,
            Unplayed = over.Unplayed ?? Unplayed,
            Favorites = over.Favorites ?? Favorites
        };
    }
}

/// <summary>One section placed in a layout.</summary>
public sealed class SectionInstance
{
    /// <summary>Stable instance id within the layout (user diffs refer to it).</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Component id from the registry.</summary>
    public string Component { get; set; } = string.Empty;

    public string? Variant { get; set; }

    public bool Enabled { get; set; } = true;

    public Dictionary<string, JsonElement> Props { get; set; } = [];

    /// <summary>Overrides on top of the component's default data spec.</summary>
    public DataSpec? Data { get; set; }
}

/// <summary>An ordered list of sections for one scope.</summary>
public sealed class Layout
{
    /// <summary>home | type:&lt;collectionType&gt; | lib:&lt;libraryId&gt;.</summary>
    public string Scope { get; set; } = string.Empty;

    public List<SectionInstance> Sections { get; set; } = [];

    public DateTime UpdatedUtc { get; set; }
}

/// <summary>A user's changes to an admin layout: hidden and reordered sections.</summary>
public sealed class UserDiff
{
    public List<string> Hidden { get; set; } = [];

    public List<string> Order { get; set; } = [];
}

// ---- components ---------------------------------------------------------------

/// <summary>A typed component setting; drives the generated settings form.</summary>
public sealed class PropSpec
{
    /// <summary>text | enum | bool | int | range | color.</summary>
    public string Type { get; set; } = "text";

    public string? Label { get; set; }

    public JsonElement? Default { get; set; }

    public string[]? Options { get; set; }

    public double? Min { get; set; }

    public double? Max { get; set; }
}

/// <summary>A component's data needs.</summary>
public sealed class ManifestData
{
    /// <summary>Sources the admin may pick for this component.</summary>
    public string[] Sources { get; set; } = [];

    public DataSpec? Default { get; set; }
}

/// <summary>component.json.</summary>
public sealed class ComponentManifest
{
    public string Id { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public string? Description { get; set; }

    /// <summary>contained | universal.</summary>
    public string Kind { get; set; } = "contained";

    public string? Icon { get; set; }

    /// <summary>Page scopes this component may be placed in: home, movies, tvshows, music, …</summary>
    public string[] Fits { get; set; } = [];

    public ManifestData? Data { get; set; }

    public Dictionary<string, PropSpec> Props { get; set; } = [];

    public string[] Variants { get; set; } = [];

    /// <summary>ES module, relative to the component folder.</summary>
    public string Entry { get; set; } = "index.js";

    /// <summary>Optional stylesheet, relative to the component folder.</summary>
    public string? Css { get; set; }
}

/// <summary>A registered component, as sent to clients.</summary>
public sealed class ComponentInfo
{
    public required ComponentManifest Manifest { get; init; }

    /// <summary>builtin | custom.</summary>
    public required string Origin { get; init; }

    /// <summary>URL (relative to the server base) of the component folder, ending in '/'.</summary>
    public required string BaseUrl { get; init; }

    public bool Valid => Errors.Count == 0;

    public List<string> Errors { get; init; } = [];
}

// ---- page payloads ------------------------------------------------------------

/// <summary>Compact item for cards.</summary>
public sealed class ItemCard
{
    public required string Id { get; init; }

    public required string Type { get; init; }

    public required string Name { get; init; }

    public int? Year { get; init; }

    public float? Rating { get; init; }

    public string? OfficialRating { get; init; }

    public int? RuntimeMinutes { get; init; }

    public string? Overview { get; init; }

    public string[]? Genres { get; init; }

    public string? SeriesName { get; init; }

    public string? Subtitle { get; init; }

    public Dictionary<string, string>? ImageTags { get; init; }

    /// <summary>Item to request the backdrop from when the item itself has none (e.g. an episode's series).</summary>
    public string? BackdropItemId { get; init; }

    public double? Progress { get; init; }

    public bool? Played { get; init; }

    public int? Count { get; init; }
}

/// <summary>One rendered section: the instance plus its resolved data.</summary>
public sealed class PageSection
{
    public required string Id { get; init; }

    public required string Component { get; init; }

    public string? Variant { get; init; }

    public Dictionary<string, JsonElement> Props { get; init; } = [];

    public List<ItemCard> Items { get; init; } = [];

    public bool Hidden { get; init; }
}

/// <summary>GET /Lamella/Page response.</summary>
public sealed class PageResponse
{
    public required string Scope { get; init; }

    /// <summary>For item pages: the layout scope user changes are stored under (details:&lt;kind&gt;).</summary>
    public string? OverrideScope { get; init; }

    /// <summary>For item pages: the item itself, with details.</summary>
    public ItemDetail? Item { get; init; }

    /// <summary>The layout scope actually used after fallback (e.g. type:movies, or default:movies).</summary>
    public required string LayoutScope { get; init; }

    public required string Title { get; init; }

    public string? LibraryId { get; init; }

    public string? CollectionType { get; init; }

    public int? TotalCount { get; init; }

    public List<PageSection> Sections { get; init; } = [];
}

/// <summary>Full item for details pages.</summary>
public sealed class ItemDetail
{
    public required ItemCard Card { get; init; }

    /// <summary>movie | series | season | episode | boxset | video.</summary>
    public required string Kind { get; init; }

    public string? Tagline { get; init; }

    public string? Overview { get; init; }

    public string[] Genres { get; init; } = [];

    public string[] Studios { get; init; } = [];

    public string[] Directors { get; init; } = [];

    public string[] Writers { get; init; } = [];

    public DateTime? Premiere { get; init; }

    public DateTime? Ended { get; init; }

    public string? Status { get; init; }

    public float? CriticRating { get; init; }

    public string? Video { get; init; }

    public string[] Audio { get; init; } = [];

    public string[] Subtitles { get; init; } = [];

    public string? Container { get; init; }

    public long? Size { get; init; }

    public List<LinkInfo> Links { get; init; } = [];

    public bool Favorite { get; init; }

    public bool Played { get; init; }

    /// <summary>What Play starts: the item, or the next episode for series/seasons.</summary>
    public string? PlayId { get; init; }

    public string? PlayLabel { get; init; }

    /// <summary>Season of the episode Play starts (series pages open the episode list there).</summary>
    public string? PlaySeasonId { get; init; }

    public bool Resume { get; init; }

    public string? SeriesId { get; init; }

    public string? SeriesName { get; init; }

    public string? SeasonId { get; init; }

    public int? ChildCount { get; init; }

    public TrailerInfo? Trailer { get; init; }
}

public sealed record LinkInfo(string Name, string Url);

public sealed record TrailerInfo(string Kind, string Id);

/// <summary>GET /Lamella/Items response (paged browsing).</summary>
public sealed class ItemsResponse
{
    public List<ItemCard> Items { get; init; } = [];

    public int Total { get; init; }
}
