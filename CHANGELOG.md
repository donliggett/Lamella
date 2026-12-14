# Changelog

Each release has a section headed `## <version>`. The release workflow copies that section into the GitHub release notes and the plugin repository manifest, so write it for people updating from the Jellyfin dashboard.

## 0.2.0

- Details pages: films, series, seasons, episodes and collections open a Lamella details page built from sections — details hero (play/resume, from start, trailer, favorite, watched), details sheet (credits, release, video/audio/subtitles, file, IMDb/TMDB links), cast, episodes with season tabs, and more like this. One layout per kind, editable in the dashboard; Settings › Layouts › Details pages turns it off.
- New library sections: Browse (whole library with sort, genre/decade filters, unwatched/favorites, A–Z and endless scrolling), Ranked (top ten), Studios, Decades, Next up, Mosaic and Heading. Genre, studio and decade sections filter Browse.
- New default layouts for films and TV use Browse, Ranked, Decades, Studios and Next up.
- Themes: Editorial and Cinematic join Mono. Structure moved into one shared stylesheet; each theme is tokens plus a few overrides, with its fonts bundled.
- Play resumes from the saved position.
- Music player: a themed mini bar and full-screen now playing replace Jellyfin's bar during music — queue (view and jump), synced lyrics, instant mix from a track, album, artist or genre, play next / add to queue, favorite, sleep timer, shuffle, repeat and volume. Music cards get a menu (play, shuffle, play next, add to queue, play mix) and music genres a mix button. Jellyfin's own player still plays the audio. Settings › Music player turns it off.
- Requires Jellyfin 12.4 or later.
- Layouts, users' arrangements and custom components now live in `plugins/configurations/Lamella`, next to the plugin's settings, so they survive upgrades and go with configuration backups. Existing data moves there on first start.

## 0.1.0

First release.

- Home and library pages open Lamella layouts built from sections (hero, spotlight, row, grid, spec shelf, genre wall, continue watching, collections). "Classic view" opens the native page.
- Dashboard layout editor: per-scope layouts (Home, library type, single library), drag to reorder, settings forms generated from component manifests, draft preview.
- Arrange: users hide and reorder sections for themselves; changes follow admin edits.
- Badges, hover previews and a pause screen on native and Lamella pages.
- Mono reference theme with halftone image treatment.
- Custom components from a server folder.
