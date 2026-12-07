# Building and updating the independent demo

The native app includes all runtime libraries; source code or developer tools
are not needed to run it. Copy `Frame Player DE.app` to Applications
on an Apple Silicon Mac with macOS 15 or later. This local build is ad-hoc signed,
not notarized; another Mac may require approval in System Settings > Privacy & Security.

The app contains a corresponding source archive at:
`Contents/Resources/Dialogue Demo/dialogue-demo-source.tar.gz`.
Extract it to a writable development folder to rebuild or modify it. Install
Rust stable, Node 24, Bun 1.4.5, Xcode command line tools and FFmpeg 8 development
headers (`brew install ffmpeg` supplies the latter). A fresh GitHub checkout can
fetch the pinned LGPL runtime SDK with `scripts/fetch-macos-libs.sh`; the exact
matching native source archives and provenance are provided with the DE Release.
To rebuild those libraries instead, use `scripts/build-macos-libs.sh` on a macOS
15 build host, with the supplied mpv patches. Retrieve the application's bundled `Contents/Resources/lib` directory
as `src-tauri/lib`, and its `Contents/Resources/ffmpeg` as
`src-tauri/ffmpeg-macos/bin/ffmpeg`. Build with:

```sh
bun install --frozen-lockfile
bun run check
bun run test
# If the standalone SDK CLI expects its lib directory beside itself:
[ -e src-tauri/ffmpeg-macos/bin/lib ] || ln -s ../../lib src-tauri/ffmpeg-macos/bin/lib
FFMPEG_DIR=/opt/homebrew/opt/ffmpeg LIBCLANG_PATH=/Library/Developer/CommandLineTools/usr/lib APPLE_SIGNING_IDENTITY=- bun run tauri build --config '{"bundle":{"targets":["app"],"macOS":{"hardenedRuntime":false,"entitlements":null}}}'
python3 dialogue-lab/package-demo.py
```

The packaging step embeds source, rewrites Homebrew runtime references to bundled
libraries, audits the dependency paths and signs/verifies the completed app.
No synthetic test media is included or required for a build.

Update by quitting ONLY the demo and replacing ONLY `Frame Player DE.app`
with a newer demo build. The dedicated identifier, data paths and keychain service
must remain `local.frameplayer.dialoguedemo`. Its preferences survive replacement.
There is no hosted demo update service yet; the official updater is disconnected
so it cannot replace this fork with a production app. Rebuilding does not update
the installed demo until its newly packaged app is copied over explicitly.

Settings and downloads are stored separately in the user's Library; copying an app
to another Mac does not transfer watch history, passwords or downloaded media.

## Publishing a DE update

Keep the GitHub source and documentation in tandem with local changes. Never
replace a running app as part of publication. Run the checks in VERIFICATION.md,
refresh notices, run `scripts/check-macos-licenses.sh`, collect pinned native
sources with `python3 scripts/collect-native-sources.py`, then build/package.
Commit/push to the DE repository and tag the exact version. A GitHub Release must
provide the app ZIP, matching application source archive, native source archive
and SHA-256 checksums. The app bundle also embeds corresponding source. Use
`gh release create ... --notes-file ...`; the release body must describe tested
platforms, signing/notarization status, the own-key subtitle guide and limitations.
Do not trigger the preserved upstream deployment workflows.
