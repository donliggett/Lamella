using Jellyfin.Data;
using Jellyfin.Database.Implementations.Enums;
using Lamella.Models;
using Lamella.Services;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Lamella.Api;

/// <summary>Pages and the current user's layout changes.</summary>
[Authorize]
public sealed class PageController : LamellaControllerBase
{
    private readonly PageService _pages;
    private readonly OverrideService _overrides;
    private readonly SourceResolver _sources;
    private readonly ILibraryManager _library;

    public PageController(IUserManager users, PageService pages, OverrideService overrides, SourceResolver sources, ILibraryManager library)
        : base(users)
    {
        _pages = pages;
        _overrides = overrides;
        _sources = sources;
        _library = library;
    }

    /// <summary>Paged items under a library or folder, for the browse and episodes sections.</summary>
    [HttpGet("Items")]
    public IActionResult Items(
        [FromQuery] Guid parentId,
        [FromQuery] string? collectionType,
        [FromQuery] string? types,
        [FromQuery] string? sort,
        [FromQuery] string? order,
        [FromQuery] int skip = 0,
        [FromQuery] int limit = 60,
        [FromQuery] string? genre = null,
        [FromQuery] string? studio = null,
        [FromQuery] int? decade = null,
        [FromQuery] bool unplayed = false,
        [FromQuery] bool favorites = false,
        [FromQuery] string? startsWith = null)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        var parent = _library.GetItemById(parentId);
        if (parent is null || !parent.IsVisible(user))
        {
            return NotFound();
        }

        var spec = new DataSpec
        {
            Source = "query",
            Sort = sort,
            Order = order,
            Limit = limit,
            ItemTypes = string.IsNullOrWhiteSpace(types) ? null : types.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            Genre = genre,
            Studio = studio,
            Decade = decade,
            Unplayed = unplayed ? true : null,
            Favorites = favorites ? true : null
        };

        return JsonOk(_sources.Page(spec, user, parentId, collectionType, skip, startsWith));
    }

    /// <summary>A whole page: resolved layout (after the user's diff) plus every section's data.</summary>
    [HttpGet("Page")]
    public IActionResult Page([FromQuery] string scope, [FromQuery] bool draft = false)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        var isItem = scope.StartsWith("item:", StringComparison.Ordinal) && Guid.TryParse(scope[5..], out _);
        if (!isItem && (!LayoutService.IsValidScope(scope) || !(scope == "home" || scope.StartsWith("lib:", StringComparison.Ordinal))))
        {
            return BadRequest("scope must be 'home', 'lib:<id>' or 'item:<id>'.");
        }

        // Drafts are admin-only previews of unsaved layouts.
        draft = draft && user.HasPermission(PermissionKind.IsAdministrator);

        var page = _pages.Build(user, scope, draft);
        return page is null ? NotFound() : JsonOk(page);
    }

    [HttpGet("Me/Overrides")]
    public IActionResult GetOverrides([FromQuery] string scope)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        return JsonOk(_overrides.Get(user.Id, scope) ?? new UserDiff());
    }

    [HttpPut("Me/Overrides")]
    public async Task<IActionResult> SetOverrides([FromQuery] string scope)
    {
        var diff = await ReadBody<UserDiff>().ConfigureAwait(false);
        if (diff is null)
        {
            return BadRequest();
        }

        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        if (!LayoutService.IsValidScope(scope))
        {
            return BadRequest();
        }

        _overrides.Set(user.Id, scope, diff);
        return NoContent();
    }

    [HttpDelete("Me/Overrides")]
    public IActionResult ClearOverrides([FromQuery] string scope)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        _overrides.Clear(user.Id, scope);
        return NoContent();
    }
}
