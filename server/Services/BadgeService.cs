using Jellyfin.Database.Implementations.Entities;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Caching.Memory;

namespace Lamella.Services;

/// <summary>Compact technical badges for an item.</summary>
public sealed record Badge(string Id, string? Resolution, string? Hdr, string? Audio, float? Rating, string? OfficialRating);

/// <summary>Computes badges for many items at once (one request per screenful of cards).</summary>
public sealed class BadgeService
{
    private const int MaxIds = 120;

    private readonly ILibraryManager _library;
    private readonly IMemoryCache _cache;

    public BadgeService(ILibraryManager library, IMemoryCache cache)
    {
        _library = library;
        _cache = cache;
    }

    public List<Badge> For(IEnumerable<Guid> ids, User user)
    {
        var result = new List<Badge>();
        foreach (var id in ids.Distinct().Take(MaxIds))
        {
            var item = _library.GetItemById(id);
            if (item is null || !item.IsVisible(user))
            {
                continue;
            }

            // Badges describe files, not users, so they can be shared across users once visibility is checked.
            var badge = _cache.GetOrCreate($"lamella:badge:{id:N}:{item.DateModified.Ticks}", e =>
            {
                e.SlidingExpiration = TimeSpan.FromMinutes(30);
                return Compute(item);
            });
            if (badge is not null)
            {
                result.Add(badge);
            }
        }

        return result;
    }

    /// <summary>Gets a human spec line pair for an item: video ("2160P HDR10") and audio ("EAC3 5.1").</summary>
    public static (string? Video, string? Audio) SpecLines(BaseItem item)
    {
        if (item is not Video)
        {
            return (null, null);
        }

        var streams = item.GetMediaStreams();
        var video = streams.FirstOrDefault(s => s.Type == MediaStreamType.Video);
        var audio = streams.Where(s => s.Type == MediaStreamType.Audio).OrderByDescending(s => s.IsDefault).FirstOrDefault();

        string? v = null;
        if (video is not null)
        {
            var height = video.Height ?? 0;
            var label = height >= 2000 || (video.Width ?? 0) >= 3200 ? "2160P" : height >= 1000 ? "1080P" : height >= 700 ? "720P" : height > 0 ? $"{height}P" : null;
            v = string.Join(' ', new[] { label, Hdr(video) }.Where(x => x is not null));
        }

        string? a = null;
        if (audio is not null)
        {
            a = string.Join(' ', new[] { audio.Codec?.ToUpperInvariant(), Channels(audio.Channels), IsAtmos(audio) ? "ATMOS" : null }.Where(x => x is not null));
        }

        return (string.IsNullOrEmpty(v) ? null : v, string.IsNullOrEmpty(a) ? null : a);
    }

    private static Badge Compute(BaseItem item)
    {
        string? res = null, hdr = null, audioLabel = null;
        if (item is Video)
        {
            var streams = item.GetMediaStreams();
            var video = streams.FirstOrDefault(s => s.Type == MediaStreamType.Video);
            if (video is not null)
            {
                var h = video.Height ?? 0;
                var w = video.Width ?? 0;
                res = h >= 2000 || w >= 3200 ? "4K" : h >= 1000 || w >= 1800 ? "1080p" : h >= 700 || w >= 1200 ? "720p" : h > 0 ? "SD" : null;
                hdr = Hdr(video);
            }

            var audio = streams.Where(s => s.Type == MediaStreamType.Audio).OrderByDescending(s => s.IsDefault).FirstOrDefault();
            if (audio is not null)
            {
                audioLabel = IsAtmos(audio) ? "Atmos"
                    : (audio.Profile ?? string.Empty).Contains("DTS:X", StringComparison.OrdinalIgnoreCase) ? "DTS:X"
                    : string.Equals(audio.Codec, "truehd", StringComparison.OrdinalIgnoreCase) ? "TrueHD"
                    : Channels(audio.Channels);
            }
        }

        return new Badge(item.Id.ToString("N"), res, hdr, audioLabel, item.CommunityRating, string.IsNullOrEmpty(item.OfficialRating) ? null : item.OfficialRating);
    }

    private static string? Hdr(MediaStream video)
    {
        var name = video.VideoRangeType.ToString();
        if (name.StartsWith("DOVI", StringComparison.Ordinal))
        {
            return "DV";
        }

        return name switch
        {
            "HDR10Plus" => "HDR10+",
            "HDR10" => "HDR10",
            "HLG" => "HLG",
            _ => null
        };
    }

    private static bool IsAtmos(MediaStream audio)
        => (audio.Profile ?? string.Empty).Contains("Atmos", StringComparison.OrdinalIgnoreCase)
           || (audio.DisplayTitle ?? string.Empty).Contains("Atmos", StringComparison.OrdinalIgnoreCase);

    private static string? Channels(int? channels) => channels switch
    {
        >= 8 => "7.1",
        >= 6 => "5.1",
        2 => "2.0",
        1 => "1.0",
        _ => null
    };
}
