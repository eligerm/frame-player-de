# Building and running the isolated Jellyfin DE pair

Development source only. Do not install over a production Jellyfin instance.
No enhanced media release is provided by these instructions.

## Reproduce the source integration

Start with separate, clean upstream checkouts at the commits in README.md.
The patch scripts require the exact commit and an empty working tree. They
check all replacement anchors before writing any upstream files, and refuse
to apply twice. This is intentional: do not edit an unreviewed newer release
until its integration seams have been checked.

From the DE repository root:

```sh
python3 jellyfin-de/scripts/patch-server.py /path/to/clean-jellyfin-server
python3 jellyfin-de/scripts/patch-web.py /path/to/clean-jellyfin-web
bun test jellyfin-de/test
bun jellyfin-de/scripts/native-vectors.mjs > /private/path/de-vectors.json
dotnet run --project jellyfin-de/test/native/DeAudioContractTests.csproj -- /private/path/de-vectors.json
```

The server script adds the owned profile implementation and encoding tests,
plus narrow seams in `BaseEncodingJobOptions`, `EncodingHelper`, and
`StreamingHelpers`. The web script adds the owned menu/session modules and
seams in the playback manager and video OSD controller/template. The current
modern video route also uses this legacy OSD controller. The owned `.mjs`
modules become `.js` in the upstream tree to use Jellyfin's normal Babel
transpilation path for older browser engines.

## Windows build

Use a private lab root at `%USERPROFILE%\DE-Jellyfin-Lab`, with directories
`server-source`, `web-source`, `tools`, `server-build`, `data`, `cache`, `logs`.
Install a private .NET 10 SDK into `tools\dotnet` and official Node.js 24 LTS
into `tools`; neither needs to change the system installation or PATH. Check
download hashes against the vendor release manifests. The development host
used .NET SDK 10.0.404 and Node.js 24.23.0.

Commands below assume these private tools are on the current shell's PATH.
From the patched server checkout:

```powershell
dotnet publish Jellyfin.Server\Jellyfin.Server.csproj -c Release -r win-x64 --self-contained true -o ..\server-build -m:1 /p:UseSharedCompilation=false
dotnet test tests\Jellyfin.Controller.Tests\Jellyfin.Controller.Tests.csproj -c Release -m:1 /p:UseSharedCompilation=false --filter 'FullyQualifiedName~EncodingHelper'
```

From the patched web checkout:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run build:development
```

PowerShell 5 can promote native stderr warnings to terminating errors when
`$ErrorActionPreference='Stop'`. Run npm with normal native stderr handling and
explicitly check `$LASTEXITCODE`; do not mistake a warning for a package-install
failure. Development builds are for local QA, not release distribution. A
production build and browser syntax checks must pass before any release.

## Start safely

Place copies of the installed Jellyfin FFmpeg and ffprobe executables in
`tools\ffmpeg`, preserving their vendor provenance/notices. Keep production
program files unchanged. Put the patched web output in `web-source\dist`.

`scripts/start-lab.ps1` starts the private `server-build\jellyfin.exe` with
explicit data/config/cache/log/web/FFmpeg directories. It requires the dedicated
lab root and refuses to start if development port 8097 is occupied. It does not
stop another process, install a service, open a firewall port, or change the
production service on 8096. Configuration starts with discovery and UPnP off
and HTTP bound to `127.0.0.1:8097`. Inspect the actual listener after startup.

When launching through Windows OpenSSH, pass `-Foreground` and keep that
development SSH session alive. Windows OpenSSH can terminate detached child
processes when their session closes. `-ApiOnly -Foreground` allows a backend
startup check with `--nowebclient` before the web build is ready. This is a
development process, not a boot-time service or persistent deployment.

Use an SSH tunnel from the Mac:

```sh
ssh -N -L 18097:127.0.0.1:8097 WINDOWS_USER@WINDOWS_HOST
```

Open `http://127.0.0.1:18097`. Use a separate development account and database;
do not copy production passwords, tokens or the production database. The
current lab has its own randomly generated QA login stored in ignored private
tooling, and content deletion is disabled for that account. Do not expose the
unfinished setup wizard on the LAN. No libraries should be added or scanned
until the read-only media test phase is explicitly ready.

## Playback contract

- The OSD adds a `DE` button next to the audio/subtitle controls. The dialog uses
  Jellyfin's own modal/history/focus system. Native clients and remote cast
  players do not automatically gain these controls.
- Apply is explicit; moving the slider alone never restarts playback. The
  current item, selected audio/subtitles and position are used for a new
  playback-info request. An item change during the request rejects the change.
- Enabled profiles disable Direct Play and audio copy. Video copy remains
  subject to ordinary Jellyfin codec/container/subtitle negotiation. Do not
  claim unconditional video copy or HDR preservation.
- The client sends only `de-dialogue`, `de-gain`, `de-night`. The server accepts
  strict booleans and a finite decimal 0–12 dB gain, rejects unknown DE keys,
  and requires a signed-in viewer with library access and audio transcoding
  permission. No paths, raw filter expressions or arbitrary URLs are accepted
  by the DE profile module.
- The selected server-owned audio metadata must name a supported center-bearing
  surround layout. Channel count alone is insufficient. Stereo and unknown
  layouts are rejected for both Dialogue and Night in this prototype.
- Enabled DE replaces Jellyfin's default downmix/volume boost, then leaves
  timestamp synchronization filters in place. It forces stereo AAC at 320 kb/s.
- Profile and selected stream index are added to the existing transcode-file
  identity. Disabled requests retain upstream identity. This is temporary HLS
  isolation, **not** retained full-movie mix caching or cleanup functionality.

Release gates remain real-media output verification, seek/resume, subtitle
timing, failed-load recovery, multiple viewers, HDR/container behavior, latency,
retained caches, cleanup safety and an actual LG remote/audio test. Until then,
leave the normal server and app available and unchanged.
