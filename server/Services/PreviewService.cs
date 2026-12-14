using System.Text.RegularExpressions;
using Jellyfin.Database.Implementations.Entities;
using Lamella.Models;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;

namespace Lamella.Services;

/// <summary>Trailer source for a preview.</summary>
public sealed record TrailerSource(string Kind, string Id, string? Container);

/// <summary>Hover preview / pause screen payload.</summary>
public sealed record Preview(
    ItemCard Card,
    string? Overview,
    string? Tagline,
    string? VideoSpec,
    string? AudioSpec,
    string[] People,
    TrailerSource? Trailer);

/// <summary>Builds hover previews: details, spec lines and the best trailer source.</summary>
public sealed partial class PreviewService
{
    private readonly ILibraryManager _library;
    private readonly ItemMapper _mapper;

    public PreviewService(ILibraryManager library, ItemMapper mapper)
    {
        _library = library;
        _mapper = mapper;
    }

    public Preview? For(Guid id, User user)
    {
        var item = _library.GetItemById(id);
        if (item is null || !item.IsVisible(user))
        {
            return null;
        }

        var (video, audio) = BadgeService.SpecLines(item);
        var people = _library.GetPeople(new InternalPeopleQuery { ItemId = item.Id, MaxListOrder = 4 })
            .Where(p => p.Type == Jellyfin.Data.Enums.PersonKind.Actor)
            .Select(p => p.Name)
            .Take(4)
            .ToArray();

        return new Preview(
            _mapper.Map(item, user, withOverview: false),
            item.Overview,
            string.IsNullOrWhiteSpace(item.Tagline) ? null : item.Tagline,
            video,
            audio,
            people,
            Trailer(item, user));
    }

    /// <summary>First playable trailer. <paramref name="always"/> ignores the hover trailer settings (details pages).</summary>
    public static TrailerSource? Trailer(BaseItem item, User user, bool always = false)
    {
        var config = Plugin.Instance?.Configuration;
        if ((always || config?.HoverLocalTrailers != false) && item is IHasTrailers withTrailers)
        {
            var local = withTrailers.LocalTrailers.FirstOrDefault(t => t.IsVisible(user));
            if (local is not null)
            {
                return new TrailerSource("local", local.Id.ToString("N"), local.Container);
            }
        }

        if (always || config?.HoverRemoteTrailers == true)
        {
            foreach (var url in item.RemoteTrailers.Select(t => t.Url).Where(u => !string.IsNullOrEmpty(u)))
            {
                var m = YouTubeKey().Match(url!);
                if (m.Success)
                {
                    return new TrailerSource("youtube", m.Groups[1].Value, null);
                }
            }
        }

        return null;
    }

    [GeneratedRegex(@"(?:youtube\.com/(?:watch\?v=|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})")]
    private static partial Regex YouTubeKey();
}
