using System.Collections.Concurrent;
using System.Text.Json;
using Lamella.Models;
using Microsoft.Extensions.Logging;

namespace Lamella.Services;

/// <summary>
/// Small JSON file store under <see cref="Plugin.StorageRoot"/>, with an in-memory copy of each file.
/// Writes are atomic (temp file + move).
/// </summary>
public sealed class JsonStore
{
    private readonly ConcurrentDictionary<string, object?> _cache = new(StringComparer.Ordinal);
    private readonly Lock _writeGate = new();
    private readonly ILogger<JsonStore> _logger;

    public JsonStore(ILogger<JsonStore> logger)
    {
        _logger = logger;
    }

    private static string Root => Plugin.Instance?.StorageRoot ?? Path.Combine(Path.GetTempPath(), "lamella");

    public T? Read<T>(string relativePath)
        where T : class
    {
        if (_cache.TryGetValue(relativePath, out var hit))
        {
            return hit as T;
        }

        var full = Path.Combine(Root, relativePath);
        T? value = null;
        if (File.Exists(full))
        {
            try
            {
                value = JsonSerializer.Deserialize<T>(File.ReadAllBytes(full), Json.Options);
            }
            catch (Exception ex) when (ex is IOException or JsonException)
            {
                _logger.LogWarning(ex, "Lamella could not read {Path}", full);
            }
        }

        _cache[relativePath] = value;
        return value;
    }

    public void Write<T>(string relativePath, T value)
        where T : class
    {
        var full = Path.Combine(Root, relativePath);
        lock (_writeGate)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(full)!);
            var tmp = full + ".tmp";
            File.WriteAllBytes(tmp, JsonSerializer.SerializeToUtf8Bytes(value, Json.Options));
            File.Move(tmp, full, overwrite: true);
            _cache[relativePath] = value;
        }
    }

    public void Delete(string relativePath)
    {
        var full = Path.Combine(Root, relativePath);
        lock (_writeGate)
        {
            if (File.Exists(full))
            {
                File.Delete(full);
            }

            _cache[relativePath] = null;
        }
    }

    public IEnumerable<string> List(string relativeDir)
    {
        var full = Path.Combine(Root, relativeDir);
        return Directory.Exists(full)
            ? Directory.EnumerateFiles(full, "*.json").Select(Path.GetFileNameWithoutExtension).OfType<string>()
            : [];
    }
}
