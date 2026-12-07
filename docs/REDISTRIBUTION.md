# Redistribution and provenance

Frame Player: DE is a modified distribution of [risenxxx/frame-player](https://github.com/risenxxx/frame-player), pinned to upstream stable v1.52.0. It retains upstream history, copyright notices and the GPL-3.0-or-later application license. DE is independently maintained and is not endorsed by the upstream project.

## What accompanies a binary

- The application source at the exact DE release tag, also offered as a release source archive and embedded in the app's `Contents/Resources/Dialogue Demo/dialogue-demo-source.tar.gz`.
- LICENSE and THIRD-PARTY-NOTICES.md both in the repository and inside the app. The generated notices include JavaScript, Rust and native-library attribution and license texts.
- The native corresponding-source archive, containing pinned FFmpeg 8.1.2, mpv 0.41.0, libmpv-wrapper 0.1.1, and copyleft native dependencies, with native build/bundle scripts, mpv patches, source URLs and checksums. `licenses/de-native-sources.json` is the machine-readable source inventory; `scripts/collect-native-sources.py` collects and verifies it.
- The complete modified `tauri-plugin-libmpv` 0.3.2 source under `src-tauri/vendor/`, including its MPL-2.0 license. The DE change adds an explicit host-controlled close-handling option so cleanup decisions precede mpv teardown. Upstream behavior remains the default for other users of that crate.
- Modified librqbit source under `src-tauri/vendor/`, with its existing license notices and a documented download-only policy. The application and dependency source archives include these changes.
- Reproducible frontend/native dependency lockfiles and build instructions. Native SDK input checksums are recorded under `licenses/`; Rust/JavaScript dependencies can be fetched through the locked package manifests. The native inventory and notices cover the dynamically linked library closure.

These follow the distribution guidance in the [GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.html#SourceAndBinaryOnDifferentSites), [FFmpeg legal checklist](https://ffmpeg.org/legal.html) and [Mozilla MPL FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/). Components retain their own licensing; LGPL dynamic libraries can be replaced/rebuilt from their supplied source. Ad-hoc signing commands are provided for a locally modified macOS bundle. No DRM or private signing key is required to build a modified version.

The shipped FFmpeg/mpv builds disable GPL-only/nonfree components (`--disable-gpl --disable-version3 --disable-nonfree`, `-Dgpl=false`). `scripts/check-macos-licenses.sh` and the manifest/closure audit validate the packaged set; the application's own license remains GPL-3.0-or-later. Where a dependency offers multiple compatible licenses, the inventory identifies the distribution option. For uchardet, DE uses its LGPL option.

## Service access and private data

No API key, login token, password, movie, downloaded subtitle, personal profile, cache, SDK build toolchain or user configuration is included in this repository or the downloadable application. OpenSubtitles keys identify consumer applications; user logins are separate. The personal/developer key override and public-consumer requirements are described in [SUBTITLES.md](SUBTITLES.md), linked to the provider's current terms. A key/account entitlement does not provide copyright permission for media or subtitles.

The player supplies no release-indexer address. Existing upstream metadata, announcements or other optional network services retain their upstream behavior; this fork does not represent those third-party services as its own. The official binary updater is disabled. Upstream release/site/relay deployment workflows are preserved as documentation in `.github/upstream-workflows/` and are not active in this fork; `.github/workflows/de-checks.yml` validates DE without publishing to upstream infrastructure.

## Release checklist

1. Run frontend type/UI checks, tests and native cache/path/lifecycle checks. Validate changes in a separate profile, never the user's current player or active media.
2. Refresh/check third-party notices and the dylib manifest, run the LGPL/nonfree and dependency-path checks, and collect matching native source archives. Do not publish an SDK with an unknown version or a failed license gate.
3. Scan tracked/untracked release inputs, the staged commit and embedded source for credentials, private data and generated media. Exclude caches/toolchains/logs and synthetic media fixtures.
4. Build and ad-hoc sign the relocatable app; verify the signature, dependency closure, ZIP and source contents. Offer application/native source alongside the binary and SHA-256 checksums on the same GitHub Release.
5. Commit and push source/docs together, tag the exact revision, upload matching assets, then verify public access. A local source change is not a published release. Update GitHub in tandem with every future authorized DE addition.

The current macOS community build is not notarized by Apple. Its exact release notes describe validation and remaining platform limitations; source availability and license checks are not a claim that every format, receiver or jurisdiction has been tested.
