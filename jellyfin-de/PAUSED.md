# Paused checkpoint — 2026-12-07

Custom development is paused at the user's request while the stock Jellyfin
NightmodeDialogue downmix is evaluated. Preserve this experiment for a possible
return; do not deploy more changes or run media/TV tests until resumed.

The earlier INTEGRATION/VALIDATION documents describe the last completed
integration milestone. This checkpoint additionally preserves:

- An explicit optional LAN test mode in the launcher and a separate script for
  binding the lab to a named local IP and allowing named test devices through
  the firewall. The scripts parsed successfully and the LAN listener/firewall
  were verified. Production Jellyfin remains separate.
- One real 5.1 test movie copy in the private lab library. Its source size and
  modification time remained unchanged. Movie files, original paths and login
  credentials are not in this repository.
- A successful enhanced HLS master-playlist preflight, including DE profile
  propagation. This did not validate decoded audio, subtitles or seeking.
- The initial LG connection/login and original-audio playback session. The user
  reported that Enable DE did not unlock the slider or apply the profile.
- A staged UI fix supporting change/click events and explicit TV Select/Enter
  activation, direct Apply activation, key-repeat suppression and inherited
  disabled-state checks. Six new jsdom tests passed on Windows using the pinned
  Jellyfin Web dependencies; the 46 existing profile tests still passed. The
  updated development web build succeeded in a separate staging directory.

**The UI fix has not been deployed or retested on the LG.** Preserve both the
running prototype's old assets and the staged output. No release is published.
Real enhanced playback, recovery, subtitle timing, HDR, seek/resume, persistent
mix caches and safe cleanup remain unverified or unimplemented as described
in the earlier validation report.

To run the additional DOM checks against the owned menu source:

```powershell
$env:DE_WEB_PACKAGE_JSON='C:\path\to\pinned-jellyfin-web\package.json'
node --test jellyfin-de\test\menu-dom.check.mjs
```

Stock Jellyfin's built-in downmix documentation:
https://jellyfin.org/docs/general/post-install/transcoding/downmix/
