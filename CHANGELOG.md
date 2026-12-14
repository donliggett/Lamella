# Changelog

Each release has a section headed `## <version>`. The release workflow copies that section into the GitHub release notes and the plugin repository manifest, so write it for people updating from the Jellyfin dashboard.

## 0.2.0

First release.

- Home, library and details pages open Lamella layouts built from sections. "Classic view" opens the native page; Settings › Layouts chooses what Lamella takes over. Music libraries stay native by default.
- Library sections: hero, spotlight, row, grid, spec shelf, genre wall, continue watching, collections, Browse (whole library with sort, genre/decade filters, unwatched/favorites, A–Z and endless scrolling), Ranked (top ten), Studios, Decades, Next up, Mosaic and Heading. Genre, studio and decade sections filter Browse.
- Details pages for films, series, seasons, episodes and collections: details hero (play/resume, from start, trailer, favorite, watched), details sheet (credits, release, video/audio/subtitles, file, IMDb/TMDB links), cast, episodes with season tabs, and more like this. One layout per kind.
- Dashboard layout editor: layouts per scope (Home, library type, single library, details kind), drag to reorder, settings forms generated from component manifests, draft preview.
- Arrange: users hide and reorder sections for themselves; their changes follow later admin edits.
- Badges, hover previews and a pause screen on native and Lamella pages.
- Music player: a themed mini bar and full-screen now playing in place of Jellyfin's bar during music — queue (view and jump), synced lyrics, instant mix from a track, album, artist or genre, play next / add to queue, favorite, sleep timer, shuffle, repeat, volume and stop. Music cards get a menu (play, shuffle, play next, add to queue, play mix) and music genres a mix button. Jellyfin's own player plays the audio. Settings › Music player turns it off.
- Themes: Mono, Editorial and Cinematic, with their fonts bundled. Custom themes from a server folder appear in the theme picker.
- Custom components from a server folder.
- Layouts, users' arrangements, custom components and custom themes live in `plugins/configurations/Lamella`, next to the plugin's settings, so they survive upgrades and go with configuration backups.
- Requires Jellyfin 12.4 or later.
