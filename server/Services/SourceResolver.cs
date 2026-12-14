using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using Lamella.Models;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.TV;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.Extensions.Logging;

namespace Lamella.Services;

/// <summary>Resolves a section's declarative <see cref="DataSpec"/> into cards, for one user and page.</summary>
public sealed class SourceResolver
{
    private const int MaxLimit = 100;

    private readonly ILibraryManager _library;
    private readonly ItemMapper _mapper;
    private readonly ITVSeriesManager _tv;
    private readonly ILogger<SourceResolver> _logger;

    public SourceResolver(ILibraryManager library, ItemMapper mapper, ITVSeriesManager tv, ILogger<SourceResolver> logger)
    {
        _library = library;
        _mapper = mapper;
        _tv = tv;
        _logger = logger;
    }

    /// <summary>Default item kinds for a page's library type.</summary>
    public static BaseItemKind[] DefaultKinds(string? collectionType) => collectionType switch
    {
        "movies" => [BaseItemKind.Movie],
        "tvshows" => [BaseItemKind.Series],
        "music" => [BaseItemKind.MusicAlbum],
        "musicvideos" => [BaseItemKind.MusicVideo],
        "books" => [BaseItemKind.Book],
        "homevideos" => [BaseItemKind.Video, BaseItemKind.Photo],
        "boxsets" => [BaseItemKind.BoxSet],
        "playlists" => [BaseItemKind.Playlist],
        _ => [BaseItemKind.Movie, BaseItemKind.Series]
    };

    /// <param name="item">The page's item on details pages (for similar/children/seasons/people).</param>
    public List<ItemCard> Resolve(DataSpec spec, User user, Guid? parentId, string? collectionType, BaseItem? item = null)
    {
        try
        {
            return spec.Source switch
            {
                "nextup" => NextUp(spec, user, parentId),
                "studios" => Studios(spec, user, parentId, collectionType),
                "decades" => Decades(spec, user, parentId, collectionType),
                "similar" when item is not null => Similar(spec, user, item),
                "children" when item is Folder f => Children(spec, user, f),
                "seasons" when item is not null => Seasons(user, item),
                "people" when item is not null => People(spec, item),
                "latest" => Items(spec, user, parentId, collectionType, (ItemSortBy.DateCreated, SortOrder.Descending)),
                "query" => Items(spec, user, parentId, collectionType, null),
                "resume" => Resume(spec, user, parentId),
                "collections" => Items(spec, user, null, "boxsets", (ItemSortBy.SortName, SortOrder.Ascending), [BaseItemKind.BoxSet]),
                "genres" => Genres(spec, user, parentId, collectionType),
                _ => []
            };
        }
        catch (Exception ex)
        {
            // A failing section must not take the page down.
            _logger.LogWarning(ex, "Lamella source '{Source}' failed", spec.Source);
            return [];
        }
    }

    private List<ItemCard> Items(
        DataSpec spec,
        User user,
        Guid? parentId,
        string? collectionType,
        (ItemSortBy, SortOrder)? fixedSort,
        BaseItemKind[]? kinds = null)
    {
        var query = new InternalItemsQuery(user)
        {
            Recursive = true,
            IsVirtualItem = false,
            IncludeItemTypes = kinds ?? Kinds(spec, collectionType),
            Limit = Limit(spec),
            OrderBy = [fixedSort ?? Sort(spec)],
            DtoOptions = new DtoOptions(false)
        };

        if (parentId is Guid p)
        {
            query.ParentId = p;
        }

        if (!string.IsNullOrWhiteSpace(spec.Genre))
        {
            query.Genres = [spec.Genre];
        }

        if (spec.Unplayed == true)
        {
            query.IsPlayed = false;
        }

        if (spec.Favorites == true)
        {
            query.IsFavorite = true;
        }

        return _library.GetItemList(query).Select(i => _mapper.Map(i, user)).ToList();
    }

