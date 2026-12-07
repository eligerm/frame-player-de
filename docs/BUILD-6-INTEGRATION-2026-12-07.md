# Build 6 real-media integration checks — 7 December 2026

Revision under test: `b3c18c00fcf7246da1aad0eae3c8e48a9b0540f5`. The installed build was not replaced or used as a test profile. A separate `local.frameplayer.de.qa` build used the same source with its own caches, settings and history.

## Media and preservation

The authorized real source was Dune (2021), HEVC video with E-AC-3 `5.1(side)` audio, 9324.992 seconds, without embedded subtitles. Only about 14 GiB of disk space was available, so preparing another complete movie copy would not fit. The UI/encoded-output checks used a five-minute stream-copy excerpt of the real movie; this was real footage, not synthetic test media. The full-duration audio check wrote no movie output.

The original movie's full SHA-256, size and modification time matched before and after testing. Its bytes were never written. Only the derivative excerpt and isolated QA cache were used for cleanup decisions. No media, subtitle content, credentials, screenshots, personal paths or device addresses are included in this repository/report.

## Passed checks

- The shared Rust dialogue core exported the real excerpt with +6 dB center enhancement and Night mode. Output was HEVC video plus AAC stereo, 300.132 seconds.
- Video packet SHA-256 matched between the input excerpt and processed output, confirming the mix did not re-encode or alter its compressed video packets.
- The entire encoded AAC excerpt decoded without errors. Its measured decoded sample peak was **−0.973059 dBFS**.
- The full original audio stream passed dialogue + Night-mode processing to a null sink with error-on-failure enabled. The final processed timestamp was **9324.992 seconds**. This validates full-duration decode/filter processing, not a full-duration AAC export.
- On the excerpt, measured EBU loudness range decreased from **24.8 LU** for the center-enhanced baseline to **15.4 LU** for the Night-mode AAC output. These measurements concern this excerpt, not every film or the whole movie.
- The UI recognized the surround layout. Dialogue enhancement and Night mode enabled successfully. Dragging the blend control changed the displayed gain from 6.0 to 3.2 dB and back to 6.0 dB.
- With no subtitles supplied or embedded, the automatic provider search downloaded and selected an English subtitle from the matching HMAX/EVO release. Subtitles visibly rendered over real footage at 1:41. No subtitle API key was embedded; a temporary owner-only local QA key copy was removed afterward.
- Pausing at **4:40 of 5:00** produced the 90-percent cleanup prompt. It named only the isolated excerpt and one real processed TV-format cache copy. The latter was generated with the shared Rust command builder, then registered under the expected isolated cache name; no TV connection was needed for this cache-discovery check.
- Retain preserved both files and created the persistent retention marker. Cancel quit left the paused movie open at 4:40. A subsequent Retain quit closed only QA. No Delete action was selected.

## Prepared but deferred

The user explicitly requested waiting before using the LG TV. **No TV playback was started.** The test excerpt, matching downloaded subtitle and retained processed mix remain available for the later TV phase. Device discovery alone does not establish LG compatibility, audible dialogue, lip sync, remote seeking, subtitle delivery or successful mix switching.

Local speakers were muted for the QA run, so the report does not claim a listening assessment. Live LG playback, hearing the processed audio, checking A/V/subtitle synchronization, seeking and applying/reusing a changed mix remain to be tested when authorized. The installed application's movie files, settings and key were not changed.

The original 872 frontend / 208 native regression checks and dependency caveats remain in [the build 6 fix report](BUILD-6-FIXES.md). This follow-up adds integration evidence; it makes no source or binary behavior change.
