# Increment 1 validation

Validated on 2026-12-07. Scope: isolated menu and filter-profile foundation only.

- `bun test jellyfin-de/test`: 40 passed, 0 failed, 101 assertions.
- Parity against existing DE dialogue graph for seven known layouts at five
  gain settings, including fractional values and range endpoints.
- Night filter order, unsupported layout rejection, off/original behavior,
  malformed request rejection and profile cache identity checks passed.
- Rendered browser preview: enable/disable, 3.0 → 3.1 dB using an arrow key,
  combined Night/profile Apply, Escape cancellation and unsupported stereo
  disabling were observed working.
- Keyboard up/down moved focus between controls. Actual LG remote operation
  has not been tested for this component.
- No Jellyfin service changes, DE restarts, media reads/writes, FFmpeg jobs,
  cache changes or TV commands were used in these checks. Read-only Windows
  hardware and directory/configuration probes preceded UI development.

Not yet validated: live playback integration, Windows filter execution,
startup latency, HDR, subtitles, seeking/resume, concurrent viewers, persistent
mix caching and cleanup. This increment is source and a developer preview,
not a downloadable enhanced Jellyfin release.
