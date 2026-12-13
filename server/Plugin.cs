using Lamella.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Lamella;

/// <summary>
/// Lamella plugin entry point.
/// </summary>
public sealed class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    /// <summary>Stable plugin id. Never change after the first release.</summary>
    public static readonly Guid PluginId = new("3c5ad408-9a6f-458f-bd21-006c20de0638");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    /// <summary>Gets the active plugin instance.</summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public override string Name => "Lamella";

    /// <inheritdoc />
    public override Guid Id => PluginId;

    /// <inheritdoc />
    public override string Description =>
        "Modular, themeable layouts for Jellyfin Web: library pages built from sections, plus badges, hover previews and a pause screen.";

    /// <inheritdoc />
    public IEnumerable<PluginPageInfo> GetPages()
    {
        var ns = GetType().Namespace;
        yield return new PluginPageInfo
        {
            Name = Name,
            EmbeddedResourcePath = $"{ns}.Configuration.configPage.html"
        };
        yield return new PluginPageInfo
        {
            Name = "LamellaEditorJs",
            EmbeddedResourcePath = $"{ns}.Configuration.configPage.js"
        };
    }
}
