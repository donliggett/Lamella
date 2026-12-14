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

    /// <summary>Theme id: a built-in theme (client/themes) or a custom one (configurations/Lamella/themes). Falls back to mono.</summary>
    public string Theme { get; set; } = "mono";

    /// <summary>Home opens the Lamella layout instead of the native home page.</summary>
    public bool TakeOverHome { get; set; } = true;

    /// <summary>Library pages open the Lamella layout instead of the native page.</summary>
    public bool TakeOverLibraries { get; set; } = true;

    /// <summary>Open Lamella details pages for films, series, seasons, episodes and collections.</summary>
    public bool TakeOverDetails { get; set; } = true;

    /// <summary>
    /// Library types that keep their native page even when <see cref="TakeOverLibraries"/> is on
    /// (e.g. "books"). The native page is always reachable from "Classic view".
    /// Music is native by default until Lamella has music library sections.
    /// </summary>
    public string[] ClassicTypes { get; set; } = ["music"];

    /// <summary>Show the Lamella header button, and "Lamella view" on native pages Lamella does not take over.</summary>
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

    /// <summary>Lamella's music player (mini bar and now playing) replaces Jellyfin's bar during music.</summary>
    public bool PlayerEnabled { get; set; } = true;

    public bool PauseEnabled { get; set; } = true;

    public int PauseDelayMs { get; set; } = 2500;
}
