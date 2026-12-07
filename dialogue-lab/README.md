# Frame Player: DE — build 5

Full native Frame Player UI based on the exact latest stable release `v1.52.0`.
Independent application identity: `local.frameplayer.dialoguedemo`.

## Cleanup, retained TV mixes and storage (build 5)

Settings > General > Media cleanup enables the default Retain/Delete/Cancel offer when paused at or past 90%, and on normal quit. The decision lists the current movie and its available full-movie TV mixes. Retain protects cached mixes from routine eviction and automatic session cleanup. Explicit deletion releases playback first, deletes only the chosen torrent movie (not other episodes), moves an ordinary local original to Trash, and removes the listed cached mixes. Cancel quit keeps the app open. The normal macOS Quit menu and window controls negotiate before teardown; force termination cannot ask.

A permanent GB meter appears on both the start/playback screens; click for category totals and to open the common DE cache/media folder. Imported Desktop originals remain external. Storage is an estimated logical footprint and refreshes every 15 seconds.

This build is staged and published independently; it has not replaced or restarted the user's running app.

## Automatic subtitles (build 4)

Settings > Subtitles > Automatic subtitles enables downloading missing subtitles before playback. Enabled by default. Existing embedded/autoloaded subtitles or a subtitle supplied with the video suppress the lookup. Uses preferred subtitle languages (falling back to the app language), exact file hashes first, then conservative title/year or season/episode matching and release/FPS ranking. Uncertain results are skipped rather than applied. No automatic retiming.

Local files and the app's torrent streams are supported. Incomplete torrents use release metadata; completed torrents can use the file hash. Successful downloads are cached for reuse across launches and torrent-server port changes. OpenSubtitles download allowance applies. Private paths are excluded. Network/API failure continues playback; a 40-second safety deadline also releases playback if the frontend fails. Stop and disabling the feature cancel the hold promptly.

The user's OpenSubtitles key stays in the independent app data directory (`opensubtitles.key`), outside the transferable application/source. Transfer or configure a key separately on another machine.

See [UPSTREAM-PORTING.md](UPSTREAM-PORTING.md) for DE-owned modules, the upstream integration seams, and the stable-release upgrade checklist. Build 4 is staged separately; installing or launching it has deliberately not interrupted either running player.

## Dialogue control

Open a fully downloaded local video, then click the speech-bubble Audio enhancement button beside Subtitles on the main playback bar. In a narrow window it is under the gear > Audio enhancement. The popup follows the same one-menu-at-a-time behavior as subtitles. Settings > Audio also retains the control.
Enable the switch and feather the Center blend slider in 0.1 dB steps from 0 to
12 dB. The local preview changes immediately. In the Audio enhancement popup while casting over DLNA, use
Apply mix to TV after adjusting: the TV continues its existing mix during
preparation and then resumes from its current position with the new stereo mix.
Turning enhancement off and applying restores the original file.

The control requires an embedded surround audio stream with a recognized,
explicit center-channel layout: 3.0, 3.1, 5.0, 5.0(side), 5.1, 5.1(side), 7.1.
Stereo, quad, external audio tracks and unknown layouts are disabled, never guessed.
Local preview requires decoded audio; turn off bitstream passthrough first.
Dialogue enhancement is integrated with DLNA; the control does not promise
processing through Chromecast or AirPlay. Those transports retain upstream behavior.
Incomplete torrent streaming retains upstream behavior without enhancement; open
the completed local file to enhance it.

This is center gain, not voice separation. The center may contain effects/music.
Left and right contributions remain at unity; surrounds fold into their respective
sides at 0.707; LFE is omitted. Enabled at 0 dB is a stereo downmix with the usual
0.707 center coefficient. A linked peak limiter prevents overload before encoding
and may briefly reduce both outputs. AAC can introduce small intersample overshoots.
The original file is never modified; video packets and subtitles are copied to a
separate cached MKV with stereo AAC. Original immersive/object audio is not retained
in the enhanced stereo stream. HDR/Dolby Vision and actual-TV behavior require
receiver-specific testing; no TV has been connected during development.

## Night mode — even volume

The same popup now has an independent Night mode checkbox. It uses the stable
player's existing linked-channel volume leveler (also shown as Volume leveling
in Settings > Audio) to lift quiet passages and hold loud peaks in check. It
works with stereo as well as surround sources; center boost still requires a
supported discrete center channel. No duplicate volume-leveling filters are added.

For DLNA, Apply mix to TV prepares the chosen center/night-mode combination.
Both switches off restores the original stream. Night mode deliberately changes
the overall mix level, including the side contributions. It is a simple adaptive
leveler, not an instantaneous brick-wall limiter or a voice separator.

## Download only

Torrent piece uploads are unconditionally disabled in session creation AND the
vendored engine, independent of saved preferences. The seeding switch is removed.
Incoming piece requests are rejected, bitfield/have advertisements are suppressed,
and a final writer barrier rejects file-chunk and metadata-data sends. Download
requests, acknowledgements, tracker/DHT exchanges and other protocol messages are
still necessary; this does not mean zero outbound network traffic. DLNA intentionally
serves the chosen video to the TV when the user starts casting.

## Installation and independence

`Frame Player DE.app` is installed separately in `/Applications`.
Its data/cache/keychain identifiers are separate from Frame Player. It has no
registered movie file associations and cannot take over the real app's handlers.
The official updater is disconnected. Future updates are independent demo bundles,
installed by replacing ONLY the demo app. No hosted auto-update channel exists yet.
See BUILDING.md for self-contained runtime portability and source/rebuild details.

## Verification

- `bun run check`, `bun run build`, `bun run test`
- `cargo test --manifest-path src-tauri/Cargo.toml --release dialogue_`
- `python3 -m unittest discover -s dialogue-lab -v`
- `codesign --verify --deep --strict` and Mach-O dependency-path audit
- Native UI opening, playback, surround detection and fine-grained slider checks

The standalone `dialogue.py` remains available for creating review copies without
launching any app. `python3 dialogue-lab/dialogue.py VIDEO --inspect` lists tracks.
Use `--audio-track 0 --boost 6 --output NEW.mkv` to prepare a copy.

Synthetic development media has been removed at the user's request. No sample video ships with the app.
