# Components

Everything on a Lamella page is a component. Built-in components live in `client/sections/` (contained) and `client/enhancers/` (universal). Custom components use exactly the same format.

## Kinds

| Kind | Owns layout space | Receives | Example |
|---|---|---|---|
| `contained` | Yes — one section in a layout | Its section's items and settings | Hero, Row, Genre wall |
| `universal` | No — attaches to existing elements, or overlays the app's chrome | Settings and page events | Badges, Hover preview, Music player |

## `component.json`

```json
{
  "id": "festival-laurels",
  "name": "Festival laurels",
  "description": "Award-winning films as a laurel strip.",
  "kind": "contained",
  "icon": "laurels",
  "fits": ["home", "movies"],
  "data": {
    "sources": ["query", "latest"],
    "default": { "source": "query", "sort": "CommunityRating", "order": "desc", "limit": 10 }
  },
  "props": {
    "title":   { "type": "text", "label": "Title", "default": "Festival favourites" },
    "columns": { "type": "int",  "label": "Columns", "default": 5, "min": 2, "max": 8 }
  },
  "variants": ["strip", "grid"],
  "entry": "index.js",
  "css": "style.css"
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Lowercase letters, digits and dashes. For custom components it must match the folder name. |
| `name` | yes | Shown in the dashboard editor. |
| `description` | no | Shown as a tooltip in the palette. |
| `kind` | yes | `contained` or `universal`. |
| `fits` | contained only | Scopes it can be placed in: `home`, `movies`, `tvshows`, `music`, `musicvideos`, `books`, `homevideos`, `boxsets`, `playlists`, `mixed`, and `details` (item pages). |
| `data.sources` | no | Sources the admin may choose: `latest`, `query`, `resume`, `nextup`, `genres`, `studios`, `decades`, `collections`, `none`; on details pages also `similar`, `children`, `seasons`, `people`. |
| `data.default` | no | Default data request (see below). |
| `props` | no | Settings; each generates a field in the editor. Types: `text`, `enum` (with `options`), `bool`, `int`, `range` (with `min`/`max`), `color`. |
| `variants` | no | Presentation options; the first is the default. |
| `entry` | yes | ES module, relative to the component folder. |
| `css` | no | Stylesheet, relative to the component folder; loaded once with the module. |

### Data request

| Field | Meaning |
|---|---|
| `source` | `latest` (newest added), `query` (sort/filter below), `resume` (in progress), `nextup` (next episodes), `genres`, `studios`, `decades` (with counts), `collections` (box sets); details pages: `similar` (shared genres), `children` (a collection's items), `seasons`, `people` (cast) |
| `sort` | `SortName`, `DateCreated`, `CommunityRating`, `Random`, `PremiereDate`, `ProductionYear`, `Runtime`, `PlayCount`, `DatePlayed`, `Index` (season/episode order) |
| `order` | `asc` or `desc` |
| `limit` | 1–100 |
| `itemTypes` | e.g. `["Movie"]`; defaults from the page's library type |
| `genre`, `studio` | Name filters |
| `decade` | First year of a decade, e.g. `1990` |
| `unplayed`, `favorites` | `true` to filter |

The server resolves every section of a page in one request, with the viewing user's permissions and parental controls applied.

## The module

### Contained

```js
export default {
  mount(el, ctx) {
    const { h, items, props, variant, sectionHeader, posterCard } = ctx;
    if (!items.length) { el.remove(); return; }   // empty sections remove themselves

    el.append(
      sectionHeader({ title: props.title }),
      h('div.lm-grid', null, items.map((item) => posterCard(item))));

    return () => { /* optional cleanup when the page unmounts */ };
  }
};
```

`el` is the section's frame. `ctx` provides:

| Name | What it is |
|---|---|
| `items` | Compact items: `id`, `type`, `name`, `year`, `rating`, `officialRating`, `runtimeMinutes`, `overview`, `genres`, `seriesName`, `subtitle`, `imageTags`, `progress`, `played`, `count` |
| `props` | Settings, with manifest defaults applied |
| `variant` | Chosen variant |
| `section`, `page` | The raw section and page payloads |
| `item` | On details pages: the item (`page.item`), otherwise `null` |
| `bus` | `emit(name, detail)`, `on(name, fn)`, `has(componentId)` — talk to other sections on the page (e.g. `bus.emit('filter', { genre })`) |
| `route`, `refresh()` | The parsed route; re-render the page |
| `routes` | Links: `lamellaHome()`, `lamellaLibrary(id)`, `lamellaDetails(id)`, and native pages that are never taken over: `nativeHome()`, `nativeLibrary(id, collectionType)`, `nativeDetails(id)`, `nativeGenre(genreId, libraryId)` |
| `h(tag, attrs, ...children)` | Element helper; text is always inserted as text |
| `icon(name)` | Built-in icons: `play`, `pause`, `info`, `mute`, `sound`, `drag`, `eye`, `eyeOff`, `mark` |
| `imageAtom(item, { kind, type, maxWidth })` | Image with the theme's treatment for `kind` (`poster`, `backdrop`, `still`, `portrait`, `logo`) |
| `imageUrl(item, type, maxWidth)` | Raw image URL |
| `posterCard`, `landscapeCard`, `specList`, `metaLine`, `actions`, `sectionHeader` | Shared molecules |
| `detailsHref(id, type)`, `nativeDetailsHref(id)`, `openDetails(id, type)`, `routes` | Navigation (Lamella details when it takes over details pages) |
| `play(id, { resume })`, `setFavorite(id, on)`, `setPlayed(id, on)` | Playback and user data |
| `getOnce(path, params)` | De-duplicated GET for data several sections share |
| `api` | `get/put/post/del(path, params, body)` against the server, authenticated |
| `player` | The music player API (see [Player API](#player-api)) |
| `whenVisible(el, fn)` | Runs `fn` once `el` scrolls into view |

Cards you build should carry `data-id` and `data-type` (the molecules do) so universal components such as badges and hover previews attach to them.

### Universal

```js
export default {
  init(ctx) {
    // ctx.settings — this component's settings from the manifest response
    // ctx.onView(fn) — called with the page element on every page change
    // ctx.api, ctx.player, ctx.manifest, ctx.isLamellaRoute(), ctx.headerSlot()
  }
};
```

Custom universal components are always loaded; built-in ones follow the admin settings.

## Installing a custom component

1. Find the folder in **Dashboard › Plugins › Lamella › Components** (it is `<plugins folder>/configurations/Lamella/components`).
2. Create `components/<id>/` containing `component.json`, the entry module and optional CSS.
3. Reload the dashboard page. Valid components appear in the **Add section** palette for the scopes they fit; invalid ones are listed with their errors and never load.

Custom components run as code in every user's browser, with the same trust as the plugin itself. Only server admins can install them, and only through the server's file system.

## Player API

Sections receive `ctx.player`, universal components `ctx.player`, and any other script `window.Lamella.player`. Jellyfin's own player plays the audio; the API drives it through the server.

| Member | Does |
|---|---|
| `play(ids, { startIndex, shuffle })` | Play tracks, albums, artists, playlists or genres (expanded to tracks) |
| `playNext(ids)`, `addToQueue(ids)` | Insert after the current track, or append |
| `mix(id)` | Instant mix from a track, album, artist, playlist or genre |
| `toggle()`, `pause()`, `resume()`, `next()`, `previous()`, `stop()`, `seek(ms)`, `jump(index)` | Transport |
| `setVolume(0–100)`, `toggleMute()`, `setRepeat('RepeatNone' \| 'RepeatAll' \| 'RepeatOne')`, `setShuffle(bool)` | Modes |
| `setFavorite(bool)`, `sleep(minutes \| 'track' \| null)`, `lyrics(id?)` | Favorite, sleep timer, lyrics (`{ synced, lines: [{ ms, text }] }`) |
| `state`, `on(fn)`, `track(id)` | Current state (`active`, `item`, `queue`, `index`, `positionMs`, `durationMs`, `paused`, `volume`, `repeat`, `shuffle`, `favorite`, `sleep`), change events, queue track info |

## Styling

Built-in components are styled in `client/core/base.css`; a custom component ships its own stylesheet (`css` in the manifest). Either way, use the theme's tokens (`var(--lm-ink)`, `var(--lm-accent)`, `var(--lm-line)`, `var(--lm-font-ui)` …) so the component follows whichever theme is active — themes hold tokens, not component styles. Prefix your classes to avoid collisions (for example `.fl-` for `festival-laurels`).

## Custom themes

A theme is a folder with `theme.css` (font faces, tokens, a few overrides) and `theme.json` (`id`, `name`, `description`, `treatments`) — the format is described in [ARCHITECTURE.md §7](ARCHITECTURE.md#7-themes). Copy a built-in theme from `client/themes/` as a starting point.

1. Find the folder in **Dashboard › Plugins › Lamella › Components** (it is `<plugins folder>/configurations/Lamella/themes`).
2. Create `themes/<id>/` containing `theme.json` and `theme.css`, plus any fonts the theme uses (`.woff2`, referenced relative to `theme.css`).
3. Reload the dashboard page. A valid theme appears in **Settings › General › Theme**; an invalid one is listed with its errors.
