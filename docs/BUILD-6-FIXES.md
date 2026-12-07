# DE build 6 — safety fixes and validation

**Follow-up:** [real-media integration checks](BUILD-6-INTEGRATION-2026-12-07.md) now cover full-duration audio processing, a real encoded excerpt, automatic subtitles and cleanup. Live LG playback remains deferred at the user's request.

Date: 7 December 2026. Stable upstream base: v1.52.0. This follows the [build 5 audit](AUDIT-2026-12-07.md).

## Fixed

- Cleanup and application playback transitions are mutually exclusive during committed deletion. File opens, queue changes, casting and audio-mix reloads participate. Existing transitions cancel deletion instead of being interrupted. A prompt holds no lock; Retain and Cancel preserve playback and automatic playlist advance.
- Cleanup decisions carry a playback generation, including same-path reopens, and revalidate after asynchronous work. Idle bulk deletion checks between every item. Native `idle-active` must explicitly confirm release, including when the source mirror has not yet updated. Query or TV-disconnect failures abort deletion and quit. Failures also show a native dialog so they remain visible on the idle start screen. A missing previous source falls back to the remaining cache inventory.
- Manual torrent/cache deletion shares the same transition guard. UI timeouts do not release the guard while the native deletion promise remains unsettled. Bulk torrent clearing now uses confirmed session release rather than directly sweeping live data.
- Managed torrent folders cannot themselves be symlinks, must resolve beneath the configured parent, and are revalidated after session removal. Exact-file deletion on macOS walks relative directory handles without following intermediate symlinks.
- Failed, timed-out or panicked torrent-session removal leaves media untouched. An uncertain release remains blocked until restart, preventing a second attempt from mistaking a still-running removal task for an absent torrent. Retrying cleanup may require restarting DE after viewing has finished.
- Retain rejects symlinked marker directories/files, never truncates existing markers, and uses non-following directory-relative creation on macOS. Marker deletion is also directory-relative. Malformed cache aliases are rejected rather than treated as managed files.
- Newly prepared track-selected copies have a source-identity prefix, so per-movie cleanup finds them after disconnect/relaunch. An exact older opaque-name match is reused through a same-directory hard link rather than reprocessed. Both aliases are then discovered for explicit cleanup. Older opaque copies that have never been reused still appear in the global cache inventory; their source cannot be recovered from the old filename alone.
- Local subtitle reuse includes file identity, size and nanosecond modification time. Replacing a movie at the same path triggers a new match. Automatic selection skips multipart results, gives torrent-provided sidecars precedence and does not start a provider download too close to the playback-hook deadline.
- Preparation has a native single-flight lease covering child execution, final file promotion and pruning across dialogue, normal MP4, track-selected MP4 and HLS jobs. Cancellation does not unlock a job that is still unwinding. Dialogue controls are disabled during initial preparation, and stale DLNA preparation results cannot replace a different source/device session.
- Routine cache eviction preserves the file currently registered with the TV server. Manual TV-cache clearing refuses to overlap preparation and skips symlinked entries. Its errors are shown rather than reported as a successful zero-byte cleanup.
- Cleanup dialogs enumerate the captured download paths and mix paths in the idle bulk decision. The Russian and Chinese README landing pages now describe DE, link to DE downloads and pass the existing link/heading checks instead of describing a different upstream distribution.

## Dependency updates

Compatible frontend/build-tool updates reduced the JavaScript lockfile audit from 29 distinct advisories to 5. Targeted Rust updates (including rustls, webpki, serde_json, URL, cookies and crypto helpers) reduced Rust lockfile advisories from 27 to 7. The lockfiles are committed for reproducible builds.

Remaining findings are recorded rather than suppressed:

- JavaScript: four SvelteKit reports and one cookie report. This app builds a static Tauri frontend; the affected remote-function/server behavior is not enabled. Major framework migration is separate work.
- Rust: six ZIP reports in the unused updater dependency path, plus the ringbuf panic-in-Drop report. The inspected uTP buffer stores `u8`, which has no panicking destructor. A lockfile warning alone is not proof of exploitable runtime exposure. Re-evaluate these assumptions when porting upstream changes or enabling new features.
- Maintenance/unsound/yanked-package warnings remain in the dependency graph and should be reviewed during future dependency maintenance.

## Validation

- Full `bun run gates`: passed, including Svelte/type checking, import cycles, runes, CSS, notices, changelog, README links/parity and **872 frontend tests** across 57 files.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **208 passed**. Added isolated metadata-fixture tests cover folder/marker symlinks, exact unlink containment, uncertain session release, preparation leases, variant discovery and active-file eviction.
- Vendored librqbit download-only test: **1 passed** with the `disable-upload` feature in a separate ignored tooling checkout. It confirms uploads stay disabled even when options request them. No torrent swarm was used.
- Native license check: passed the project's LGPL-or-weaker/no-GPL-or-nonfree native-library policy.
- Separate QA app identity `local.frameplayer.de.qa`: launched successfully, rendered storage breakdown, settings and DE build 6 label. Native Quit displayed idle cache cleanup. Cancel left QA open. Retain preserved a nonplayable metadata fixture and created its marker before closing only QA. Fixture content/marker were independently checked and removed afterward. No GUI Delete was performed against media.
- Release application compilation, bundle runtime-path audit and deep/strict signature verification completed. Release assets include matching application source, pinned native-library sources/provenance and SHA-256 checksums.

The installed application remains build 5 and was not replaced, stopped or restarted. User movie files, prepared mixes, credentials and settings were not used as test fixtures or modified. No real-file decode or live-TV playback test was performed because the viewing session and movie files were outside the authorized test scope. A complete real-media/TV integration pass remains necessary before claiming that chain has been retested on this revision.

## Remaining improvement work

The audit also proposed a durable media catalog across arbitrary moves/renames, completed-cache integrity manifests, free-space preflight, broader cleanup categories and more efficient storage scanning. These are follow-up improvements; build 6 does not claim to implement them. It also retains manual updates, ad-hoc signing and the existing macOS/Apple Silicon limits. GitHub Actions is still blocked by the account billing lock; validation above was performed locally.

## Installation

Download the build 6 release, finish viewing and quit the installed DE app, then replace only `Frame Player DE.app`. Do not install over a running session. Source publication and release packaging do not update the installed app automatically.