    private List<ItemCard> Resume(DataSpec spec, User user, Guid? parentId)
    {
        var query = new InternalItemsQuery(user)
        {
            Recursive = true,
            IsVirtualItem = false,
            IsResumable = true,
            IncludeItemTypes = spec.ItemTypes is { Length: > 0 } ? Kinds(spec, null) : [BaseItemKind.Movie, BaseItemKind.Episode, BaseItemKind.Video],
            Limit = Limit(spec),
            OrderBy = [(ItemSortBy.DatePlayed, SortOrder.Descending)],
            DtoOptions = new DtoOptions(false)
        };

        if (parentId is Guid p)
        {
            query.ParentId = p;
        }

        return _library.GetItemList(query).Select(i => _mapper.Map(i, user, withOverview: false)).ToList();
    }

    private List<ItemCard> Genres(DataSpec spec, User user, Guid? parentId, string? collectionType)
    {
        // Mirrors Jellyfin's GenresController: ancestor filter, counts only when requested, music has its own genres.
        var query = new InternalItemsQuery(user)
        {
            IncludeItemTypes = Kinds(spec, collectionType),
            DtoOptions = new DtoOptions { Fields = [ItemFields.ItemCounts] },
            EnableTotalRecordCount = false
        };

        if (parentId is Guid p)
        {
            query.AncestorIds = [p];
        }

        var result = collectionType is "music" or "musicvideos" ? _library.GetMusicGenres(query) : _library.GetGenres(query);
        return result.Items
            .Select(x => (x.Item, Count: x.ItemCounts.MovieCount + x.ItemCounts.SeriesCount + x.ItemCounts.AlbumCount + x.ItemCounts.BookCount + x.ItemCounts.MusicVideoCount))
            .OrderByDescending(x => x.Count)
            .ThenBy(x => x.Item.Name, StringComparer.OrdinalIgnoreCase)
            .Take(Limit(spec))
            .Select(x => new ItemCard { Id = x.Item.Id.ToString("N"), Type = "Genre", Name = x.Item.Name, Count = x.Count })
            .ToList();
    }

    /// <summary>Paged browsing for the browse and episodes sections.</summary>
    public ItemsResponse Page(DataSpec spec, User user, Guid? parentId, string? collectionType, int skip, string? startsWith)
    {
        var query = BaseQuery(spec, user, parentId, collectionType);
        query.StartIndex = Math.Max(0, skip);
        query.Limit = Limit(spec);
        query.EnableTotalRecordCount = true;
        if (!string.IsNullOrEmpty(startsWith))
        {
            if (startsWith == "#")
            {
                query.NameLessThan = "A";
            }
            else
            {
                query.NameStartsWith = startsWith[..1];
            }
        }

        var result = _library.GetItemsResult(query);
        return new ItemsResponse
        {
            Items = result.Items.Select(i => _mapper.Map(i, user)).ToList(),
            Total = result.TotalRecordCount
        };
    }

    private InternalItemsQuery BaseQuery(DataSpec spec, User user, Guid? parentId, string? collectionType)
    {
        var query = new InternalItemsQuery(user)
        {
            Recursive = true,
            IsVirtualItem = false,
            IncludeItemTypes = Kinds(spec, collectionType),
            OrderBy = Sort(spec) is var (by, order) && by == ItemSortBy.IndexNumber
                ? [(ItemSortBy.ParentIndexNumber, order), (ItemSortBy.IndexNumber, order)]
                : [Sort(spec), (ItemSortBy.SortName, SortOrder.Ascending)],
            DtoOptions = new DtoOptions(false)
        };

        if (parentId is Guid p)
        {
            query.ParentId = p;
        }

        if (!string.IsNullOrWhiteSpace(spec.Genre))
        {
            query.Genres = [spec.Genre];
        }

        if (!string.IsNullOrWhiteSpace(spec.Studio))
        {
            // Look the studio up by name without creating it (GetStudio would).
            var studio = _library.GetItemList(new InternalItemsQuery { IncludeItemTypes = [BaseItemKind.Studio], Name = spec.Studio, Limit = 1 }).FirstOrDefault();
            query.StudioIds = studio is null ? [Guid.NewGuid()] : [studio.Id];
        }

        if (spec.Decade is int d)
        {
            query.Years = Enumerable.Range(d, 10).ToArray();
        }

        if (spec.Unplayed == true)
        {
            query.IsPlayed = false;
        }

        if (spec.Favorites == true)
        {
            query.IsFavorite = true;
        }

        return query;
    }

