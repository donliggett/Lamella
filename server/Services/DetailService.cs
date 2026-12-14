using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using Jellyfin.Database.Implementations.Entities;
using Lamella.Models;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.TV;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;

namespace Lamella.Services;

/// <summary>Builds the full item payload for details pages.</summary>
public sealed class DetailService
{
    private readonly ILibraryManager _library;
    private readonly IUserDataManager _userData;
    private readonly ITVSeriesManager _tv;
    private readonly ItemMapper _mapper;

    public DetailService(ILibraryManager library, IUserDataManager userData, ITVSeriesManager tv, ItemMapper mapper)
    {
        _library = library;
        _userData = userData;
        _tv = tv;
        _mapper = mapper;
    }

    /// <summary>Details kind for an item, or null when Lamella has no details page for it.</summary>
    public static string? KindOf(BaseItem item) => item switch
    {
        Movie => "movie",
        Series => "series",
        Season => "season",
        Episode => "episode",
        BoxSet => "boxset",
        Video v when v.ExtraType is null => "video",
        _ => null
    };

    public ItemDetail Build(BaseItem item, User user, string kind)
    {
        var people = _library.GetPeople(item);
        var data = _userData.GetUserData(user, item);
        var streams = item.GetMediaStreams();

        var video = streams.FirstOrDefault(s => s.Type == MediaStreamType.Video);
        var (playId, playLabel, resume, playSeason) = PlayTarget(item, user);
        var trailer = PreviewService.Trailer(item, user, always: true);

        return new ItemDetail
        {
            Card = _mapper.Map(item, user, withOverview: false),
            Kind = kind,
            Tagline = item.Tagline,
            Overview = item.Overview,
            Genres = item.Genres ?? [],
            Studios = (item.Studios ?? []).Where(s => !string.IsNullOrWhiteSpace(s)).ToArray(),
            Directors = people.Where(p => p.Type == PersonKind.Director).Select(p => p.Name).Distinct().Take(3).ToArray(),
            Writers = people.Where(p => p.Type == PersonKind.Writer).Select(p => p.Name).Distinct().Take(3).ToArray(),
            Premiere = item.PremiereDate,
            Ended = item.EndDate,
            Status = (item as Series)?.Status?.ToString(),
            CriticRating = item.CriticRating,
            Video = video?.DisplayTitle,
            Audio = streams.Where(s => s.Type == MediaStreamType.Audio).Select(s => s.DisplayTitle).Distinct().Take(4).ToArray(),
            Subtitles = streams.Where(s => s.Type == MediaStreamType.Subtitle).Select(s => s.DisplayTitle).Distinct().Take(6).ToArray(),
            Container = item.Container?.Split(',')[0],
            Size = item.Size,
            Links = Links(item, kind),
            Favorite = data?.IsFavorite == true,
            Played = data?.Played == true,
            PlayId = playId,
            PlayLabel = playLabel,
            PlaySeasonId = playSeason,
            Resume = resume,
            SeriesId = (item as Episode)?.SeriesId.ToString("N") ?? (item as Season)?.SeriesId.ToString("N"),
            SeriesName = (item as Episode)?.SeriesName ?? (item as Season)?.SeriesName,
            SeasonId = (item as Episode)?.SeasonId.ToString("N") ?? (item is Season ? item.Id.ToString("N") : null),
            ChildCount = item is Folder f && item is not BoxSet ? f.GetChildCount(user) : null,
            Trailer = trailer is null ? null : new TrailerInfo(trailer.Kind, trailer.Id)
        };
    }

    /// <summary>What the Play button starts: the item itself, or the right episode for series and seasons.</summary>
    private (string? Id, string Label, bool Resume, string? SeasonId) PlayTarget(BaseItem item, User user)
    {
        BaseItem? target = item;
        if (item is Series series)
        {
            target = _tv.GetNextUp(new NextUpQuery { User = user, SeriesId = series.Id, Limit = 1, EnableTotalRecordCount = false }, new DtoOptions(false)).Items.FirstOrDefault()
                ?? FirstEpisode(user, series.Id, unplayed: false);
        }
        else if (item is Season season)
        {
            target = FirstEpisode(user, season.Id, unplayed: true) ?? FirstEpisode(user, season.Id, unplayed: false);
        }

        if (target is null)
        {
            return (null, "Play", false, null);
        }

        var resume = _userData.GetUserData(user, target)?.PlaybackPositionTicks > 0;
        var label = resume ? "Resume" : "Play";
        if (target is Episode ep && !ReferenceEquals(target, item) && ep.ParentIndexNumber is int s && ep.IndexNumber is int e)
        {
            label += $" S{s} · E{e}";
        }

        return (target.Id.ToString("N"), label, resume, (target as Episode)?.SeasonId.ToString("N"));
    }

    private BaseItem? FirstEpisode(User user, Guid parentId, bool unplayed)
        => _library.GetItemList(new InternalItemsQuery(user)
        {
            AncestorIds = [parentId],
            IncludeItemTypes = [BaseItemKind.Episode],
            IsVirtualItem = false,
            IsPlayed = unplayed ? false : null,
            Limit = 1,
            OrderBy = [(ItemSortBy.ParentIndexNumber, SortOrder.Ascending), (ItemSortBy.IndexNumber, SortOrder.Ascending)],
            DtoOptions = new DtoOptions(false)
        }).FirstOrDefault();

    private static List<LinkInfo> Links(BaseItem item, string kind)
    {
        var links = new List<LinkInfo>();
        if (item.GetProviderId(MetadataProvider.Imdb) is { Length: > 0 } imdb)
        {
            links.Add(new LinkInfo("IMDb", $"https://www.imdb.com/title/{imdb}/"));
        }

        if (item.GetProviderId(MetadataProvider.Tmdb) is { Length: > 0 } tmdb && kind is "movie" or "series" or "boxset")
        {
            var path = kind switch { "series" => "tv", "boxset" => "collection", _ => "movie" };
            links.Add(new LinkInfo("TMDB", $"https://www.themoviedb.org/{path}/{tmdb}"));
        }

        return links;
    }
}
