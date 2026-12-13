# CLAUDE.md — Lamella

Jellyfin 12.x server plugin + vanilla-JS client that renders library pages as layouts of sections and adds badges, hover previews and a pause screen. Read `docs/ARCHITECTURE.md` first; `docs/COMPONENTS.md` for the component contract; `docs/BUILD.md` for building and testing.

## Ground rules

- **Sit beside jellyfin-web.** Never patch its files or router. Every jellyfin-web dependency lives in `client/core/host.js` (plus the documented selectors in enhancers). If jellyfin-web changes, fix it there.
- **No client build step.** The client is plain ES modules embedded into the DLL. Don't add bundlers, frameworks or npm dependencies.
- **Text as text.** Build DOM with `h()` from `client/core/dom.js`; never put item data into `innerHTML`.
- **Themes never change structure.** Look lives in `client/themes/<id>/` (tokens, variants, treatments). Structure lives in layouts and components.
- **Fail quietly.** A broken section removes itself; a failing data source returns an empty list and logs a warning.
- **camelCase JSON.** Controllers return `JsonOk(...)` and read `ReadBody<T>()` (Lamella's serializer). Jellyfin's MVC defaults to PascalCase.
- **Admin-only writes.** Layout endpoints use the `RequiresElevation` policy; drafts are honoured only for admins.
- **No license file** until the owner chooses one.

## Map

```
server/
  Plugin.cs, ServiceRegistrator.cs      entry + DI
  Configuration/                        PluginConfiguration (XML), dashboard page (html + js controller)
  Hosting/                              ClientAssets (embedded/override, content hash), index.html injection
  Components/ComponentRegistry.cs       built-in + custom component discovery and validation
  Services/                             JsonStore, LayoutService (+defaults), OverrideService, SourceResolver,
                                        ItemMapper, PageService, BadgeService, PreviewService
  Api/                                  ClientController, PageController, LayoutsController, EnhancersController
client/
  loader.js                             injected entry
  core/                                 host (jellyfin-web hooks), api, dom, images (treatments), registry, page, arrange
  molecules/card.js                     cards, spec list, meta line, actions, section header
  sections/<id>/                        contained components (component.json + index.js)
  enhancers/<id>/                       universal components
  themes/mono/                          reference theme (theme.css, theme.json)
assets/brand/                           marks (SVG); client/assets/mark.svg is the active one
```

## Common tasks

- **New section:** add `client/sections/<id>/component.json` + `index.js` (copy `grid`), style it in the theme, rebuild. It appears in the editor automatically.
- **New data source:** extend `SourceResolver.Resolve`, add the name to `ComponentRegistry.Sources`, document it in `docs/COMPONENTS.md`.
- **New theme:** copy `client/themes/mono/`, change tokens/treatments, add an `<option>` in `configPage.html`.
- **Change built-in default layouts:** `LayoutService.Default`.

## Verify before handing back

1. `dotnet build -c Release` in `server/` succeeds with no warnings.
2. Every `.js` passes `node --check` as an ES module (see `docs/BUILD.md`).
3. Against a real 12.x server: loader injected, `/Lamella/Components` all valid, Lamella home + library pages render, badges on native cards, hover preview, Arrange, pause screen, dashboard editor saves and previews.
