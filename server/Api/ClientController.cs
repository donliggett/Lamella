using Jellyfin.Data;
using Jellyfin.Database.Implementations.Enums;
using Lamella.Components;
using Lamella.Hosting;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lamella.Api;

/// <summary>Client delivery: assets, custom component and theme files, and the per-user manifest.</summary>
public sealed class ClientController : LamellaControllerBase
{
    private readonly ClientAssets _assets;
    private readonly ComponentRegistry _registry;
    private readonly ThemeRegistry _themes;
    private readonly IUserViewManager _views;
    private readonly ILibraryManager _library;

    public ClientController(IUserManager users, ClientAssets assets, ComponentRegistry registry, ThemeRegistry themes, IUserViewManager views, ILibraryManager library)
        : base(users)
    {
        _assets = assets;
        _registry = registry;
        _themes = themes;
        _views = views;
        _library = library;
    }

    /// <summary>Serves a built-in client file. Immutable when the version matches the current build.</summary>
    [HttpGet("c/{version}/{**path}")]
    [AllowAnonymous]
    public IActionResult Asset([FromRoute] string version, [FromRoute] string path)
    {
        var file = _assets.Get(path);
        if (file is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = version == _assets.Version && version == _assets.CurrentVersion
            ? "public, max-age=31536000, immutable"
            : "no-cache";
        return Serve(file);
    }

    /// <summary>Serves a file of an admin-installed custom component.</summary>
    [HttpGet("x/{id}/{**path}")]
    [AllowAnonymous]
    public IActionResult CustomFile([FromRoute] string id, [FromRoute] string path)
        => ServeFromFolder(ComponentRegistry.CustomRoot, id, path);

    /// <summary>Serves a file of an admin-installed custom theme.</summary>
    [HttpGet("t/{id}/{**path}")]
    [AllowAnonymous]
    public IActionResult ThemeFile([FromRoute] string id, [FromRoute] string path)
        => ServeFromFolder(ThemeRegistry.CustomRoot, id, path);

    private IActionResult ServeFromFolder(string folder, string id, string path)
    {
        var root = Path.GetFullPath(Path.Combine(folder, id));
        var full = Path.GetFullPath(Path.Combine(root, path));
        if (id.Contains("..", StringComparison.Ordinal) || !full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal)
            || !System.IO.File.Exists(full) || !ClientAssets.IsServable(full))
        {
            return NotFound();
        }

        var bytes = System.IO.File.ReadAllBytes(full);
        Response.Headers.CacheControl = "no-cache";
        return Serve(new ClientFile(bytes, ClientAssets.GetContentType(full), ClientAssets.Hash(bytes)));
    }

    /// <summary>Everything the loader needs for this user: version, theme, settings, components, libraries.</summary>
    [HttpGet("Manifest")]
    [Authorize]
    public IActionResult Manifest()
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        var config = Plugin.Instance!.Configuration;
        var version = _assets.CurrentVersion;
        var theme = _themes.Resolve(config.Theme);

        var libraries = _views.GetUserViews(new UserViewQuery { User = user })
            .Select(f => new
            {
                id = f.Id.ToString("N"),
                name = f.Name,
                collectionType = ((f as CollectionFolder)?.CollectionType ?? (f as UserView)?.CollectionType ?? _library.GetContentType(f))?.ToString()
            })
            .ToList();

        var components = _registry.All()
            .Where(c => c.Valid)
            .Select(c => new
            {
                id = c.Manifest.Id,
                kind = c.Manifest.Kind,
                origin = c.Origin,
                baseUrl = c.BaseUrl,
                entry = c.Manifest.Entry,
                css = c.Manifest.Css,
                variants = c.Manifest.Variants
            });

        return JsonOk(new
        {
            version,
            theme = new { id = theme.Id, baseUrl = theme.BaseUrl },
            isAdmin = user.HasPermission(PermissionKind.IsAdministrator),
            entryPoints = config.EntryPoints,
            takeOver = new { home = config.TakeOverHome, libraries = config.TakeOverLibraries, details = config.TakeOverDetails, classicTypes = config.ClassicTypes },
            libraries,
            enhancers = new
            {
                badges = config.BadgesEnabled ? new { resolution = config.BadgeResolution, hdr = config.BadgeHdr, audio = config.BadgeAudio, rating = config.BadgeRating } : null,
                hover = config.HoverEnabled ? new { delayMs = config.HoverDelayMs } : null,
                pause = config.PauseEnabled ? new { delayMs = config.PauseDelayMs } : null,
                player = config.PlayerEnabled ? new { } : null
            },
            components
        });
    }

    private IActionResult Serve(ClientFile file)
    {
        Response.Headers.ETag = file.ETag;
        if (Request.Headers.IfNoneMatch == file.ETag)
        {
            return StatusCode(StatusCodes.Status304NotModified);
        }

        return File(file.Content, file.ContentType);
    }
}
