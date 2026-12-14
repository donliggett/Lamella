# Releasing Lamella

Lamella is distributed through a **Jellyfin plugin repository**: `manifest.json` at the root of this repo lists every released version with its download URL and checksum. Jellyfin servers that add the repository URL see new versions as updates in the dashboard.

Repository URL (what users add in Jellyfin):

```
https://raw.githubusercontent.com/donliggett/Lamella/main/manifest.json
```

## How a release works

Pushing a tag like `v0.2.0` runs `.github/workflows/release.yml`, which:

1. Reads the `## 0.2.0` section of `CHANGELOG.md` (the run fails if it is missing).
2. Builds the plugin with version `0.2.0.0`.
3. Zips `Jellyfin.Plugin.Lamella.dll` and `LICENSE` as `lamella_0.2.0.0.zip`.
4. Publishes a GitHub release with that zip and the changelog section as notes.
5. Adds the version to `manifest.json` on `main` (checksum, timestamp, changelog, `targetAbi`) and pushes that commit.

Versions: tags and the changelog use three parts (`0.2.0`); Jellyfin uses four (`0.2.0.0`). The workflow converts.

## Cutting a release

1. Add a `## 0.2.0` section at the top of `CHANGELOG.md`, set `<Version>` in `server/Lamella.csproj` to `0.2.0.0` (local builds use it; the workflow sets the version from the tag), and commit both to `main`.
2. Tag that commit and push the tag.

### Windows (PowerShell)

```powershell
git checkout main
git pull
git tag v0.2.0
git push origin v0.2.0
```

### Linux / macOS (bash)

```bash
git checkout main
git pull
git tag v0.2.0
git push origin v0.2.0
```

3. Watch the **Actions** tab. When it finishes, the release appears under **Releases** and `manifest.json` on `main` has the new entry. Jellyfin servers pick it up on their next catalog refresh (Dashboard › Plugins › Catalog, or the scheduled "Update Plugins" task).

## Requirements

- The repository's default branch is `main`.
- Actions may write to the repository: **Settings › Actions › General › Workflow permissions › Read and write permissions**. If `main` is protected, allow `github-actions[bot]` to push, or change the last workflow step to open a pull request instead.

## Running the steps by hand

`scripts/release.py` does the manifest work and needs only Python 3:

```
python3 scripts/release.py notes    --version 0.2.0
python3 scripts/release.py manifest --version 0.2.0 --zip dist/lamella_0.2.0.0.zip \
  --url https://github.com/donliggett/Lamella/releases/download/v0.2.0/lamella_0.2.0.0.zip
```

## Compatibility and `targetAbi`

Each manifest entry carries `targetAbi` (currently `12.4.0.0`, the minimum Jellyfin version — the one the plugin is built against). Jellyfin hides versions whose `targetAbi` is newer than the server. When a release starts depending on a newer Jellyfin, change `TARGET_ABI` in `scripts/release.py` and the `Jellyfin.Controller` / `Jellyfin.Model` package versions in `server/Lamella.csproj` together.

## Moving the repository URL

The repository URL is only where `manifest.json` is served from. To move it (for example to a custom domain):

1. Serve the same file at the new URL — e.g. enable GitHub Pages for this repo with a custom domain, so the workflow keeps updating it unchanged.
2. Update `imageUrl` in `manifest.json` and the URL in the README and this document.
3. Keep the old URL working for a while, and tell users to replace the repository in **Dashboard › Plugins › Repositories**. Existing installs are not affected; only where updates are checked changes.
