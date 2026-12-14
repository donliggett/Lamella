using Lamella.Components;
using Lamella.Models;
using Lamella.Services;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Lamella.Api;

/// <summary>Admin: layouts per scope, and the component and theme registries (feed the dashboard editor).</summary>
[Authorize(Policy = AdminPolicy)]
public sealed class LayoutsController : LamellaControllerBase
{
    private readonly LayoutService _layouts;
    private readonly OverrideService _overrides;
    private readonly ComponentRegistry _registry;
    private readonly ThemeRegistry _themes;

    public LayoutsController(IUserManager users, LayoutService layouts, OverrideService overrides, ComponentRegistry registry, ThemeRegistry themes)
        : base(users)
    {
        _layouts = layouts;
        _overrides = overrides;
        _registry = registry;
        _themes = themes;
    }

    /// <summary>
    /// The layout an admin edits for a scope: the stored one if any, else what the scope currently
    /// falls back to (returned as a starting point, not yet stored).
    /// </summary>
    [HttpGet("Layouts")]
    public IActionResult Get([FromQuery] string scope, [FromQuery] string? collectionType = null)
    {
        if (!LayoutService.IsValidScope(scope))
        {
            return BadRequest();
        }

        var stored = _layouts.GetStored(scope);
        Layout effective;
        string from;
        if (stored is not null)
        {
            (effective, from) = (stored, scope);
        }
        else if (scope.StartsWith("type:", StringComparison.Ordinal))
        {
            (effective, from) = (LayoutService.Default(scope[5..]), "default:" + scope[5..]);
        }
        else
        {
            (effective, from) = _layouts.Resolve(scope, collectionType, draft: false);
        }

        return JsonOk(new
        {
            scope,
            stored = stored is not null,
            inheritsFrom = stored is null ? from : null,
            usersWithChanges = _overrides.CountFor(scope),
            layout = new Layout { Scope = scope, Sections = effective.Sections, UpdatedUtc = effective.UpdatedUtc }
        });
    }

    /// <summary>Scopes that currently have their own stored layout.</summary>
    [HttpGet("Layouts/Stored")]
    public IActionResult Stored() => JsonOk(_layouts.StoredScopes());

    [HttpPut("Layouts")]
    public async Task<IActionResult> Put([FromQuery] string scope, [FromQuery] bool draft = false)
    {
        var layout = await ReadBody<Layout>().ConfigureAwait(false);
        if (layout is null)
        {
            return BadRequest();
        }

        if (!LayoutService.IsValidScope(scope))
        {
            return BadRequest();
        }

        layout.Scope = scope;
        var unknown = layout.Sections.Select(s => s.Component).Where(c => _registry.Find(c) is null).Distinct().ToList();
        if (unknown.Count > 0)
        {
            return BadRequest(new { error = "Unknown components", unknown });
        }

        _layouts.Save(layout, draft);
        return NoContent();
    }

    /// <summary>Removes the scope's stored layout so it inherits again.</summary>
    [HttpDelete("Layouts")]
    public IActionResult Reset([FromQuery] string scope)
    {
        if (!LayoutService.IsValidScope(scope))
        {
            return BadRequest();
        }

        _layouts.Reset(scope);
        return NoContent();
    }

    /// <summary>Every component, including invalid ones with their errors.</summary>
    [HttpGet("Components")]
    public IActionResult Components() => JsonOk(new
    {
        customRoot = ComponentRegistry.CustomRoot,
        components = _registry.All().Select(c => new
        {
            manifest = c.Manifest,
            origin = c.Origin,
            valid = c.Valid,
            errors = c.Errors
        })
    });

    /// <summary>Every theme, including invalid ones with their errors.</summary>
    [HttpGet("Themes")]
    public IActionResult Themes() => JsonOk(new
    {
        customRoot = ThemeRegistry.CustomRoot,
        themes = _themes.All().Select(t => new
        {
            id = t.Id,
            name = t.Name,
            description = t.Description,
            origin = t.Origin,
            valid = t.Valid,
            errors = t.Errors
        })
    });
}
