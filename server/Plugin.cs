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
        StorageRoot = Path.Combine(applicationPaths.PluginConfigurationsPath, "Lamella");
        Instance = this;
        MigrateStorage();
    }

    /// <summary>Gets the active plugin instance.</summary>
    public static Plugin? Instance { get; private set; }

    /// <summary>
    /// Gets the folder for layouts, users' arrangements and custom components:
    /// <c>plugins/configurations/Lamella</c>, next to the plugin's settings file and independent of
    /// the assembly name and the installed version.
    /// </summary>
    public string StorageRoot { get; }

    /// <inheritdoc />
    public override string Name => "Lamella";

    /// <inheritdoc />
    public override Guid Id => PluginId;

    /// <inheritdoc />
    public override string Description =>
        "Modular, themeable layouts for Jellyfin Web: library pages built from sections, plus badges, hover previews and a pause screen.";

    /// <summary>Moves data from the old per-plugin data folder (before 0.2.0), once.</summary>
    private void MigrateStorage()
    {
        var old = DataFolderPath;
        if (string.IsNullOrEmpty(old) || !Directory.Exists(old) || PathsEqual(old, StorageRoot))
        {
            return;
        }

        Directory.CreateDirectory(StorageRoot);
        foreach (var name in new[] { "layouts", "users", "components" })
        {
            var from = Path.Combine(old, name);
            var to = Path.Combine(StorageRoot, name);
            if (!Directory.Exists(from) || Directory.Exists(to))
            {
                continue;
            }

            try
            {
                Directory.Move(from, to);
            }
            catch (IOException)
            {
                CopyDirectory(from, to); // across volumes; the old copy stays as a backup
            }
        }

        try
        {
            if (!Directory.EnumerateFileSystemEntries(old).Any())
            {
                Directory.Delete(old);
            }
        }
        catch (IOException)
        {
            // leaving an empty folder behind is harmless
        }
    }

    private static void CopyDirectory(string from, string to)
    {
        foreach (var dir in Directory.EnumerateDirectories(from, "*", SearchOption.AllDirectories))
        {
            Directory.CreateDirectory(Path.Combine(to, Path.GetRelativePath(from, dir)));
        }

        Directory.CreateDirectory(to);
        foreach (var file in Directory.EnumerateFiles(from, "*", SearchOption.AllDirectories))
        {
            File.Copy(file, Path.Combine(to, Path.GetRelativePath(from, file)), overwrite: false);
        }
    }

    private static bool PathsEqual(string a, string b)
        => string.Equals(Path.GetFullPath(a).TrimEnd(Path.DirectorySeparatorChar), Path.GetFullPath(b).TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase);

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