    private List<ItemCard> NextUp(DataSpec spec, User user, Guid? parentId)
    {
        var query = new NextUpQuery
        {
            User = user,
            Limit = Limit(spec),
            ParentId = parentId,
            EnableTotalRecordCount = false
        };
        return _tv.GetNextUp(query, new DtoOptions(false)).Items.Select(i => _mapper.Map(i, user, withOverview: false)).ToList();
    }

    private List<ItemCard> Studios(DataSpec spec, User user, Guid? parentId, string? collectionType)
    {
        var query = new InternalItemsQuery(user)
        {
            IncludeItemTypes = Kinds(spec, collectionType),
            DtoOptions = new DtoOptions { Fields = [ItemFields.ItemCounts] },
            EnableTotalRecordCount = false
        };
        if (parentId is Guid p)
        {
            query.AncestorIds = [p];
        }

        return _library.GetStudios(query).Items
            .Select(x => (x.Item, Count: x.ItemCounts.MovieCount + x.ItemCounts.SeriesCount + x.ItemCounts.MusicVideoCount))
            .Where(x => x.Count > 0)
            .OrderByDescending(x => x.Count)
            .ThenBy(x => x.Item.Name, StringComparer.OrdinalIgnoreCase)
            .Take(Limit(spec))
            .Select(x => WithCount(_mapper.Map(x.Item, user, withOverview: false), x.Count))
            .ToList();
    }

    private List<ItemCard> Decades(DataSpec spec, User user, Guid? parentId, string? collectionType)
    {
        var query = new InternalItemsQuery(user)
        {
            Recursive = true,
            IsVirtualItem = false,
            IncludeItemTypes = Kinds(spec, collectionType),
            DtoOptions = new DtoOptions(false)
        };
        if (parentId is Guid p)
        {
            query.ParentId = p;
        }

        return _library.GetItemList(query)
            .Where(i => i.ProductionYear is > 1800)
            .GroupBy(i => i.ProductionYear!.Value / 10 * 10)
            .OrderByDescending(g => g.Key)
            .Take(Limit(spec))
            .Select(g => new ItemCard { Id = "decade-" + g.Key, Type = "Decade", Name = g.Key + "s", Year = g.Key, Count = g.Count() })
            .ToList();
    }

    /// <summary>Same kind, ranked by shared genres, then rating. Local and fast; no remote providers.</summary>
    private List<ItemCard> Similar(DataSpec spec, User user, BaseItem item)
    {
        if (item.Genres is not { Length: > 0 } genres)
        {
            return [];
        }

        var query = new InternalItemsQuery(user)
        {
            Recursive = true,
            IncludeItemTypes = [item.GetBaseItemKind()],
            Genres = genres,
            IsVirtualItem = false,
            ExcludeItemIds = [item.Id],
            DtoOptions = new DtoOptions(false)
        };
        var set = new HashSet<string>(genres, StringComparer.OrdinalIgnoreCase);
        return _library.GetItemList(query)
            .OrderByDescending(i => i.Genres.Count(set.Contains))
            .ThenByDescending(i => i.CommunityRating ?? 0)
            .Take(Limit(spec))
            .Select(i => _mapper.Map(i, user))
            .ToList();
    }

