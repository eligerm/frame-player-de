# Frame Player: DE — build 6 verification

See [build 6 fixes and validation](../docs/BUILD-6-FIXES.md) for the current safety regression suite, isolated QA results, dependency status and test boundaries. The installed app was deliberately left on build 5 during this update.

## Previous build 5 record


## Build 5 cleanup and storage

855 frontend tests passed. Idle quits also offer existing managed downloads and cached TV mixes, without deleting external Desktop originals. Native tests cover retained-mix eviction protection, variant discovery, symlink/path rejection, exact single-movie torrent cleanup and de-duplicated storage accounting. Type checks and production builds passed; imports/runes/CSS and notice-generation gates passed.

A separate native QA bundle (`local.frameplayer.de.qa`) rendered the permanent GB meter and breakdown. A real read-only Desktop movie triggered the pause-after-90% dialog. The corrected custom macOS Quit command displayed Retain/Delete/Cancel quit; Cancel left the QA app open. A clone of the real prepared full-movie TV mix was discovered in the same decision; choosing Retain wrote a persistent marker and then closed only QA. The user's installed DE PID stayed running, and its Dune source and prepared mix were not moved or deleted. No native GUI Delete action was performed against user media; destructive behavior was checked with mocks and isolated filesystem fixtures.

The final shareable build remains staged, rather than installed over a running app. LG/DLNA audio behavior is inherited from the previously tested audio build; these new cleanup controls have not been exercised on the user's active TV session.

## Automatic subtitles

Build 4 adds automatic subtitle preparation and an upstream-porting guide. The installed build 3 and both running players were left untouched.

- Live OpenSubtitles lookup of the real Begin Again file returned eight exact-hash candidates. The DE ranking selected the YIFY BluRay release at 23.976 fps. A real matching SRT was downloaded successfully using the independent key; the temporary subtitle is removed after testing.
- Isolated bundled libmpv, `vo=null`/`ao=null`, real Begin Again video: playback stayed held even after an unpause command; the matching subtitle was attached and selected before playback continued.
- Existing embedded subtitle tracks (Eternity), and a subtitle explicitly supplied with the video, both skipped lookup.
- A real movie served through a separate read-only HTTP range server with the app torrent URL shape passed the same attachment gate. This tests the transport without joining a live swarm or contacting either running application. Frontend tests separately cover complete/incomplete torrent resolution and reuse across changing ports.
- Stale load tokens were ignored. No-result replies resumed playback without an added track. Stop, disabling, and the 40-second frontend-failure deadline released pending loads.
- Matching tests cover remake/year, episode, language priority, release quality, numeric and non-Latin titles, trusted uploaders and frame-rate mismatches. Driver tests cover service failure, privacy, stale responses, download reuse and corrupt cache recovery.

846 frontend tests passed, with zero Svelte errors/warnings; production build, import-cycle, runes and CSS checks passed. The separate real Narnia sidecar test also skipped automatic lookup as expected. The complete DE patch applied cleanly in a temporary checkout of upstream v1.52.0.

A full native GUI and LG smoke test of build 4 is still pending an idle playback window; no current playback was interrupted for validation.

## Previous build 3 audio verification


All six full-movie exports passed. Sources were read from the existing cache without starting a torrent session or contacting a TV. Original-file SHA-256 checks matched after the tests. Temporary movie derivatives were deleted.

| Source | Center boost | Night mode | Prepare time | Decoded peak | A/V end-offset change |
|---|---:|---|---:|---:|---:|
| Eternity (AAC 5.1) | 0 | Off | 162.9 s | -2.11 dBFS | -21 ms |
| Joker (AC-3 5.1 side) | 6 | Off | 134.5 s | -0.30 dBFS | 17 ms |
| Eternity (AAC 5.1) | 12 | Off | 147.1 s | -0.32 dBFS | -21 ms |
| Eternity (AAC 5.1) | 6 | Off | 157.5 s | -0.44 dBFS | -21 ms |
| Begin Again (stereo) | Off | On | 137.7 s | -0.93 dBFS | -62 ms |
| Eternity (AAC 5.1) | 6 | On | 134.7 s | -0.91 dBFS | -21 ms |

Every export retained identical video-packet hashes, retained subtitle tracks, decoded all output audio cleanly, and passed start/middle/end seek decoding. A/V start-offset changes were zero for the tested files. Stereo is rejected for center enhancement, and accepted for Night mode alone.

## Night-mode loudness-range measurements

- Begin.Again.2013.1080p.BluRay.x264.YIFY.mp4: 20.4 LU before, 9.2 LU after.
- Eternity.2025.2160p.4K.WEB.x265.10bit.AAC5.1-[YTS.LT].mkv: 16.9 LU before, 9.6 LU after.

829 frontend tests passed; two new native Night-mode tests passed. Svelte checking, production build, runes, imports and CSS checks passed. The upstream nested announcement-preview config emits a diagnostic during svelte-check discovery, but the application has zero Svelte errors or warnings.

Actual LG playback has not been connected or tested. DLNA changes still prepare a complete local copy before loading it on the receiver.

The installed native popup was rendered and inspected with a real 5.1 file, silently. Both controls were present beside Subtitles; Night mode toggled the existing labeled mpv filter. UI-test history and temporary preferences were cleaned up afterwards.
