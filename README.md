# Frame Player: DE

English · [Русский](README.ru.md) · [简体中文](README.zh-CN.md)

An independent, community fork of [Frame Player](https://github.com/risenxxx/frame-player), based on stable **v1.52.0**. DE adds dialogue control, Night mode, automatic subtitles and media cleanup while retaining the upstream player interface and local/torrent/TV playback features. This fork is not an official upstream release.

**[Download the macOS Apple Silicon build](https://github.com/eligerm/frame-player-de/releases)** · [Build from source](dialogue-lab/BUILDING.md) · [Subtitle API setup](docs/SUBTITLES.md) · [Upstream upgrade guide](dialogue-lab/UPSTREAM-PORTING.md)

Requires an Apple Silicon Mac with macOS 15 or later. The community build is ad-hoc signed and is not Apple-notarized. Gatekeeper may ask you to approve it in System Settings → Privacy & Security. No paid subscription is required for local playback. Subtitle providers set their own access requirements and quotas.

## Features

- **Dialogue enhancement:** the Audio enhancement menu beside Subtitles feathers the discrete center channel from 0–12 dB while preserving the side-channel mix. Requires a supported surround stream; this is center gain, not AI voice separation.
- **Night mode:** reduces large volume differences using the existing audio processing path.
- **TV mixes:** the first DLNA play with enhancement prepares a complete cached movie copy with processed audio. Replaying the same file/settings reuses it. A changed source path, modification time, selected track or mix settings can require a new copy. Changing the mix during a cast prepares a replacement while the previous mix keeps playing.
- **Automatic missing subtitles:** enabled by default. Before playback, local files and torrent streams without existing subtitle tracks search for a confident match. Exact file hashes rank first; title/year or episode/release/FPS checks provide a conservative fallback. Uncertain matches and service failures continue without subtitles. An OpenSubtitles key is not included; see [setup](docs/SUBTITLES.md). Manual local subtitle files work without an API key.
- **Cleanup prompt:** enabled by default in Settings → General. Asks once per movie/session when paused at or past 90%, including the end, and asks before quitting. With no movie open, it offers to retain or clear the explicitly listed managed download folders and TV mixes; Desktop originals and credentials are kept. Retain is the default. Retain protects the movie and available full-movie TV mixes for reuse; Delete explicitly removes the listed copies. A downloaded movie is deleted from its managed torrent folder; an ordinary local original is moved to the system Trash. Other unwatched episodes are retained. Cancel quit leaves the app open. Force Quit/process termination cannot show a prompt.
- **Storage readout:** an always-visible GB meter opens a breakdown of app files, downloaded movies, TV mixes, other app data and external movies opened during this session. It updates every 15 seconds. Values are estimated file sizes; APFS clones/shared blocks can use less physical space.
- **Download-only torrents:** torrent payload and metadata uploads are disabled in the vendored library. Local TV serving remains available.

## Storage and installation

Unzip the release and copy **Frame Player DE.app** to Applications. Do not replace a running app: finish watching and quit it before installing an update. DE has an independent identity (`local.frameplayer.dialoguedemo`), settings and key storage. The upstream auto-updater is disabled so it cannot overwrite DE.

App-managed movies, full TV mixes, subtitle cache and other caches live together under:

```text
~/Library/Caches/local.frameplayer.dialoguedemo/
  torrents/   downloaded movies
  cast/       prepared full-movie TV mixes and retain markers
  subtitles/  automatic subtitle downloads and fallback manual downloads
  …           thumbnails, posters, logs and shader caches
```

The meter's **Open DE storage folder** button opens this location. If you explicitly choose a different torrent download folder, that managed media is also counted. Imported Desktop originals stay on the Desktop; the player does not silently move your personal files. Your application bundle remains in Applications, and durable settings/credentials remain under the normal macOS Library locations. The meter accounts for those separately. Copying the app to a friend does not copy your media, preferences or API key.

## Subtitle API key

See the step-by-step [OpenSubtitles setup guide](docs/SUBTITLES.md). For personal/developer builds, an authorized consumer key can be installed locally with:

```sh
python3 scripts/configure-subtitles.py
```

The key is hidden while typing and saved with owner-only permissions. It is never bundled or committed. API consumer keys identify applications; public deployment must follow the provider's current consumer terms. User account sign-in and an application key are different things.

## Source, licenses and redistribution

The application is **GPL-3.0-or-later**; see [LICENSE](LICENSE). Upstream copyrights and authorship are preserved in the repository history and [upstream README](docs/UPSTREAM-README.md). New DE work is provided under the same application license. Components retain their own licenses, including the modified MPL-2.0 libmpv Tauri plugin. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), [dependency inventory](licenses/manifest.json), [vendor notes](src-tauri/vendor/README.md) and [redistribution notes](docs/REDISTRIBUTION.md).

Each downloadable DE build includes its matching application source under `Contents/Resources/Dialogue Demo/`, with the build scripts and upgrade guide. Release assets also provide source and native-library provenance. No movies, subtitle content, private credentials or user profiles are distributed. This repository supplies a player, not media rights or a release indexer configuration.

## Development and future updates

```sh
bun install --frozen-lockfile
bun run check
bun run test
```

Native build setup, media-library source pins and packaging are in [BUILDING.md](dialogue-lab/BUILDING.md). Validate native lifecycle/cache behavior before shipping a changed build. The current local installation is not automatically replaced when source is rebuilt.

Future DE additions are maintained in this repository alongside local work: source and documentation are pushed together, and tested builds receive matching release assets. See [AGENTS.md](AGENTS.md) and the [porting checklist](dialogue-lab/UPSTREAM-PORTING.md). Report DE issues here rather than to upstream unless reproduced in the official player.
