<p align="center">
  <img src="assets/brand/mark-waves.svg" width="72" alt="Lamella">
</p>

<h1 align="center">Lamella</h1>

<p align="center">Modular, themeable layouts for Jellyfin Web.</p>

---

Lamella is a Jellyfin server plugin that turns library pages into **layouts of sections** — spotlight, spec shelf, genre wall, continue watching, collections and more — and adds **badges**, **hover previews** and a **pause screen** across Jellyfin Web.

While it's enabled, Lamella takes over Home and library pages with its own layouts. It never modifies Jellyfin Web's files: Lamella pages live at their own routes, and each one has a "Classic view" link back to the native page.

## Features

- **Library pages built from sections.** Each library (or library type, or the home page) has a layout: an ordered list of sections with settings and a data source.
- **Dashboard layout editor.** Drag sections into order, switch them off, edit their settings (forms are generated from each component's manifest), and preview a draft before saving.
- **Personal arrangement.** Every user can hide and reorder sections on any page. Their changes are stored as differences from the admin layout, so later admin edits still reach them.
- **Universal components** that work on native and Lamella pages alike:
  - **Badges** — resolution, HDR / Dolby Vision, audio format and rating on every card, loaded in one batched request per screenful.
  - **Hover preview** — trailer (local, or YouTube if allowed), spec sheet, overview and actions.
  - **Pause screen** — position, time left, end time and what's playing.
  - **Entry points** — a header button to Lamella home, and "Lamella view" on native library pages that aren't taken over.
- **Themes.** A theme is tokens + optional atom variants + image treatments. The reference theme, **Mono**, uses a near-black ground, one accent, monospace UI type and halftone imagery.
- **Custom components.** Drop a folder with a `component.json` into the server's component folder and it appears in the editor's palette.
- **Lean delivery.** One small module is injected into `index.html` in memory (no files are written to the web folder); everything else loads on demand from content-hashed, immutable URLs.

## Compatibility

| | |
|---|---|
| Jellyfin server | 12.x (`targetAbi` 12.0.0.0, .NET 10) |
| Clients | Anything that loads the server's Jellyfin Web: browsers, Jellyfin for Android and iOS |
| Not affected | Native TV clients that don't use Jellyfin Web |

## Install

### From the plugin repository (recommended)

1. In Jellyfin, open **Dashboard › Plugins › Repositories** (on older layouts: **Plugins › Repositories**) and add:

   ```
   https://raw.githubusercontent.com/donliggett/Lamella/main/manifest.json
   ```

2. Open the **Catalog**, find **Lamella** under *General*, and install it.
3. Restart Jellyfin, then reload Jellyfin Web.
4. Open **Dashboard › Plugins › Lamella** to edit layouts and settings.

Updates appear in the dashboard like any other plugin.

### Manually

1. Download `lamella_<version>.zip` from [Releases](https://github.com/donliggett/Lamella/releases) (or build it — see [docs/BUILD.md](docs/BUILD.md)).
2. Create a folder named `Lamella` inside the server's `plugins` folder and extract the zip into it.
3. Restart Jellyfin.

Default `plugins` folder locations:

| Platform | Path |
|---|---|
| Windows (installer) | `%ProgramData%\Jellyfin\Server\plugins` |
| Linux (package) | `/var/lib/jellyfin/plugins` |
| Docker | `/config/plugins` (inside the container) |
| macOS | `~/.local/share/jellyfin/plugins` |

To uninstall, remove the plugin from **Dashboard › Plugins**, restart Jellyfin, and reload Jellyfin Web.

## Using it

- **Default behaviour:** Home and every library open their Lamella layout. Routes are `#/lamella/home` and `#/lamella/library?id=<libraryId>`. **Classic view** on any Lamella page opens the native page.
- **Arrange:** on any Lamella page, **Arrange** hides or reorders sections for you only. **Reset to default** returns to the admin layout.
- **Edit layouts (admins):** **Dashboard › Plugins › Lamella › Layouts.** Pick a scope — Home, a library type, or one library. A library uses its own layout if it has one, otherwise its type's, otherwise the built-in default.
- **Choose what Lamella takes over:** **Settings › Layouts** — Home, library pages, and library types to keep native (e.g. books).

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — layers, components, layouts, data flow, themes and decisions.
- [Components](docs/COMPONENTS.md) — the manifest format and how to write a custom component.
- [Build](docs/BUILD.md) — building, testing and live-editing the client.
- [Releasing](docs/RELEASING.md) — cutting a release and how the plugin repository works.
- [Changelog](CHANGELOG.md)

## Repository layout

```
server/     Jellyfin plugin (C#): hosting, layouts, data sources, API, dashboard editor
client/     Browser client (ES modules, no build step): core, molecules, sections, enhancers, themes
assets/     Brand marks (SVG) and the catalog image
docs/       Architecture, components, build, releasing
scripts/    Release helper (manifest + changelog)
manifest.json   Jellyfin plugin repository manifest
```

## License

Copyright © 2026 Don Liggett.

Lamella is free software, licensed under the [GNU General Public License, version 2](LICENSE) — the same license as Jellyfin.
