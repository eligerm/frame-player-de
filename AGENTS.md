# Frame Player: DE maintenance

- The GitHub home is https://github.com/eligerm/frame-player-de. Future authorized DE additions must update local source and GitHub in tandem: validate, commit/push source and documentation together, and publish matching tested release assets for downloadable builds. Report a publishing failure explicitly; do not call a local-only change published.
- Never stop, restart, replace or install over the user's running DE app, change its settings, or remove in-use media without explicit authorization. Build and test in a separate source/QA profile. The running user session is not a test fixture.
- Keep the upstream stable base recorded and port changes using dialogue-lab/UPSTREAM-PORTING.md. Preserve upstream functions, licensing and authorship. Keep DE behavior in owned modules with small documented seams.
- Never commit or embed API keys, user profiles, movie files, logs, caches or toolchains. Do not reuse the official app's developer key. Corresponding source, notices, patches, build scripts and dependency provenance must accompany distributed binaries.
- Retain is the default cleanup action. A prompt, cancel, or retain decision must not stop playback or delete media. Cached TV mixes retained by the user must survive routine eviction. Deletion must remain explicitly scoped, path-validated and tested for stale decisions and symlink/path escapes.
- Do not create synthetic movie/audio test clips. Use real read-only user-authorized media for integration checks and isolated temporary metadata fixtures for filesystem unit tests. Never publish user media.
- Keep the subtitle setup guide and release limitations current. Do not represent an application consumer key as an ordinary end-user login or use development quotas to bypass provider terms.
