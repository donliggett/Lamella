# Lamella — Architecture

Status: v0.2 implemented. Target: Jellyfin server 12.x, jellyfin-web 12.x.

Lamella is a Jellyfin server plugin that adds a modular, themeable UI layer to Jellyfin Web. It is built on one idea: **every browsing surface is a layout of sections**, and sections are self-describing components that the server feeds in one batched request.

---

## 1. Principles

- **Take over, without patching.** While enabled, Lamella owns Home, library and details pages with its own layouts — but it never modifies jellyfin-web files or its router, and the native page is always one click away ("Classic view").
- **Describe first.** Components declare what data they need, and the server resolves a whole page in one request. A section fetches on its own only to page through results or to respond to the user (Browse, Episodes, the music player).
- **Structure and look are separate.** Layouts decide *what* appears; themes decide *how it looks*. Changing one never requires touching the other.
- **Load only what a page uses.** A tiny loader decides per route which modules to import.
- **Fail quietly.** A missing or broken component removes its own section; the page still renders.

---

## 2. Layers

Atomic design, applied literally. Each layer may only use the layers below it.

```
Tokens      colour · type · spacing · radius · motion · treatments     ← themes
Atoms       poster · backdrop · logo · badge · rating · button · progress · glyph
Molecules   card · meta line · chip group · spec list · section header
Organisms   SECTIONS — hero · row · grid · spotlight · genre wall · shelf · track list …
Templates   LAYOUTS — ordered sections + props, per scope (see §5)
Pages       Jellyfin surfaces — Home · library (Movies, TV, Music …) · collection
```

---

## 3. Placement in Jellyfin Web

| Surface | How Lamella attaches |
|---|---|
| **Lamella pages** (`#/lamella/home`, `#/lamella/library?id=…`, `#/lamella/details?id=…`) | jellyfin-web routes unknown paths to its fallback page (`#fallbackPage`). Lamella detects `/lamella/` in the route on `viewshow`, hides the fallback content and mounts its own view in the same page — header, back button and navigation stay native. |
| **Take-over** | On by default for Home and library landing pages (`#/home`; `#/movies`, `#/tv`, `#/music`, `#/homevideos` with `topParentId`; `#/list?parentId=…` with no other filters). The host redirects these to the Lamella route on boot, on `hashchange` and on `viewshow`. Admins can switch Home or libraries off, or keep chosen library types native; music libraries are kept native by default until Lamella has music library sections (§11). Native details pages (`#/details?id=…`) are redirected once jellyfin-web has shown them (a URL replaced mid-route is undone by its router), hidden by the gate meanwhile; Lamella's own links go straight to its details route. Filtered native lists (genre, studio …) are never redirected. A `classic=1` parameter opts a single visit out; "Classic view" links carry it. |
| **No-flash gate** | When Home is taken over, the loader hides `#indexPage` from first paint (flag remembered from the last manifest) until the redirect happens, with a 4-second safety release. The same gate hides `#itemDetailPage` during a details redirect. |
| **Entry points** | A header button to Lamella home; "Lamella view" on native library and details pages (kept-native types, or reached through "Classic view"). |
| **Native pages** | Universal components (badges, hover preview, pause screen, music player) enhance native markup or overlay the app's chrome. |
| **Fallback plan** | If a future jellyfin-web changes fallback behaviour, the same view mounts in a full-screen host layer above the app. Only the mount point changes. |

Hooks relied on (verified against jellyfin-web 12.4): bubbling `viewshow` events from each page; native route shapes for Home and libraries (§3 take-over); the native home and details page ids `#indexPage`, `#itemDetailPage`; `window.ApiClient`; the fallback page `#fallbackPage`; cards rendered as `.card[data-id][data-type]`; video element `video.htmlvideoplayer`; the audio element `audio.mediaPlayerAudio` and the now-playing bar `.nowPlayingBar`; the toolbar search link (`a[href^="#/search"]`) as the header anchor; `window.LibraryMenu.setTitle`. Every one of these lives in `client/core/jf.js`, and only `client/core/api.js` calls `ApiClient`'s methods, so a jellyfin-web change is a one-file fix.

Playback: jellyfin-web exposes no playback API, so **Play** asks the server to send a `PlayNow` command to the browser's own session (the remote-control path). If that fails, it opens the item's details page.

Music: `core/player.js` is Lamella's player API over Jellyfin's player. Commands go through the server to this browser's session; what's playing and the modes come from that session's state; position and paused come from jellyfin-web's `audio.mediaPlayerAudio` element. Jellyfin reports its queue only when a track starts, so Lamella expands albums, mixes and the like into track lists itself and keeps the queue it started plus play-next/add-to-queue changes until the server's next report. While music plays, Lamella's mini bar replaces `.nowPlayingBar`; video keeps Jellyfin's own controls.

