# Building Lamella

The server plugin is a .NET 10 class library. The browser client is plain ES modules with no build step; it is embedded into the plugin DLL at build time.

## Requirements

- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)
- Network access to nuget.org (for `Jellyfin.Controller` / `Jellyfin.Model` 12.x)

## Build

### Windows (PowerShell)

```powershell
cd server
dotnet build -c Release
```

### Linux / macOS (bash)

```bash
cd server
dotnet build -c Release
```

Output: `server/bin/Release/net10.0/Jellyfin.Plugin.Lamella.dll`. That single DLL is the whole plugin — the client, theme and built-in components are embedded resources.

## Install a local build

Copy the DLL into `<jellyfin plugins folder>/Lamella/` and restart Jellyfin. Plugin folder locations are listed in the [README](../README.md#install).

### Windows (PowerShell)

```powershell
$plugins = "$env:ProgramData\Jellyfin\Server\plugins\Lamella"
New-Item -ItemType Directory -Force $plugins | Out-Null
Copy-Item server\bin\Release\net10.0\Jellyfin.Plugin.Lamella.dll $plugins
Restart-Service JellyfinServer
```

### Linux (bash)

```bash
sudo install -d -o jellyfin -g jellyfin /var/lib/jellyfin/plugins/Lamella
sudo install -o jellyfin -g jellyfin server/bin/Release/net10.0/Jellyfin.Plugin.Lamella.dll /var/lib/jellyfin/plugins/Lamella/
sudo systemctl restart jellyfin
```

## Live-editing the client

Rebuilding and restarting for every CSS or JS change is slow. Instead:

1. In **Dashboard › Plugins › Lamella › Settings › Development**, set **Client override folder** to the absolute path of this repo's `client` folder (on the machine running Jellyfin).
2. Save. Lamella now serves the client from that folder, uncached, under the version `dev`.
3. Edit files and reload Jellyfin Web.

Clear the field to return to the embedded client. The override is meant for development only.

## Checks

JavaScript is checked for syntax with Node (any recent version). Each file is checked as an ES module:

### Windows (PowerShell)

```powershell
Get-ChildItem client, server\Configuration -Recurse -Filter *.js | ForEach-Object {
  Copy-Item $_.FullName "$env:TEMP\chk.mjs" -Force
  node --check "$env:TEMP\chk.mjs"
  if ($LASTEXITCODE) { Write-Host "FAIL $($_.FullName)" }
}
```

### Linux / macOS (bash)

```bash
for f in $(find client server/Configuration -name '*.js'); do
  cp "$f" /tmp/chk.mjs && node --check /tmp/chk.mjs || echo "FAIL $f"
done
```

## Testing against a real server

The plugin was verified against the official Jellyfin 12.4 Linux build with a small generated library. To reproduce:

1. Download the server for your platform from `https://repo.jellyfin.org/files/server/` (12.x).
2. Start it with throwaway folders, e.g. `jellyfin --datadir ./jf/data --cachedir ./jf/cache --webdir <server>/jellyfin-web`.
3. Copy the DLL to `./jf/data/plugins/Lamella/`, restart, complete the setup wizard, add a library.
4. Check:
   - `GET /web/` contains `data-lamella` (loader injected).
   - `GET /Lamella/Manifest` and `GET /Lamella/Page?scope=home` return JSON when authenticated.
   - `GET /Lamella/Components` lists every built-in component as valid.
   - In the browser: `#/lamella/home`, a library's Lamella view, badges on native cards, the hover preview, Arrange, and the pause screen during playback.

## Release packaging

`build.yaml` describes the plugin for the Jellyfin Plugin Repository Manager (`jprm`). Set `version` and `changelog`, then build a release zip with `jprm` or zip the DLL manually. Publishing a plugin repository manifest is not set up yet.
