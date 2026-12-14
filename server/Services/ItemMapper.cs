using Jellyfin.Database.Implementations.Entities;
using Lamella.Models;
using MediaBrowser.Controller.Drawing;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;

namespace Lamella.Services;

/// <summary>Maps library items to the compact card shape sent to the client.</summary>
public sealed class ItemMapper
{
    private static readonly ImageType[] CardImages = [ImageType.Primary, ImageType.Backdrop, ImageType.Logo, ImageType.Thumb];

    private readonly IImageProcessor _images;
    private readonly IUserDataManager _userData;

    public ItemMapper(IImageProcessor images, IUserDataManager userData)
    {
        _images = images;
        _userData = userData;
    }

    public ItemCard Map(BaseItem item, User? user, bool withOverview = true)
    {
        var tags = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var type in CardImages)
        {
            if (item.HasImage(type, 0))
            {
                var info = item.GetImageInfo(type, 0);
                if (info is not null)
                {
                    tags[type.ToString()] = _images.GetImageCacheTag(item, info);
                }
            }
        }

        string? backdropFrom = null;
        string? seriesName = null;
        string? subtitle = null;
        if (item is Episode ep)
        {
            seriesName = ep.SeriesName;
            subtitle = ep.ParentIndexNumber is int s && ep.IndexNumber is int e ? $"S{s:00} · E{e:00}" : null;
            if (!tags.ContainsKey("Backdrop") && !ep.SeriesId.Equals(Guid.Empty))
            {
                backdropFrom = ep.SeriesId.ToString("N");
            }
        }

        double? progress = null;
        bool? played = null;
        var data = user is null ? null : _userData.GetUserData(user, item);
        if (data is not null)
        {
            played = data.Played ? true : null;
            if (data.PlaybackPositionTicks > 0 && item.RunTimeTicks is long total && total > 0)
            {
                progress = Math.Clamp((double)data.PlaybackPositionTicks / total, 0, 1);
            }
        }

        var overview = withOverview ? Trim(item.Overview, 320) : null;

        return new ItemCard
        {
            Id = item.Id.ToString("N"),
            Type = item.GetBaseItemKind().ToString(),
            Name = item.Name,
            Year = item.ProductionYear,
            Rating = item.CommunityRating,
            OfficialRating = string.IsNullOrEmpty(item.OfficialRating) ? null : item.OfficialRating,
            RuntimeMinutes = item.RunTimeTicks is long t ? (int)TimeSpan.FromTicks(t).TotalMinutes : null,
            Overview = overview,
            Genres = item.Genres is { Length: > 0 } g ? g.Take(3).ToArray() : null,
            SeriesName = seriesName,
            Subtitle = subtitle,
            ImageTags = tags.Count > 0 ? tags : null,
            BackdropItemId = backdropFrom,
            Progress = progress,
            Played = played
        };
    }

    private static string? Trim(string? text, int max)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        text = text.Trim();
        if (text.Length <= max)
        {
            return text;
        }

        var cut = text.LastIndexOf(' ', max);
        return text[..(cut > max / 2 ? cut : max)] + "…";
    }
}