Dashboard page: jellyfin-web 12 only runs inline scripts in plugin pages when jQuery is present, so the editor ships as a separate module referenced by `data-controller="__plugin/LamellaEditorJs"`.

---

## 4. Components

### 4.1 Two kinds

| | **Universal** (ambient) | **Contained** (placed) |
|---|---|---|
| Placed in a layout | No | Yes — one slot in a layout |
| Attaches to | Matching elements on any page (native or Lamella), or the app's chrome as an overlay | Its section slot |
| Examples | Badges, hover preview, pause screen, music player | Hero, row, grid, spotlight, genre wall, spec shelf |
| Configured in | Admin settings (on/off + options) | The layout editor (position + props), user may hide/reorder |

**Shared contract:** every card Lamella renders carries the same `data-id` / `data-type` attributes as native cards. Universal components therefore work on both without special cases.

### 4.2 Manifest

Every component — built-in or custom — ships a `component.json`: its id, kind, the scopes it fits, the data sources an admin may pick, typed props, variants and its ES module. The layout editor, the props form and the server's data resolution are all driven from it; nothing is hand-wired. [COMPONENTS.md](COMPONENTS.md) is the full contract: the manifest fields, data requests, the module's `mount`/`init` and the context it receives.

### 4.3 Custom components

- Installed by the server admin by placing a folder in `<plugins folder>/configurations/Lamella/components/<id>/` (manifest + module + optional CSS). Details: [COMPONENTS.md](COMPONENTS.md).
- Never uploaded through the web UI; never per-user. Custom components run as code in every user's browser, so they carry the same trust as the plugin itself.
- Validated on load: invalid manifests are skipped and flagged in admin.

### 4.4 Built-in set

| Status | Components |
|---|---|
| Built (contained) | Hero, Spotlight, Row, Grid, Spec shelf, Genre wall, Continue watching, Collections, Browse, Ranked, Studios, Decades, Next up, Mosaic, Heading |
| Built (details) | Details hero, Details sheet (`details-info`), Cast, Episodes (plus Row, Grid and Heading) |
| Built (universal) | Badges, Hover preview, Pause screen, Entry points, Music player |
| Planned | Album grid, Artist row, Track list, Recently played (music) |
| Planned slots | Profile chooser, Requests (Seerr/Arr), Parental PIN |

---

## 5. Layouts

### 5.1 Scopes and resolution

A layout is an ordered list of section instances: `{ id, component, variant, enabled, props, data }`. Layouts are stored as JSON under `<plugins folder>/configurations/Lamella/layouts/` (drafts in `layouts/drafts/`), next to the plugin's settings file, so they survive upgrades and go with configuration backups; built-in defaults live in `LayoutService.Default`.

Resolution order for a page (first match wins, then user overrides apply on top):

1. Admin layout for **this specific library** (optional)
2. Admin layout for **this library type** (`movies`, `music`, …)
3. Built-in default for the library type

**Details pages** (`#/lamella/details?id=<itemId>`) use one layout per item kind: `details:movie`, `details:series`, `details:season`, `details:episode`, `details:boxset`, `details:video` — admin layout first, then the built-in default. The page payload carries the item itself (`page.item`: credits, media, links, favorite/played state, and what Play starts — the next episode for series and seasons), and sections take their data relative to it (`similar`, `children`, `seasons`, `people`). User overrides on details pages are stored per kind, so hiding Cast on one film hides it on all films. Items of other kinds (people, albums, …) open natively.

Sections on one page can talk through a small bus (`ctx.bus`): genre, studio and decade sections filter the Browse section when it is on the page, and otherwise open the library with that filter.

### 5.2 User overrides are diffs

Users can **hide** and **reorder** sections. Their changes are stored per page scope, as operations against the admin layout rather than a copy of it (one file per user under `users/`):

```json
{ "hidden": ["spotlight"], "order": ["all", "genres", "spotlight", "continue", "top"] }
```

- When the admin changes the default, users receive the change and keep their tweaks.
- Instances the user never saw (newly added by admin) appear in their admin position.
- Instances the admin removed are dropped from the user's diff silently.
- "Reset to default" clears the diff.

### 5.3 Admin layout editor

Lives in the **Jellyfin dashboard** as the plugin's configuration page (Dashboard › Plugins › Lamella), so it sits with the rest of server administration and needs no separate admin route.

A deliberately simple card list:

- One card per section instance (component icon, name, variant, key props summary).
- Drag to reorder; toggle to disable; open card to edit props (form generated from the manifest).
- "Add section" palette filtered by the scope's library type (`fits`).
- Scope switcher: Home · each library type · each specific library · each details kind (previewed on a random item of that kind).
- "Preview" saves the layout as a draft and opens the Lamella page in a new tab with `?draft=1`; only admins can load drafts.

