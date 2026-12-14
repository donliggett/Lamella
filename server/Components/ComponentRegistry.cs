using System.Text.Json;
using System.Text.RegularExpressions;
using Lamella.Hosting;
using Lamella.Models;
using Microsoft.Extensions.Logging;

namespace Lamella.Components;

/// <summary>
/// Discovers components: built-in ones embedded in the client, and custom ones placed by the
/// admin in &lt;plugin data&gt;/components/&lt;id&gt;/. Every component is described by its component.json.
/// </summary>
public sealed partial class ComponentRegistry
{
    private static readonly HashSet<string> Kinds = ["contained", "universal"];

    private static readonly HashSet<string> Scopes =
        ["home", "movies", "tvshows", "music", "musicvideos", "books", "homevideos", "boxsets", "playlists", "mixed", "details"];

    private static readonly HashSet<string> Sources = ["latest", "query", "resume", "nextup", "genres", "studios", "decades", "collections", "similar", "children", "seasons", "people", "none"];

    private static readonly HashSet<string> PropTypes = ["text", "enum", "bool", "int", "range", "color"];

    private readonly ClientAssets _assets;
    private readonly ILogger<ComponentRegistry> _logger;
    private readonly Lock _gate = new();
    private (string Key, IReadOnlyList<ComponentInfo> List)? _cache;

    public ComponentRegistry(ClientAssets assets, ILogger<ComponentRegistry> logger)
    {
        _assets = assets;
        _logger = logger;
    }

    /// <summary>Gets the folder custom components are installed into.</summary>
    public static string CustomRoot =>
        Path.Combine(Plugin.Instance?.DataFolderPath ?? Path.GetTempPath(), "components");

    /// <summary>Lists all components, valid or not. Cached until the client version or custom folder changes.</summary>
    public IReadOnlyList<ComponentInfo> All()
    {
        var key = _assets.CurrentVersion + "|" + CustomStamp();
        var cached = _cache;
        if (cached is not null && cached.Value.Key == key && _assets.CurrentVersion != "dev")
        {
            return cached.Value.List;
        }

        lock (_gate)
        {
            var list = new List<ComponentInfo>();
            list.AddRange(LoadBuiltIn());
            list.AddRange(LoadCustom());
            _cache = (key, list);
            return list;
        }
    }

    /// <summary>Finds a valid component by id.</summary>
    public ComponentInfo? Find(string id) => All().FirstOrDefault(c => c.Valid && c.Manifest.Id == id);

    private IEnumerable<ComponentInfo> LoadBuiltIn()
    {
        var version = _assets.CurrentVersion;
        foreach (var path in _assets.Paths().Where(p => p.EndsWith("/component.json", StringComparison.Ordinal)).Order(StringComparer.Ordinal))
        {
            var folder = path[..^"component.json".Length];
            if (!folder.StartsWith("sections/", StringComparison.Ordinal) && !folder.StartsWith("enhancers/", StringComparison.Ordinal))
            {
                continue;
            }

            var file = _assets.Get(path);
            if (file is null)
            {
                continue;
            }

            yield return Build(file.Content, "builtin", $"Lamella/c/{version}/{folder}", f => _assets.Get(folder + f) is not null);
        }
    }

    private IEnumerable<ComponentInfo> LoadCustom()
    {
        var root = CustomRoot;
        if (!Directory.Exists(root))
        {
            yield break;
        }

        foreach (var dir in Directory.EnumerateDirectories(root).Order(StringComparer.Ordinal))
        {
            var manifestPath = Path.Combine(dir, "component.json");
            if (!File.Exists(manifestPath))
            {
                continue;
            }

            byte[] bytes;
            try
            {
                bytes = File.ReadAllBytes(manifestPath);
            }
            catch (IOException ex)
            {
                _logger.LogWarning(ex, "Lamella could not read {Path}", manifestPath);
                continue;
            }

            var folderName = Path.GetFileName(dir);
            var info = Build(bytes, "custom", $"Lamella/x/{folderName}/", f => File.Exists(Path.Combine(dir, f)));
            if (info.Manifest.Id != folderName)
            {
                info.Errors.Add($"Folder name '{folderName}' must match manifest id '{info.Manifest.Id}'.");
            }

            yield return info;
        }
    }

    private static ComponentInfo Build(byte[] json, string origin, string baseUrl, Func<string, bool> fileExists)
    {
        ComponentManifest manifest;
        var errors = new List<string>();
        try
        {
            manifest = JsonSerializer.Deserialize<ComponentManifest>(json, Json.Options) ?? new ComponentManifest();
        }
        catch (JsonException ex)
        {
            manifest = new ComponentManifest { Id = "(unreadable)", Name = "(unreadable)" };
            errors.Add("component.json is not valid JSON: " + ex.Message);
            return new ComponentInfo { Manifest = manifest, Origin = origin, BaseUrl = baseUrl, Errors = errors };
        }

        if (!IdPattern().IsMatch(manifest.Id))
        {
            errors.Add("id must be lowercase letters, digits and dashes.");
        }

        if (string.IsNullOrWhiteSpace(manifest.Name))
        {
            errors.Add("name is required.");
        }

        if (!Kinds.Contains(manifest.Kind))
        {
            errors.Add("kind must be 'contained' or 'universal'.");
        }

        if (manifest.Kind == "contained" && manifest.Fits.Length == 0)
        {
            errors.Add("fits must list at least one scope.");
        }

        foreach (var f in manifest.Fits.Where(f => !Scopes.Contains(f)))
        {
            errors.Add($"Unknown scope in fits: '{f}'.");
        }

        foreach (var s in (manifest.Data?.Sources ?? []).Where(s => !Sources.Contains(s)))
        {
            errors.Add($"Unknown data source: '{s}'.");
        }

        foreach (var (name, prop) in manifest.Props.Where(p => !PropTypes.Contains(p.Value.Type)))
        {
            errors.Add($"Prop '{name}' has unknown type '{prop.Type}'.");
        }

        if (!SafeRelative(manifest.Entry) || !fileExists(manifest.Entry))
        {
            errors.Add($"entry '{manifest.Entry}' not found.");
        }

        if (manifest.Css is not null && (!SafeRelative(manifest.Css) || !fileExists(manifest.Css)))
        {
            errors.Add($"css '{manifest.Css}' not found.");
        }

        return new ComponentInfo { Manifest = manifest, Origin = origin, BaseUrl = baseUrl, Errors = errors };
    }

    private static bool SafeRelative(string path)
        => !string.IsNullOrWhiteSpace(path) && !path.Contains("..", StringComparison.Ordinal) && !Path.IsPathRooted(path);

    private static string CustomStamp()
    {
        var root = CustomRoot;
        if (!Directory.Exists(root))
        {
            return "none";
        }

        // Cheap change detector: newest write time across manifests.
        long newest = 0;
        foreach (var f in Directory.EnumerateFiles(root, "component.json", SearchOption.AllDirectories))
        {
            newest = Math.Max(newest, File.GetLastWriteTimeUtc(f).Ticks);
        }

        return newest.ToString(System.Globalization.CultureInfo.InvariantCulture);
    }

    [GeneratedRegex("^[a-z0-9][a-z0-9-]{0,47}$")]
    private static partial Regex IdPattern();
}
