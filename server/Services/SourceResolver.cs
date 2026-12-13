using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using Lamella.Models;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Querying;
using Microsoft.Extensions.Logging;

namespace Lamella.Services;

/// <summary>Resolves a section's declarative <see cref="DataSpec"/> into cards, for one user and page.</summary>
public sealed class SourceResolver
{
    private const int MaxLimit = 100;

    private readonly ILibraryManager _library;
    private readonly ItemMapper _mapper;
    private readonly ILogger<SourceResolver> _logger;

    public SourceResolver(ILibraryManager library, ItemMapper mapper, ILogger<SourceResolver> logger)
    {
        _library = library;
        _mapper = mapper;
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

    public List<ItemCard> Resolve(DataSpec spec, User user, Guid? parentId, string? collectionType)
    {
        try
        {
            return spec.Source switch
            {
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
