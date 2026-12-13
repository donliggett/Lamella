using Lamella.Services;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Lamella.Api;

/// <summary>Data for universal components: badges and previews.</summary>
[Authorize]
public sealed class EnhancersController : LamellaControllerBase
{
    private readonly BadgeService _badges;
    private readonly PreviewService _previews;

    public EnhancersController(IUserManager users, BadgeService badges, PreviewService previews)
        : base(users)
    {
        _badges = badges;
        _previews = previews;
    }

    /// <summary>Badges for many items. <paramref name="ids"/> is comma-separated.</summary>
    [HttpGet("Badges")]
    public IActionResult Badges([FromQuery] string ids)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        var parsed = (ids ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(s => Guid.TryParse(s, out var g) ? g : Guid.Empty)
            .Where(g => g != Guid.Empty);

        Response.Headers.CacheControl = "private, max-age=300";
        return JsonOk(_badges.For(parsed, user));
    }

    [HttpGet("Preview/{id}")]
    public IActionResult Preview([FromRoute] Guid id)
    {
        var user = CurrentUser();
        if (user is null)
        {
            return Unauthorized();
        }

        var preview = _previews.For(id, user);
        if (preview is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "private, max-age=300";
        return JsonOk(preview);
    }
}
