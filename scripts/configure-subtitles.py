#!/usr/bin/env python3
"""Install an authorized personal/developer OpenSubtitles key; never print or upload it."""
from getpass import getpass
from pathlib import Path
import os
import sys
import tempfile
if sys.platform == 'darwin':
    folder = Path.home() / 'Library/Application Support/local.frameplayer.dialoguedemo'
elif sys.platform == 'win32':
    folder = Path(os.environ['APPDATA']) / 'local.frameplayer.dialoguedemo'
else:
    folder = Path(os.environ.get('XDG_DATA_HOME', str(Path.home() / '.local/share'))) / 'local.frameplayer.dialoguedemo'
key = getpass('Authorized OpenSubtitles consumer API key (hidden): ').strip()
if not key or any(c.isspace() for c in key) or len(key) > 512:
    raise SystemExit('Enter the key alone, without quotes, spaces or a header prefix.')
folder.mkdir(parents=True, exist_ok=True)
fd, temp = tempfile.mkstemp(prefix='.opensubtitles-', dir=folder)
try:
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'w') as f:
        f.write(key + '\n')
    os.replace(temp, folder / 'opensubtitles.key')
finally:
    Path(temp).unlink(missing_ok=True)
print('Saved locally with owner-only permissions. No restart is required.')
