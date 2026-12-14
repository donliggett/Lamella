using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Lamella.Hosting;
using Lamella.Models;
using Microsoft.Extensions.Logging;

namespace Lamella.Components;

/// <summary>A theme's theme.json, as far as the server reads it. Treatments are read by the client.</summary>
public sealed class ThemeManifest
{
    public string Id { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public string? Description { get; set; }
}

/// <summary>A discovered theme, valid or not.</summary>
public sealed class ThemeInfo
{
    public required string Id { get; init; }

    public required string Name { get; init; }

    public string? Description { get; init; }

    /// <summary>"builtin" or "custom".</summary>
    public required string Origin { get; init; }

    /// <summary>Server-relative folder URL ending in '/', holding theme.css and theme.json.</summary>
    public required string BaseUrl { get; init; }

    public List<string> Errors { get; init; } = [];

    [JsonIgnore]
    public bool Valid => Errors.Count == 0;
}

/// <summary>
/// Discovers themes: built-in ones embedded under client/themes/&lt;id&gt;/, and custom ones placed by the
/// admin in &lt;plugins folder&gt;/configurations/Lamella/themes/&lt;id&gt;/. A theme is a folder with
/// theme.json (id, name, treatments) and theme.css (tokens and overrides).
/// </summary>
public sealed partial class ThemeRegistry
{
    /// <summary>The theme used when the configured one is missing or invalid.</summary>
    public const string DefaultId = "mono";

    private readonly ClientAssets _assets;
    private readonly ILogger<ThemeRegistry> _logger;

    public ThemeRegistry(ClientAssets assets, ILogger<ThemeRegistry> logger)
    {
        _assets = assets;
        _logger = logger;
    }

    /// <summary>Gets the folder custom themes are installed into.</summary>
    public static string CustomRoot =>
        Path.Combine(Plugin.Instance?.StorageRoot ?? Path.GetTempPath(), "themes");

    /// <summary>Lists all themes, valid or not: built-in first, then custom.</summary>
    public IReadOnlyList<ThemeInfo> All()
    {
        var list = LoadBuiltIn().ToList();
        var builtIn = list.Select(t => t.Id).ToHashSet(StringComparer.Ordinal);
        foreach (var t in LoadCustom())
        {
            if (builtIn.Contains(t.Id))
            {
                t.Errors.Add($"Id '{t.Id}' is already used by a built-in theme.");
            }

            list.Add(t);
        }

        return list;
    }

    /// <summary>The configured theme if it is valid, otherwise the default.</summary>
    public ThemeInfo Resolve(string? id)
    {
        var all = All();
        var theme = all.FirstOrDefault(t => t.Valid && t.Id == id);
        if (theme is not null)
        {
            return theme;
        }

        _logger.LogWarning("Lamella theme '{Id}' is missing or invalid; using '{Default}'", id, DefaultId);
        return all.First(t => t.Valid && t.Id == DefaultId);
    }

    private IEnumerable<ThemeInfo> LoadBuiltIn()
    {
        var version = _assets.CurrentVersion;
        foreach (var path in _assets.Paths().Where(p => p.StartsWith("themes/", StringComparison.Ordinal) && p.EndsWith("/theme.json", StringComparison.Ordinal)).Order(StringComparer.Ordinal))
        {
            var folder = path[..^"theme.json".Length];
            var file = _assets.Get(path);
            if (file is null)
            {
                continue;
            }

            yield return Build(file.Content, FolderName(folder), "builtin", $"Lamella/c/{version}/{folder}", _assets.Get(folder + "theme.css") is not null);
        }
    }

    private IEnumerable<ThemeInfo> LoadCustom()
    {
        var root = CustomRoot;
        if (!Directory.Exists(root))
        {
            yield break;
        }

        foreach (var dir in Directory.EnumerateDirectories(root).Order(StringComparer.Ordinal))
        {
            var jsonPath = Path.Combine(dir, "theme.json");
            if (!File.Exists(jsonPath))
            {
                continue;
            }

            byte[] bytes;
            try
            {
                bytes = File.ReadAllBytes(jsonPath);
            }
            catch (IOException ex)
            {
                _logger.LogWarning(ex, "Lamella could not read {Path}", jsonPath);
                continue;
            }

            var folderName = Path.GetFileName(dir);
            yield return Build(bytes, folderName, "custom", $"Lamella/t/{folderName}/", File.Exists(Path.Combine(dir, "theme.css")));
        }
    }

    private static ThemeInfo Build(byte[] json, string folderName, string origin, string baseUrl, bool hasCss)
    {
        var errors = new List<string>();
        ThemeManifest manifest;
        try
        {
            manifest = JsonSerializer.Deserialize<ThemeManifest>(json, Json.Options) ?? new ThemeManifest();
        }
        catch (JsonException ex)
        {
            manifest = new ThemeManifest();
            errors.Add("theme.json is not valid JSON: " + ex.Message);
        }

        // The folder name is the theme's id; an id in theme.json, if given, must agree.
        if (!IdPattern().IsMatch(folderName))
        {
            errors.Add("Folder name must be lowercase letters, digits and dashes.");
        }

        if (!string.IsNullOrEmpty(manifest.Id) && manifest.Id != folderName)
        {
            errors.Add($"Folder name '{folderName}' must match theme id '{manifest.Id}'.");
        }

        if (!hasCss)
        {
            errors.Add("theme.css not found.");
        }

        return new ThemeInfo
        {
            Id = folderName,
            Name = string.IsNullOrWhiteSpace(manifest.Name) ? folderName : manifest.Name,
            Description = manifest.Description,
            Origin = origin,
            BaseUrl = baseUrl,
            Errors = errors
        };
    }

    private static string FolderName(string folder) => folder.TrimEnd('/').Split('/')[^1];

    [GeneratedRegex("^[a-z0-9][a-z0-9-]{0,47}$")]
    private static partial Regex IdPattern();
}
