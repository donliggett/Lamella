using System.Collections.Frozen;
using System.Security.Cryptography;
using Microsoft.Extensions.Logging;

namespace Lamella.Hosting;

/// <summary>A single client file held in memory.</summary>
public sealed record ClientFile(byte[] Content, string ContentType, string ETag);

/// <summary>
/// Holds the embedded browser client in memory and gives it one content-hashed version.
/// Every asset URL carries that version, so responses can be cached as immutable.
/// </summary>
public sealed class ClientAssets
{
    private const string Prefix = "client/";

    private static readonly FrozenDictionary<string, string> ContentTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".js"] = "text/javascript; charset=utf-8",
        [".css"] = "text/css; charset=utf-8",
        [".svg"] = "image/svg+xml",
        [".json"] = "application/json; charset=utf-8",
        [".woff2"] = "font/woff2"
    }.ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);

    private readonly FrozenDictionary<string, ClientFile> _embedded;
    private readonly ILogger<ClientAssets> _logger;

    public ClientAssets(ILogger<ClientAssets> logger)
    {
        _logger = logger;
        var asm = typeof(ClientAssets).Assembly;
        var files = new Dictionary<string, ClientFile>(StringComparer.Ordinal);
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);

        foreach (var name in asm.GetManifestResourceNames().Order(StringComparer.Ordinal))
        {
            // MSBuild's %(RecursiveDir) uses '\' on Windows builds; normalize.
            var logical = name.Replace('\\', '/');
            if (!logical.StartsWith(Prefix, StringComparison.Ordinal))
            {
                continue;
            }

            using var stream = asm.GetManifestResourceStream(name)!;
            using var ms = new MemoryStream();
            stream.CopyTo(ms);
            var bytes = ms.ToArray();
            var path = logical[Prefix.Length..];

            sha.AppendData(System.Text.Encoding.UTF8.GetBytes(path));
            sha.AppendData(bytes);
            files[path] = new ClientFile(bytes, GetContentType(path), Hash(bytes));
        }

        _embedded = files.ToFrozenDictionary(StringComparer.Ordinal);
        Version = Convert.ToHexStringLower(sha.GetHashAndReset())[..12];
        _logger.LogInformation("Lamella client loaded: {Count} files, version {Version}", _embedded.Count, Version);
    }

    /// <summary>Gets the content hash of the embedded client.</summary>
    public string Version { get; }

    /// <summary>Gets the override folder if one is configured and exists, otherwise null.</summary>
    public static string? OverrideRoot
    {
        get
        {
            var path = Plugin.Instance?.Configuration.ClientOverridePath;
            return !string.IsNullOrWhiteSpace(path) && Directory.Exists(path) ? Path.GetFullPath(path) : null;
        }
    }

    /// <summary>Gets the version that should appear in URLs right now.</summary>
    public string CurrentVersion => OverrideRoot is null ? Version : "dev";

    /// <summary>Lists every client file path (relative, '/'-separated) currently served.</summary>
    public IEnumerable<string> Paths()
    {
        var root = OverrideRoot;
        if (root is null)
        {
            return _embedded.Keys;
        }

        return Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories)
            .Where(f => ContentTypes.ContainsKey(Path.GetExtension(f)))
            .Select(f => Path.GetRelativePath(root, f).Replace('\\', '/'))
            .ToList();
    }

    /// <summary>Resolves a client file, from the override folder when configured.</summary>
    public ClientFile? Get(string path)
    {
        if (string.IsNullOrEmpty(path) || path.Contains("..", StringComparison.Ordinal))
        {
            return null;
        }

        var root = OverrideRoot;
        if (root is null)
        {
            return _embedded.GetValueOrDefault(path);
        }

        var full = Path.GetFullPath(Path.Combine(root, path));
        if (!full.StartsWith(root, StringComparison.Ordinal) || !File.Exists(full) || !IsServable(full))
        {
            return null;
        }

        var bytes = File.ReadAllBytes(full);
        return new ClientFile(bytes, GetContentType(full), Hash(bytes));
    }

    /// <summary>Gets whether a file has a type the client may serve.</summary>
    public static bool IsServable(string path) => ContentTypes.ContainsKey(Path.GetExtension(path));

    public static string GetContentType(string path)
        => ContentTypes.GetValueOrDefault(Path.GetExtension(path), "application/octet-stream");

    public static string Hash(byte[] bytes)
        => "\"" + Convert.ToHexStringLower(SHA256.HashData(bytes))[..16] + "\"";
}