---

## 6. Data

- The client requests a page once: `GET /Lamella/Page?scope=…` → resolved layout (after user diff) **plus** the data for every section, in one response.
- Sources resolve server-side through `ILibraryManager` with the requesting user, so permissions and parental controls are respected.
- Responses carry compact item shapes (id, type, name, year, ratings, runtime, image tags, overview excerpt) — not full `BaseItemDto`s.
- Per-user short-lived cache (configurable seconds). The cache key includes the layout's save time and the user's diff, so layout and arrangement changes show immediately; new library items appear when the cache expires.
- Universal enhancers use their own batched endpoints (e.g. badges for all visible cards in one call, driven by an `IntersectionObserver`).

---

## 7. Themes

A theme is a folder: `theme.css` (font faces, tokens as CSS custom properties, then a few overrides) and `theme.json` (id, name, description and treatments). Structure — including the styles of built-in sections and their variants — lives once in `client/core/base.css`, which loads first and is written entirely in tokens, so a theme is mostly a token block. **A theme never changes structure** — which sections appear, their order and their data belong to layouts (§5). Anything that would change structure is a component or a variant, not a theme.

The server discovers themes; nothing lists them by hand:

- **Built-in** themes are embedded from `client/themes/<id>/`.
- **Custom** themes are folders the server admin places in `<plugins folder>/configurations/Lamella/themes/<id>/`, in the same format, served from `/Lamella/t/<id>/`. A custom theme bundles any fonts it uses in its own folder. Like custom components, they are never uploaded through the web UI.
- The folder name is the theme's id; an `id` in `theme.json` must match it, and a custom theme can't reuse a built-in id. Invalid themes are listed with their errors in the dashboard and are not offered.
- If the chosen theme is missing or invalid, Mono is used.

| Part | Contains |
|---|---|
| Tokens | CSS custom properties: colours (ground, ink, muted, line, accent), type families, case, weight and scale, spacing, radius (cards, buttons), rules, section numbering, motion durations/easing |
| Atom variants | Overrides for specific atoms (e.g. square vs pill buttons, outlined vs filled badges) |
| Treatments | How images are rendered inside image atoms (poster, backdrop, still, portrait, logo) |

The admin chooses the theme from the list the server builds, and it applies to every user. Per-user theme choice is out of scope for now; the manifest response already carries the theme id, so it can be added later without changing the architecture.

Built-in themes (fonts are bundled under `client/assets/fonts`, SIL Open Font License):

| Theme | Look |
|---|---|
| **Mono** (reference) | Near-black ground, lime accent, IBM Plex Mono UI with light Plex Sans titles, hairline rules, numbered sections, square geometry, halftone imagery |
| **Editorial** | Warm black, Instrument Serif display with Inter Tight UI, italic serif section titles, vermilion accent, full-colour imagery |
| **Cinematic** | Blue-black, Bebas Neue display with Manrope UI, rounded cards with depth, pill buttons, amber accent, full-colour imagery |

### 7.1 Treatments

A treatment is a theme-owned rule for drawing an image atom. It changes pixels only — never the atom's size, position or the layout around it — so it is always a theme concern.

```json
"treatments": {
  "poster":   { "type": "halftone", "cell": 5 },
  "backdrop": { "type": "halftone", "cell": 7, "fade": 0.55 },
  "logo":     { "type": "none" }
}
```

| Type | Effect |
|---|---|
| `none` | The image as served |
| `halftone` | Dot screen in the theme's ink on its ground (`cell`: dot spacing in px) |
| `mono` | Greyscale |
| `duotone` | Two-colour map from theme tokens |
| `grain` | Film grain overlay |

Any treatment may set `fade` (0–1) to fade the image into the ground.

**Rendering modes.** The same treatment definition can render in two places; the theme does not change, only where the pixels are made:

1. **Client (now):** CSS filters plus a mask, applied to the normal Jellyfin image. No server work; a halftone has uniform dot size.
2. **Server (later):** the plugin renders the treated image once and caches it per image tag, giving true variable-size dots. The client asks for it with the same treatment definition and falls back to client mode if the server cannot render it.

Lamella ships client mode. Server mode is a later performance and fidelity upgrade with no theme or layout changes.

The Lamella mark is the only fixed identity element; its colours come from tokens.

---

## 8. Server ⇄ client

### 8.1 Delivery

- The plugin injects one `<script type="module">` into `index.html` **in memory** (no file writes); cached until `index.html` or the client version changes.
- Client assets are embedded in the plugin assembly and served from `/Lamella/c/{version}/…` with immutable caching. `version` is a content hash.
- Development: an admin-set override folder serves the client from disk, uncached.

