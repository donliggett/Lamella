# Changelog

Each release has a section headed `## <version>`. The release workflow copies that section into the GitHub release notes and the plugin repository manifest, so write it for people updating from the Jellyfin dashboard.

## 0.1.0

First release.

- Home and library pages open Lamella layouts built from sections (hero, spotlight, row, grid, spec shelf, genre wall, continue watching, collections). "Classic view" opens the native page.
- Dashboard layout editor: per-scope layouts (Home, library type, single library), drag to reorder, settings forms generated from component manifests, draft preview.
- Arrange: users hide and reorder sections for themselves; changes follow admin edits.
- Badges, hover previews and a pause screen on native and Lamella pages.
- Mono reference theme with halftone image treatment.
- Custom components from a server folder.
