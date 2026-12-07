# OpenSubtitles setup for Frame Player: DE

Local subtitle files work without an account or API key. Online search/download uses the OpenSubtitles.com REST API. This fork does not ship anyone's private consumer key.

## Obtain an authorized consumer key

1. Create or sign in to your account at [OpenSubtitles.com](https://www.opensubtitles.com/en/users/sign_up).
2. Open [API Consumers](https://www.opensubtitles.com/en/consumers) in your profile. Register a consumer for your personal/developer Frame Player: DE integration, using an accurate description and this repository's URL.
3. Read the current [API documentation](https://opensubtitles.stoplight.io/docs/opensubtitles-api/e3750fd63a100-getting-started) and [Terms of Service](https://www.opensubtitles.com/en/tos/). Choose development status only for actual development; it is not a way to avoid production access rules. A consumer API key identifies an application. For a publicly distributed integration, use the provider-approved consumer arrangement; do not require end users to masquerade as developers.
4. Copy the key shown for your authorized consumer. Keep it out of screenshots, issues and source commits. An OpenSubtitles account password is not the API key.

OpenSubtitles' [official getting-started guide](https://opensubtitles.tawk.help/article/getting-started) describes registration and consumer creation. Quotas vary with the consumer, account, plan and IP; consult your account and the service's current documentation rather than relying on a fixed number printed here. Higher limits may require a provider plan. DE does not purchase one automatically.

## Install your key on macOS

From a downloaded source checkout, run:

```sh
python3 scripts/configure-subtitles.py
```

Paste the key at the hidden prompt and press Return. The helper writes only:

```text
~/Library/Application Support/local.frameplayer.dialoguedemo/opensubtitles.key
```

The file contains the key alone (no quotes, JSON or `Api-Key:` prefix), with permission `0600`. You can alternatively create this plain-text file yourself. Finder → Go → Go to Folder opens the directory. TextEdit must be in plain-text mode and must not append `.txt` to the name.

The app reads the key on each search. **No restart is needed**, so you can install or replace a key without interrupting a film. Existing keys are not included when sharing the app with a friend. Windows developer builds use the equivalent app-data directory; macOS is the tested downloadable platform.

## Verify it

Open the Subtitles menu and search for a known title in your preferred language. A successful result list verifies API access without spending a subtitle download. Choose a subtitle to test downloading if desired; downloads consume the service allowance. Account sign-in in the search panel is optional where your consumer allows anonymous access and may change the available quota.

Settings → Subtitles → Automatic subtitles controls automatic lookup before the next video starts. Existing embedded/autoloaded tracks suppress lookup. On a new file without subtitles, DE prefers an exact release hash, otherwise requires a confident title/year or episode match. It will skip uncertain results and continue playback if the provider is unavailable or the download allowance has been exhausted.

For missing-key, 401 or 403 errors, check the file name, plain-text content, consumer status and service account. For quota errors, wait for the provider's reset or use an appropriate account/plan. Do not post your key in a bug report. You can always load a local `.srt` or other supported subtitle file manually.
