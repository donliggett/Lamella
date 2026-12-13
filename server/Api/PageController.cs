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

    public PageController(IUserManager users, PageService pages, OverrideService overrides)
        : base(users)
    {
        _pages = pages;
        _overrides = overrides;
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

        if (!LayoutService.IsValidScope(scope) || scope.StartsWith("type:", StringComparison.Ordinal))
        {
            return BadRequest("scope must be 'home' or 'lib:<id>'.");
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