### 8.2 API surface

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/Lamella/c/{version}/{path}` | anonymous | Built-in client files (immutable when `version` is current) |
| GET | `/Lamella/x/{id}/{path}` | anonymous | Files of a custom component |
| GET | `/Lamella/t/{id}/{path}` | anonymous | Files of a custom theme |
| GET | `/Lamella/Manifest` | user | Version, theme, settings, libraries and component registry for this user |
| GET | `/Lamella/Page?scope=home\|lib:<id>\|item:<id>[&draft=true]` | user | Resolved layout + section data (drafts admin-only); item pages include the item |
| GET | `/Lamella/Items?parentId=&sort=&order=&skip=&limit=&genre=&studio=&decade=&startsWith=&unplayed=&favorites=` | user | Paged items for Browse and Episodes |
| GET / PUT / DELETE | `/Lamella/Me/Overrides?scope=` | user | The user's diff for a page |
| GET | `/Lamella/Badges?ids=a,b,…` | user | Compact badge data for up to 120 items |
| GET | `/Lamella/Preview/{id}` | user | Hover preview / pause screen payload |
| GET / PUT / DELETE | `/Lamella/Layouts?scope=[&draft=true]` | admin | Layout for a scope (GET returns the inherited layout when none is stored) |
| GET | `/Lamella/Layouts/Stored` | admin | Scopes with an own layout |
| GET | `/Lamella/Components` | admin | All components with validation errors, plus the custom folder path |
| GET | `/Lamella/Themes` | admin | All themes with validation errors, plus the custom folder path |

All Lamella payloads are camelCase JSON.

### 8.3 Client structure

```
client/
  loader.js            injected entry; adds jf.js's rules for jellyfin-web's elements, imports core/host.js
  core/jf.js           every jellyfin-web hook: ApiClient, page events, fallback page, header, cards, media elements, native routes, chrome CSS
  core/host.js         boot, take-over, page mounting, enhancer and theme loading
  core/page.js         Lamella page view: one Page request, mounts each section's component
  core/arrange.js      user hide/reorder dialog
  core/registry.js     loads component modules + CSS once
  core/player.js       player API over Jellyfin's player (ctx.player, window.Lamella.player)
  core/api.js          API wrapper; the only module that calls ApiClient's methods
  core/dom.js · images.js   DOM helpers/icons, image atoms + treatments
  molecules/card.js    cards, spec list, meta line, actions, section header
  molecules/menu.js    card menu (play, shuffle, play next, add to queue, mix)
  sections/<id>/       contained components (component.json + index.js)
  enhancers/<id>/      universal components (component.json + index.js)
  themes/<id>/         built-in themes: theme.css + theme.json
```

### 8.4 Server structure

```
server/
  Plugin.cs · ServiceRegistrator.cs
  Configuration/       admin config + dashboard page (configPage.html + configPage.js controller)
  Hosting/             index injection, asset serving
  Api/                 controllers (one per resource)
  Services/            layout store, override store, source resolvers, badge/preview services
  Components/          component and theme registries: built-in and custom discovery, validation
  Models/              layout, diff, manifest and page payload types
```

---

## 9. Compatibility

- Plugin targets Jellyfin 12.x (`net10.0`, Jellyfin.Controller 12.x); `targetAbi` 12.4.0.0 (the version the plugin is built and tested against).
- Works in clients that load the server's Jellyfin Web (browsers, Jellyfin for Android/iOS). Native TV clients are unaffected.
- All jellyfin-web hooks are listed in §3 and isolated in `client/core/jf.js`, so a jellyfin-web change is a one-file fix.

---

## 10. Decisions

| Topic | Decision |
|---|---|
| Placement | Never patch jellyfin-web's files or router; Lamella pages live at their own routes (§3) |
| Take-over | On by default for Home, libraries and details pages while the plugin is enabled, except music libraries until music sections exist; per-surface and per-type opt-out; "Classic view" always available (§3) |
| Layout editor | Jellyfin dashboard plugin page, with draft preview (§5.3) |
| User control | Hide and reorder sections, stored as diffs (§5.2) |
| Themes | Built-in and custom, discovered by the server; chosen by the admin for every user (§7) |
| Treatments | Theme concern; client rendering now, server rendering later (§7.1) |
| License | GPL-2.0, matching Jellyfin |
| Distribution | Plugin repository: `manifest.json` in this repo, served from GitHub; releases built by GitHub Actions on version tags ([RELEASING.md](RELEASING.md)) |
| Mark | Waves (`assets/brand/mark-waves.svg`): stacked layers, the accent wave running full width |

## 11. Open questions

- Music: library sections are not designed yet.
