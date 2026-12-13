using MediaBrowser.Model.Plugins;

namespace Lamella.Configuration;

/// <summary>
/// Admin settings. Persisted by Jellyfin as XML; keep members public and settable.
/// Layouts are stored separately as JSON (see <see cref="Services.LayoutService"/>).
/// </summary>
public sealed class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>Master switch. When false the loader is not injected.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Theme id (a folder under client/themes).</summary>
    public string Theme { get; set; } = "mono";

    /// <summary>
    /// Library types whose library links open Lamella pages instead of the native page
    /// (e.g. "movies", "tvshows"). Empty by default: installing never changes native navigation.
    /// </summary>
    public string[] LibraryLinks { get; set; } = [];

    /// <summary>Show "Lamella view" entry points on native pages and in the header.</summary>
    public bool EntryPoints { get; set; } = true;

    /// <summary>Seconds a resolved page is cached per user.</summary>
    public int PageCacheSeconds { get; set; } = 60;

    /// <summary>
    /// Optional absolute path to a client folder on disk. When set, the client is served from
    /// there uncached instead of from the embedded copy (live editing without rebuilding).
    /// </summary>
    public string ClientOverridePath { get; set; } = string.Empty;

    // ---- universal components (enhancers) ------------------------------------

    public bool BadgesEnabled { get; set; } = true;

    public bool BadgeResolution { get; set; } = true;

    public bool BadgeHdr { get; set; } = true;

    public bool BadgeAudio { get; set; } = true;

    public bool BadgeRating { get; set; } = true;

    public bool HoverEnabled { get; set; } = true;

    public int HoverDelayMs { get; set; } = 450;

    public bool HoverLocalTrailers { get; set; } = true;

    /// <summary>YouTube trailers in the hover preview. Off by default: third-party request.</summary>
    public bool HoverRemoteTrailers { get; set; }

    public bool PauseEnabled { get; set; } = true;

    public int PauseDelayMs { get; set; } = 2500;
}
