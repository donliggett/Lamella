# CLAUDE.md — Lamella

Jellyfin 12.x server plugin + vanilla-JS client that renders library pages as layouts of sections and adds badges, hover previews and a pause screen. Read `docs/ARCHITECTURE.md` first; `docs/COMPONENTS.md` for the component contract; `docs/BUILD.md` for building and testing.

## Ground rules

- **Take over without patching.** Lamella owns Home and library pages by default, but never patches jellyfin-web's files or router; "Classic view" (`classic=1`) always reaches the native page. Filtered native lists must never be redirected. Every jellyfin-web dependency lives in `client/core/host.js` (plus the documented selectors in enhancers). If jellyfin-web changes, fix it there.
- **No client build step.** The client is plain ES modules embedded into the DLL. Don't add bundlers, frameworks or npm dependencies.
- **Text as text.** Build DOM with `h()` from `client/core/dom.js`; never put item data into `innerHTML`.
- **Themes never change structure.** Look lives in `client/themes/<id>/` (tokens, variants, treatments). Structure lives in layouts and components.
- **Fail quietly.** A broken section removes itself; a failing data source returns an empty list and logs a warning.
- **camelCase JSON.** Controllers return `JsonOk(...)` and read `ReadBody<T>()` (Lamella's serializer). Jellyfin's MVC defaults to PascalCase.
- **Admin-only writes.** Layout endpoints use the `RequiresElevation` policy; drafts are honoured only for admins.
- **License: GPL-2.0** (same as Jellyfin). Keep `LICENSE` in release zips.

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
  core/                                 host (jellyfin-web hooks), api, dom, images (treatments), registry, page, arrange, player (music player API)
  molecules/card.js                     cards, spec list, meta line, actions, section header
  molecules/menu.js                     card menu (play, shuffle, play next, add to queue, mix)
  sections/<id>/                        contained components (component.json + index.js)
  enhancers/<id>/                       universal components (badges, hover, pause, entry, player)
  themes/<id>/                          theme.css + theme.json: mono (reference), editorial, cinematic
assets/brand/                           marks (SVG) + catalog PNG; active mark = mark-waves (also inlined as `mark` in client/core/dom.js)
manifest.json, scripts/release.py       plugin repository manifest + release helper
.github/workflows/release.yml           tag v*.*.* → build, GitHub release, manifest update (docs/RELEASING.md)
```

## Common tasks

- **New section:** add `client/sections/<id>/component.json` + `index.js` (copy `grid`), style it in the theme, rebuild. It appears in the editor automatically.
- **New data source:** extend `SourceResolver.Resolve`, add the name to `ComponentRegistry.Sources`, document it in `docs/COMPONENTS.md`.
- **New theme:** copy `client/themes/mono/`, change tokens/treatments, add an `<option>` in `configPage.html`.
- **Change built-in default layouts:** `LayoutService.Default`.

## Releasing

Add a `## x.y.z` section to `CHANGELOG.md`, then tag `vx.y.z` on `main`. Never edit release entries in `manifest.json` by hand.

## Verify before handing back

1. `dotnet build -c Release` in `server/` succeeds with no warnings.
2. Every `.js` passes `node --check` as an ES module (see `docs/BUILD.md`).
3. Against a real 12.x server: loader injected, `/Lamella/Components` all valid, Lamella home + library pages render, badges on native cards, hover preview, Arrange, pause screen, dashboard editor saves and previews.