    private List<ItemCard> Children(DataSpec spec, User user, Folder folder)
        => folder.GetChildren(user, true)
            .Where(c => !c.IsVirtualItem)
            .OrderBy(c => c.PremiereDate ?? DateTime.MaxValue)
            .ThenBy(c => c.SortName, StringComparer.OrdinalIgnoreCase)
            .Take(Limit(spec))
            .Select(i => _mapper.Map(i, user))
            .ToList();

    /// <summary>Seasons of the series the item belongs to (series, season or episode).</summary>
    private List<ItemCard> Seasons(User user, BaseItem item)
    {
        var series = item switch
        {
            Series s => s,
            Season se => se.Series,
            Episode e => e.Series,
            _ => null
        };
        if (series is null)
        {
            return [];
        }

        return _library.GetItemList(new InternalItemsQuery(user)
            {
                ParentId = series.Id,
                IncludeItemTypes = [BaseItemKind.Season],
                IsVirtualItem = false,
                OrderBy = [(ItemSortBy.IndexNumber, SortOrder.Ascending)],
                DtoOptions = new DtoOptions(false)
            })
            .Select(i => _mapper.Map(i, user, withOverview: false))
            .ToList();
    }

    private List<ItemCard> People(DataSpec spec, BaseItem item)
    {
        var source = item is Episode or Season && item.GetParent() is not null && _library.GetPeople(item).Count == 0
            ? (item as Episode)?.Series ?? (item as Season)?.Series ?? item
            : item;

        return _library.GetPeople(source)
            .Where(p => p.Type is Jellyfin.Data.Enums.PersonKind.Actor or Jellyfin.Data.Enums.PersonKind.GuestStar)
            .Take(Limit(spec))
            .Select(p =>
            {
                var person = _library.GetPerson(p.Name);
                var card = person is null
                    ? new ItemCard { Id = p.Name, Type = "Person", Name = p.Name }
                    : _mapper.Map(person, null, withOverview: false);
                return new ItemCard { Id = card.Id, Type = "Person", Name = p.Name, Subtitle = p.Role, ImageTags = card.ImageTags };
            })
            .ToList();
    }

    private static ItemCard WithCount(ItemCard c, int count) => new()
    {
        Id = c.Id, Type = c.Type, Name = c.Name, ImageTags = c.ImageTags, Count = count
    };

    private static BaseItemKind[] Kinds(DataSpec spec, string? collectionType)
    {
        if (spec.ItemTypes is { Length: > 0 } names)
        {
            var parsed = names
                .Select(n => Enum.TryParse<BaseItemKind>(n, ignoreCase: true, out var k) ? (BaseItemKind?)k : null)
                .OfType<BaseItemKind>()
                .ToArray();
            if (parsed.Length > 0)
            {
                return parsed;
            }
        }

        return DefaultKinds(collectionType);
    }

    private static int Limit(DataSpec spec) => Math.Clamp(spec.Limit ?? 20, 1, MaxLimit);

    private static (ItemSortBy, SortOrder) Sort(DataSpec spec)
    {
        var by = spec.Sort switch
        {
            "CommunityRating" => ItemSortBy.CommunityRating,
            "DateCreated" => ItemSortBy.DateCreated,
            "Random" => ItemSortBy.Random,
            "PremiereDate" => ItemSortBy.PremiereDate,
            "ProductionYear" => ItemSortBy.ProductionYear,
            "Runtime" => ItemSortBy.Runtime,
            "PlayCount" => ItemSortBy.PlayCount,
            "DatePlayed" => ItemSortBy.DatePlayed,
            "Index" => ItemSortBy.IndexNumber,
            _ => ItemSortBy.SortName
        };

        var order = string.Equals(spec.Order, "asc", StringComparison.OrdinalIgnoreCase)
            ? SortOrder.Ascending
            : string.Equals(spec.Order, "desc", StringComparison.OrdinalIgnoreCase) || by != ItemSortBy.SortName
                ? SortOrder.Descending
                : SortOrder.Ascending;

        return (by, order);
    }
}
