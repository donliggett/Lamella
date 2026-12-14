# CLAUDE.md — Lamella

Jellyfin 12.x server plugin + vanilla-JS client that renders library pages as layouts of sections and adds badges, hover previews, a pause screen and a music player. Read `docs/ARCHITECTURE.md` first; `docs/COMPONENTS.md` for the component contract; `docs/BUILD.md` for building and testing.

## Ground rules

- **Take over without patching.** Lamella owns Home and library pages by default, but never patches jellyfin-web's files or router; "Classic view" (`classic=1`) always reaches the native page. Filtered native lists must never be redirected. Every jellyfin-web hook (DOM, routes, events, globals) lives in `client/core/jf.js`, and only `client/core/api.js` calls `ApiClient`'s methods. Nothing else reaches into jellyfin-web; if it changes, fix it in `jf.js`. Music libraries stay native by default (`ClassicTypes`) until there are music sections.
- **Describe first.** A page renders from one `Lamella/Page` request. Sections fetch on their own only to page through results or respond to the user.
- **No client build step.** The client is plain ES modules embedded into the DLL. Don't add bundlers, frameworks or npm dependencies.
- **Text as text.** Build DOM with `h()` from `client/core/dom.js`; never put item data into `innerHTML`.
- **Themes never change structure.** A theme is tokens, a few overrides and treatments. Structure — including built-in section styles — lives in `client/core/base.css`, written in tokens; layouts decide what appears.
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
  Components/                           ComponentRegistry, ThemeRegistry: built-in + custom discovery and validation
  Services/                             JsonStore, LayoutService (+defaults), OverrideService, SourceResolver,
                                        ItemMapper, PageService, BadgeService, PreviewService
  Api/                                  ClientController, PageController, LayoutsController, EnhancersController
client/
  loader.js                             injected entry
  core/                                 jf (every jellyfin-web hook), host (boot, take-over, mounting), api (only ApiClient caller), dom,
                                        images (treatments), registry, page, arrange, player (music player API)
  molecules/card.js                     cards, spec list, meta line, actions, section header
  molecules/menu.js                     card menu (play, shuffle, play next, add to queue, mix)
  sections/<id>/                        contained components (component.json + index.js)
  enhancers/<id>/                       universal components (badges, hover, pause, entry, player)
  themes/<id>/                          built-in themes (theme.css + theme.json): mono (reference), editorial, cinematic
assets/brand/                           marks (SVG) + catalog PNG; active mark = mark-waves (also inlined as `mark` in client/core/dom.js)
manifest.json, scripts/release.py       plugin repository manifest + release helper
.github/workflows/release.yml           tag v*.*.* → build, GitHub release, manifest update (docs/RELEASING.md)
```

## Common tasks

- **New section:** add `client/sections/<id>/component.json` + `index.js` (copy `grid`), style it in `core/base.css` with tokens, rebuild. It appears in the editor automatically.
- **New data source:** extend `SourceResolver.Resolve`, add the name to `ComponentRegistry.Sources`, document it in `docs/COMPONENTS.md`.
- **New theme:** copy `client/themes/mono/` to a new folder, change id, tokens and treatments, rebuild. The server discovers it; it appears in the theme picker. (Custom themes use the same format in `configurations/Lamella/themes/`, no rebuild — `docs/COMPONENTS.md`.)
- **Change built-in default layouts:** `LayoutService.Default`.

## Releasing

Add a `## x.y.z` section to `CHANGELOG.md` and set `<Version>` in `server/Lamella.csproj` to `x.y.z.0`, then tag `vx.y.z` on `main`. Never edit release entries in `manifest.json` by hand.

## Verify before handing back

1. `dotnet build -c Release` in `server/` succeeds with no warnings.
2. Every `.js` passes `node --check` as an ES module (see `docs/BUILD.md`).
3. Against a real 12.x server: the checklist in `docs/BUILD.md` › Testing against a real server.
