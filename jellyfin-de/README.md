# DE for Jellyfin — development increment 1

This directory starts the Jellyfin integration of Frame Player: DE. It is **not
installed into Jellyfin**, and does not yet enhance streams on the LG. The menu
is a working development preview; Apply validates and displays a profile, not a
live playback operation. No user media, credentials, downloaded dependencies or
Jellyfin binaries belong in this directory or its Git history.

## Run the isolated preview

Requires Node.js 22+ or Bun. From the repository root:

```sh
node jellyfin-de/preview.mjs
# Or: bun jellyfin-de/preview.mjs
bun test jellyfin-de/test
```

Open `http://127.0.0.1:18766`. It binds only to loopback, serves an explicit
allowlist of source files, and has no media-processing or filesystem API.
It does not contact Jellyfin, DE, the TV or any media library. Arrow up/down
moves focus; left/right adjusts the slider; Enter activates buttons; Escape or
webOS Back cancels. Profiles are not persisted in the preview.

`audio-profile.mjs` mirrors the existing center downmix and Night filter, with
parity tests against `src/lib/dialogue-mix.ts`. DE remains stereo output with
increased center contribution; the final limiter can affect the complete mix
when peaks would clip. Night mode is the existing linked dynamic normalizer,
not a new true upward limiter. This increment restricts all enhancement to
known surround layouts. Off returns no filter and must preserve normal playback.

## Upstream baselines inspected

| Component | Baseline | Commit |
| --- | --- | --- |
| Frame Player: DE | build 6 | `b3c18c00fcf7246da1aad0eae3c8e48a9b0540f5` |
| Jellyfin Server | `v12.4` | `83d0d0e7f76e23e2e085c8ff67d28b772d35967d` |
| Jellyfin Web | `v12.4` | `0a580ce8df89282dfd120b6d5efb8e106da23bd5` |

The webOS app wraps the server's Jellyfin Web. A small Web integration can
therefore provide the same controls in the LG wrapper and desktop/mobile web
browsers. Native clients are not guaranteed to use that interface. They need
their own controls or an explicitly selected enhanced media source. Do not
silently change every client's audio through an account-wide preference.

## Playback seam found in source

Server `MediaBrowser.Controller/MediaEncoding/EncodingHelper.cs`,
`GetAudioFilterParam` (line 2961 in the pinned commit), composes the downmix and
timestamp audio filters. It is a concrete method, not an audio-filter plugin
interface. A normal plugin alone cannot be assumed to replace this behavior.

Web `src/components/playback/playbackmanager.js` uses `changeStream` at the
current playback ticks when changing an audio stream. That provides a pattern
for preserving position, but does not itself support arbitrary custom filters.

The preferred next experiment is a narrowly patched **isolated** Server/Web
pair that carries a validated, per-playback DE profile through playback-info
and HLS requests to this encoding seam. Preserve the rest of Jellyfin's filter
chain, subtitle synchronization and codec negotiation. Investigate plugin-owned
profile endpoints separately; keep the unavoidable server seam small. Do not
use an FFmpeg executable wrapper to rewrite arbitrary commands or a global
transcoding preference to implement per-viewer controls.

## Next implementation gates

1. Install a separate development Server/Web pair with separate ports, data,
   service identity and cache. Never point it at the production database.
2. Resolve media by authenticated Jellyfin item ID and selected stream, enforce
   the user's library access, and validate the actual channel layout server-side.
   Never accept a client-supplied path, URL or FFmpeg filter.
3. Force audio encoding to a supported stereo codec only when DE is on. Copy
   video where the TV, container and subtitle requirements permit. Direct Play
   must not bypass an enabled DE profile. HDR and subtitle tests are mandatory.
4. Start with streaming to limit initial delay, debounce slider changes, and
   use an explicit Apply action. Preserve position, subtitle selection and
   playback ownership. A profile change may briefly refill the stream buffer.
5. Give every session its own immutable profile identity and cancel stale
   requests. Never mutate a shared in-flight transcoder for another viewer.
6. Add retained-mix caching only after streaming is reliable. Cache identities
   include source fingerprint, selected audio index, profile, filter/encoder
   versions and output format. Keep files in a managed root, preserve originals,
   protect active/retained entries and default cleanup to Retain. Jellyfin's
   disposable HLS segment cache is not a retained full-movie mix.
7. Test a real 5.1 file read-only, including original/DE switching, seeking,
   subtitles, multiple viewers, resume and safe cleanup; then test on the LG
   only when the user is ready. No synthetic movie clips.

NIMROD's four logical CPU threads make an audio-only path particularly useful.
No performance claims are made before measurement. Do not run media benchmarks
while the user is watching from DE or Jellyfin without permission.

## Updating and licensing

Keep owned code here and maintain any future upstream changes as versioned
patches with applicability tests, source links and behavioral tests. An update
must pass both DE and ordinary Jellyfin playback checks. Do not auto-apply a
patch against an untested upstream version. The running service is not a QA
fixture. Publish validated source/documentation together to the existing DE
repository; publish binaries only when tested and with corresponding source,
licenses and notices.

This directory's code is GPL-3.0-or-later, under the repository license. No
Jellyfin source or binary is redistributed in this increment. Any later combined
distribution must preserve the applicable upstream license obligations.

References: [webOS wrapper](https://github.com/jellyfin/jellyfin-webos),
[server encoding seam](https://github.com/jellyfin/jellyfin/blob/83d0d0e7f76e23e2e085c8ff67d28b772d35967d/MediaBrowser.Controller/MediaEncoding/EncodingHelper.cs#L2961),
[web playback manager](https://github.com/jellyfin/jellyfin-web/blob/0a580ce8df89282dfd120b6d5efb8e106da23bd5/src/components/playback/playbackmanager.js#L1341).
