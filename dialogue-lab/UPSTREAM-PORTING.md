# Maintaining Frame Player: DE

The separate [Jellyfin DE development](../jellyfin-de/README.md) records its own
Server/Web baselines, integration seams and validation. It is not installed in
the desktop app or the production Jellyfin service. Keep its owned modules and
future upstream patches separate from the stable desktop porting seams below.

Base: upstream stable `v1.52.0`. Keep the original application's identity, running process and data untouched. DE is a separately built application with bundle ID `local.frameplayer.dialoguedemo`.

## Complete DE change export

Run `python3 dialogue-lab/export-porting-kit.py` to export all tracked and new DE source changes against the pinned upstream tag into `dist/Frame-Player-DE-porting.patch`. The script verifies that the patch applies to a clean checkout of the recorded base. It includes the full DE feature set, build scripts and documentation; ignored toolchains, caches, user keys, generated media and build outputs are excluded. Export again before beginning an upgrade. For a newer upstream tag, review conflicts and behavior against the checklist below rather than assuming patch compatibility. The packaged app also contains its complete corresponding source.

## Upgrade procedure

1. Fetch upstream tags into this source repository; choose a stable release explicitly. Do not run upstream's updater against DE: it would replace DE with the official app.
2. Create a separate worktree for the new stable tag. Port DE modules and review the small integration seams below against the new upstream behavior. Never update by replacing the entire old source tree over a newer version.
3. Reconcile upstream improvements first, then apply the DE integrations. Keep the upstream subtitle search/download commands and ordinary UI functionality; automatic subtitles call those commands rather than maintaining another API implementation.
4. Run the frontend checks/tests and the native audio/upload checks in VERIFICATION.md. Run the automatic subtitle headless checks against the *new release's bundled libmpv*. Its loading-hook behavior is an integration contract, not an assumed stable implementation detail.
5. Build and package in this worktree. Inspect the complete UI in a separate test profile after playback is idle. Check local playback, torrent playback, playlist advance, manual subtitles, DLNA subtitles and audio settings. Never restart the user's active player for an upgrade test.
6. Update the recorded upstream version, DE build number and verification report. Package the matching source and these instructions alongside the app. Replace the installed DE bundle only when it is not playing. Keep the prior bundle for rollback.

## DE modules and integration seams

| Feature | Owned modules | Upstream seams to review |
| --- | --- | --- |
| Cleanup, retained mixes, storage | `src/lib/de/cleanup*`, `storage.svelte.ts`, `quit-interceptor.ts`, `DEStorage.svelte`, `de_lifecycle.rs`, `de_storage.rs`, `cast/de_cache.rs` | Boot initialization; chrome close hook; macOS custom Quit and documented applicationShouldTerminate delegate callback (Cmd+Q, window close and Dock Quit must all negotiate); native WindowEvent/ExitRequested; vendored libmpv host-controlled close option; exact torrent file deletion; cast eviction/forget retain guards; General settings and page meter. Test Cancel/Retain without stopping the player; validate Delete only in disposable QA data. |
| Automatic subtitles | `src/lib/de/auto-subtitles.svelte.ts`, `subtitle-match.ts`, `src-tauri/lua/de_autosubs.lua` | `boot.ts`: initialize before media dispatch; `player/session.ts`: mark a subtitle supplied with a video; `settings/SubsTab.svelte`: feature switch. Uses existing `subs_search`, `subs_download`, `torrent_local_path`, `paths_exist`, history privacy and language preferences. |
| Center dialogue mix | `dialogue_core.rs`, `cast/dialogue.rs`, frontend `dialogue*`, `cast/dialogue.ts`, `DialogueMenu/Control.svelte` | Player track refresh/reset, OSC/menu placement, cast session/tracks, native command registration. Preserve upstream Night mode processing. |
| Download-only torrents | Vendor `librqbit` guards plus `torrent/session.rs` and tests | Review every upstream upload path after any librqbit change: policy alone is insufficient; incoming requests, outgoing pieces and metadata-data responses must remain denied. |
| Independent packaging | `dialogue-lab/package-demo.py`, build environment/docs, app config and plist | Bundle ID, names, media types, relative libraries, removed official updater, macOS menus. Never embed user credentials, media, caches or toolchains. |
| Own OpenSubtitles key | `opensubtitles.rs`: data-directory key lookup | Keep per-install key loading on each request; never copy the official developer key or bundle the user's private key into transferable source or binaries. |

## Automatic subtitle contract

Only local video files and the app's own torrent URLs qualify. Any subtitle track (embedded or autoloaded), or a subtitle explicitly supplied with the video, suppresses lookup. Private paths are excluded. Completed torrents may use their local file hash; incomplete torrents use filename/release metadata without forcing tail-piece downloads. Exact hash matches rank first; title fallback requires the same movie title/year or series/season/episode, preferred language and no known frame-rate mismatch. No automatic retiming. Uncertain matches are skipped.

The Lua `on_preloaded` hook holds playback while the existing API commands search/download. A 40-second safety deadline releases playback even if the frontend fails. Per-load tokens prevent late responses attaching to a different file. Successful downloads are reused across launches (including changing torrent server ports) and counted against the normal OpenSubtitles allowance. The UI switch applies to subsequent loads; the original manual subtitle workflow remains available.

Keep new DE behavior in owned modules. Add a seam here whenever upstream files need a new integration. Review module tests alongside seam checks when porting; a clean patch application alone does not prove compatibility.

## Build 6 safety seams

Preserve `src/lib/de/media-guard.ts` leases around all playback entry points and manual destructive commands. A GUI timeout must wrap the guarded native promise, not release its lease. Keep cleanup generations and post-await checks, strict disconnect handling, native confirmed torrent-session release, managed-root checks, macOS no-follow relative operations, marker safety, single-flight preparation and active-server eviction protection. Source-prefixed track keys are a cache ownership contract. Subtitle source fingerprints, multipart rejection and provider deadlines must survive a port. Run the full gates and native tests, then separate QA; never use an active viewing session as the test fixture. See [build 6](../docs/BUILD-6-FIXES.md).
