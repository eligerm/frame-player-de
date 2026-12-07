#!/usr/bin/env python3
"""Finish a relocatable, independently identified demo bundle; never touch the real app."""
from pathlib import Path
import plistlib
import subprocess
import tarfile
import json
import argparse
root = Path(__file__).resolve().parent.parent
de_build = json.loads((root/'src/lib/de/build.json').read_text())
parser = argparse.ArgumentParser()
parser.add_argument('--qa', action='store_true', help='Package only the separately identified QA bundle')
args = parser.parse_args()
app = root/'src-tauri/target/release/bundle/macos'/('Frame Player DE QA.app' if args.qa else 'Frame Player DE.app')
assert app.is_dir(), 'Build the native app first'
plistpath = app/'Contents/Info.plist'
plist = plistlib.loads(plistpath.read_bytes())
assert plist['CFBundleIdentifier'] == ('local.frameplayer.de.qa' if args.qa else 'local.frameplayer.dialoguedemo')
plist['CFBundleName'] = 'Frame Player DE QA' if args.qa else 'Frame Player: DE'
plist['CFBundleDisplayName'] = 'Frame Player DE QA' if args.qa else 'Frame Player: DE'
plist.pop('CFBundleDocumentTypes', None) # Supported media types remain in media-types.json.
plistpath.write_bytes(plistlib.dumps(plist))
for file in app.rglob('*'):
    if not file.is_file() or file.is_symlink(): continue
    magic = file.open('rb').read(4)
    if magic not in (b'\xcf\xfa\xed\xfe', b'\xca\xfe\xba\xbe'): continue
    lines = subprocess.check_output(['otool','-L',str(file)],text=True).splitlines()[1:]
    for line in lines:
        old = line.strip().split(' (')[0]
        if not old.startswith('/opt/homebrew/'): continue
        library = app/'Contents/Resources/lib'/Path(old).name
        assert library.exists(), f'Missing bundled dependency: {old}'
        subprocess.run(['install_name_tool','-change',old,'@rpath/'+library.name,str(file)],check=True)
    # Every bundled Mach-O must resolve only system libraries or bundle-relative paths.
    for line in subprocess.check_output(['otool','-L',str(file)],text=True).splitlines()[1:]:
        ref = line.strip().split(' (')[0]
        assert ref.startswith(('/System/','/usr/lib/','@rpath/','@loader_path/','@executable_path/')), ref
resources = app/'Contents/Resources/Dialogue Demo'
resources.mkdir(exist_ok=True)
for name in ['README.md', 'BUILDING.md', 'VERIFICATION.md', 'UPSTREAM-PORTING.md']:
    (resources/name).write_bytes((root/'dialogue-lab'/name).read_bytes())
# Corresponding source travels with the application. No caches, credentials, binaries or toolchains.
with tarfile.open(resources/'dialogue-demo-source.tar.gz','w:gz') as archive:
    tracked = subprocess.check_output(['git','ls-files','-c','-o','--exclude-standard'],cwd=root,text=True).splitlines()
    for name in tracked:
        path = root/name
        if not path.is_file() or name.startswith('dialogue-lab/samples/') or path.suffix in ('.log','.patch'): continue
        if name == 'dialogue-lab/test-results.txt': continue
        archive.add(path,arcname='Frame Player: DE Source/'+name,recursive=False)
(resources/'build-info.json').write_text(json.dumps({'upstream':'v'+de_build['upstream'],'demoBuild':de_build['build'],'revision':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'identifier':plist['CFBundleIdentifier'],'updates':'independent manual demo builds','torrentUploads':'hard-disabled'},indent=2))
subprocess.run(['codesign','--force','--deep','--sign','-',str(app)],check=True)
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
print(app)
