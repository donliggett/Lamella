<p align="center">
  <img src="assets/brand/mark-layers.svg" width="72" alt="Lamella">
</p>

<h1 align="center">Lamella</h1>

<p align="center">Modular, themeable layouts for Jellyfin Web.</p>

---

Lamella is a Jellyfin server plugin that turns library pages into **layouts of sections** — spotlight, spec shelf, genre wall, continue watching, collections and more — and adds **badges**, **hover previews** and a **pause screen** across Jellyfin Web.

It sits beside the native interface rather than replacing it: Lamella pages live at their own routes, native pages keep working, and a "Classic view" link is always one click away.

## Features

- **Library pages built from sections.** Each library (or library type, or the home page) has a layout: an ordered list of sections with settings and a data source.
- **Dashboard layout editor.** Drag sections into order, switch them off, edit their settings (forms are generated from each component's manifest), and preview a draft before saving.
- **Personal arrangement.** Every user can hide and reorder sections on any page. Their changes are stored as differences from the admin layout, so later admin edits still reach them.
- **Universal components** that work on native and Lamella pages alike:
  - **Badges** — resolution, HDR / Dolby Vision, audio format and rating on every card, loaded in one batched request per screenful.
  - **Hover preview** — trailer (local, or YouTube if allowed), spec sheet, overview and actions.
  - **Pause screen** — position, time left, end time and what's playing.
  - **Entry points** — a header button, "Lamella view" on native library pages, and optional opening of Lamella pages from library links.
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

Lamella is not yet published in a plugin repository. Install it manually:

1. Build it (see [docs/BUILD.md](docs/BUILD.md)) or take `Jellyfin.Plugin.Lamella.dll` from a release.
2. Create a folder named `Lamella` inside the server's `plugins` folder and copy the DLL into it.
3. Restart Jellyfin.
4. Open **Dashboard › Plugins › Lamella** to edit layouts and settings.

Default `plugins` folder locations:

| Platform | Path |
|---|---|
| Windows (installer) | `%ProgramData%\Jellyfin\Server\plugins` |
| Linux (package) | `/var/lib/jellyfin/plugins` |
| Docker | `/config/plugins` (inside the container) |
| macOS | `~/.local/share/jellyfin/plugins` |

To uninstall, remove the plugin from **Dashboard › Plugins**, restart Jellyfin, and reload Jellyfin Web.

## Using it

- **Open a Lamella page:** the Lamella mark in the header opens Lamella home; native library pages show a **Lamella view** button. Routes are `#/lamella/home` and `#/lamella/library?id=<libraryId>`.
- **Arrange:** on any Lamella page, **Arrange** hides or reorders sections for you only. **Reset to default** returns to the admin layout.
- **Edit layouts (admins):** **Dashboard › Plugins › Lamella › Layouts.** Pick a scope — Home, a library type, or one library. A library uses its own layout if it has one, otherwise its type's, otherwise the built-in default.
- **Open Lamella pages from library links:** **Settings › Library links**, per library type. Off by default.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — layers, components, layouts, data flow, themes and decisions.
- [Components](docs/COMPONENTS.md) — the manifest format and how to write a custom component.
- [Build](docs/BUILD.md) — building, testing and live-editing the client.

## Repository layout

```
server/     Jellyfin plugin (C#): hosting, layouts, data sources, API, dashboard editor
client/     Browser client (ES modules, no build step): core, molecules, sections, enhancers, themes
assets/     Brand marks (SVG)
docs/       Architecture, components, build
```
