using System.Text.Json;
using Jellyfin.Database.Implementations.Entities;
using Lamella.Components;
using Lamella.Models;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using Microsoft.Extensions.Caching.Memory;

namespace Lamella.Services;

/// <summary>Builds a whole page — resolved layout plus every section's data — in one pass.</summary>
public sealed class PageService
{
    private readonly ILibraryManager _library;
    private readonly LayoutService _layouts;
    private readonly OverrideService _overrides;
    private readonly ComponentRegistry _registry;
    private readonly SourceResolver _sources;
    private readonly DetailService _details;
    private readonly IMemoryCache _cache;

    public PageService(
        ILibraryManager library,
        LayoutService layouts,
        OverrideService overrides,
        ComponentRegistry registry,
        SourceResolver sources,
        DetailService details,
        IMemoryCache cache)
    {
        _library = library;
        _layouts = layouts;
        _overrides = overrides;
        _registry = registry;
        _sources = sources;
        _details = details;
        _cache = cache;
    }

    /// <summary>Describes the library behind a page scope, or null if the user cannot see it.</summary>
    public (string Title, Guid? LibraryId, string? CollectionType)? Describe(string scope, User user)
    {
        if (scope == "home")
        {
            return ("Home", null, null);
        }

        if (!scope.StartsWith("lib:", StringComparison.Ordinal) || !Guid.TryParse(scope[4..], out var id))
        {
            return null;
        }

        var item = _library.GetItemById(id);
        if (item is not Folder folder || !folder.IsVisible(user))
        {
            return null;
        }

        var ct = (folder as CollectionFolder)?.CollectionType ?? _library.GetContentType(folder);
        return (folder.Name, id, ct?.ToString());
    }

    /// <summary>Resolves an item scope (item:&lt;id&gt;). Null when missing, hidden, or without a details page.</summary>
    public (BaseItem Item, string Kind)? DescribeItem(string scope, User user)
    {
        if (!scope.StartsWith("item:", StringComparison.Ordinal) || !Guid.TryParse(scope[5..], out var id))
        {
            return null;
        }

        var item = _library.GetItemById(id);
        if (item is null || !item.IsVisible(user) || DetailService.KindOf(item) is not { } kind)
        {
            return null;
        }

        return (item, kind);
    }

    /// <summary>A details page: no caching, since favorite/played state changes on the page itself.</summary>
    private PageResponse? BuildItem(User user, string scope, bool draft)
    {
        if (DescribeItem(scope, user) is not var (item, kind))
        {
            return null;
        }

        var layoutScope = "details:" + kind;
        var (layout, from) = _layouts.Resolve(layoutScope, null, draft);
        var diff = _overrides.Get(user.Id, layoutScope);
        var ordered = LayoutService.ApplyDiff(layout.Sections, diff, out var hidden);
        var sections = Sections(ordered, hidden, user, null, null, item);

        return new PageResponse
        {
            Scope = scope,
            LayoutScope = from,
            OverrideScope = layoutScope,
            Title = item.Name,
            Item = _details.Build(item, user, kind),
            Sections = sections
        };
    }

    public PageResponse? Build(User user, string scope, bool draft)
    {
        if (scope.StartsWith("item:", StringComparison.Ordinal))
        {
            return BuildItem(user, scope, draft);
        }

        var page = Describe(scope, user);
        if (page is null)
        {
            return null;
        }

        var (title, libraryId, collectionType) = page.Value;
        var (layout, from) = _layouts.Resolve(scope, collectionType, draft);
        var diff = _overrides.Get(user.Id, scope);

        var cacheKey = $"lamella:page:{user.Id:N}:{scope}:{from}:{layout.UpdatedUtc.Ticks}:{Stamp(diff)}:{draft}";
        var seconds = Plugin.Instance?.Configuration.PageCacheSeconds ?? 60;
        if (!draft && seconds > 0 && _cache.TryGetValue(cacheKey, out PageResponse? cached) && cached is not null)
        {
            return cached;
        }

        var ordered = LayoutService.ApplyDiff(layout.Sections, diff, out var hidden);
        var sections = Sections(ordered, hidden, user, libraryId, collectionType, null);

        var response = new PageResponse
        {
            Scope = scope,
            LayoutScope = from,
            Title = title,
            LibraryId = libraryId?.ToString("N"),
            CollectionType = collectionType,
            Sections = sections
        };

        if (!draft && seconds > 0)
        {
            _cache.Set(cacheKey, response, TimeSpan.FromSeconds(seconds));
        }

        return response;
    }

    private List<PageSection> Sections(List<SectionInstance> ordered, HashSet<string> hidden, User user, Guid? libraryId, string? collectionType, BaseItem? item)
    {
        var sections = new List<PageSection>();
        foreach (var instance in ordered.Where(s => s.Enabled))
        {
            var component = _registry.Find(instance.Component);
            if (component is null || component.Manifest.Kind != "contained")
            {
                continue; // missing/broken components drop out quietly
            }

            var isHidden = hidden.Contains(instance.Id);
            var spec = (component.Manifest.Data?.Default ?? new DataSpec()).Merge(instance.Data);
            var items = isHidden ? [] : _sources.Resolve(spec, user, libraryId, collectionType, item);

            sections.Add(new PageSection
            {
                Id = instance.Id,
                Component = instance.Component,
                Variant = instance.Variant ?? component.Manifest.Variants.FirstOrDefault(),
                Props = MergeProps(component.Manifest, instance.Props),
                Items = items,
                Hidden = isHidden
            });
        }

        return sections;
    }

    private static Dictionary<string, JsonElement> MergeProps(ComponentManifest manifest, Dictionary<string, JsonElement> set)
    {
        var props = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var (key, spec) in manifest.Props)
        {
            if (spec.Default is JsonElement d)
            {
                props[key] = d;
            }
        }

        foreach (var (key, value) in set)
        {
            props[key] = value;
        }

        return props;
    }

    private static string Stamp(UserDiff? diff)
        => diff is null ? "-" : string.Join(',', diff.Order) + "|" + string.Join(',', diff.Hidden);
}
