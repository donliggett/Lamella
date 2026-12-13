using System.Text;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Lamella.Hosting;

/// <summary>
/// Reads jellyfin-web's index.html once, injects the Lamella loader, and keeps the result in memory.
/// The cache is rebuilt when index.html changes on disk or the client version changes.
/// Nothing is ever written to the web folder.
/// </summary>
public sealed class IndexHtmlCache
{
    private const string Marker = "data-lamella";

    private readonly IApplicationPaths _paths;
    private readonly ClientAssets _assets;
    private readonly ILogger<IndexHtmlCache> _logger;
    private readonly Lock _gate = new();
    private Entry? _entry;

    public IndexHtmlCache(IApplicationPaths paths, ClientAssets assets, ILogger<IndexHtmlCache> logger)
    {
        _paths = paths;
        _assets = assets;
        _logger = logger;
    }

    /// <summary>Gets the patched index.html, or null if it cannot be read.</summary>
    public Entry? Get()
    {
        var file = new FileInfo(Path.Combine(_paths.WebPath, "index.html"));
        if (!file.Exists)
        {
            return null;
        }

        var version = _assets.CurrentVersion;
        var current = _entry;
        if (current is not null && current.SourceStamp == file.LastWriteTimeUtc.Ticks && current.SourceLength == file.Length && current.Version == version)
        {
            return current;
        }

        lock (_gate)
        {
            current = _entry;
            if (current is not null && current.SourceStamp == file.LastWriteTimeUtc.Ticks && current.SourceLength == file.Length && current.Version == version)
            {
                return current;
            }

            try
            {
                var html = File.ReadAllText(file.FullName, Encoding.UTF8);
                var patched = Inject(html, version);
                var bytes = Encoding.UTF8.GetBytes(patched);
                current = new Entry(bytes, $"\"lamella-{version}-{file.LastWriteTimeUtc.Ticks:x}\"", file.LastWriteTimeUtc.Ticks, file.Length, version);
                _entry = current;
                return current;
            }
            catch (IOException ex)
            {
                _logger.LogWarning(ex, "Lamella could not read {Path}", file.FullName);
                return null;
            }
        }
    }

    private static string Inject(string html, string version)
    {
        if (html.Contains(Marker, StringComparison.Ordinal))
        {
            return html;
        }

        // Relative to /web/, so it resolves correctly under any configured base URL.
        var tags =
            $"<link rel=\"modulepreload\" href=\"../Lamella/c/{version}/loader.js\" {Marker}>" +
            $"<script type=\"module\" src=\"../Lamella/c/{version}/loader.js\" {Marker}></script>";

        var idx = html.LastIndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        return idx < 0 ? html + tags : html.Insert(idx, tags);
    }

    /// <summary>A cached, patched index.html.</summary>
    public sealed record Entry(byte[] Content, string ETag, long SourceStamp, long SourceLength, string Version);
}
