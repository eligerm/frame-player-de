#!/usr/bin/env python3
"""Collect pinned copyleft native sources beside a DE binary release. No credentials/media.
Creates dist/native-sources/ and an archive. All fetched bytes are hashed in the manifest.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import shutil
import tarfile
import urllib.request
root = Path(__file__).resolve().parent.parent
records = json.loads((root/'licenses/de-native-sources.json').read_text())
output = root/'dist/native-sources'; output.mkdir(parents=True, exist_ok=True)
def fetch(record):
    path = output/record['archive']
    if not path.exists():
        req = urllib.request.Request(record['url'], headers={'User-Agent': 'FramePlayerDE-source-collection'})
        with urllib.request.urlopen(req, timeout=45) as response, path.open('wb') as f:
            shutil.copyfileobj(response, f)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if record.get('sha256') and record['sha256'] != digest:
        raise RuntimeError('Source checksum mismatch: '+record['name'])
    return {**record, 'sha256': digest}
with ThreadPoolExecutor(max_workers=4) as pool:
    resolved = list(pool.map(fetch, records))
(output/'SOURCES.json').write_text(json.dumps(resolved, indent=2)+'\n')
for name in ['scripts/build-macos-libs.sh','scripts/bundle-macos-libs.sh','scripts/check-macos-licenses.sh','scripts/check-macos-minos.sh','scripts/collect-native-sources.py','licenses/manifest.json','THIRD-PARTY-NOTICES.md']:
    path = output/name; path.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(root/name, path)
shutil.copytree(root/'patches', output/'patches', dirs_exist_ok=True)
(output/'README.txt').write_text('Frame Player: DE native corresponding sources\n\nFFmpeg 8.1.2, mpv 0.41.0 plus the included patches, libmpv-wrapper v0.1.1, and the pinned copyleft native dependencies are provided as complete upstream source archives. The application and modified MPL-2.0 Tauri plugin source are in the matching DE application source archive/repository tag. SOURCES.json records download locations and SHA-256 digests. Native-library build and bundle scripts, library inventory and license notices are included here. Homebrew dependencies retain their upstream default library build systems; no DE changes were made to these dependency sources. macOS framework/system libraries are supplied by the operating system.\n')
with tarfile.open(root/'dist/Frame-Player-DE-native-sources.tar.gz','w:gz') as archive:
    archive.add(output, arcname='native-sources')
print('Collected',len(resolved),'pinned native source archives.')
