#!/usr/bin/env python3
"""Export the complete DE delta against the selected upstream base, without user data.
Run from anywhere: python3 dialogue-lab/export-porting-kit.py [upstream-tag]
Output is ignored dist/Frame-Player-DE-porting.patch. Review/adapt on newer releases.
"""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parent.parent
base = sys.argv[1] if len(sys.argv) > 1 else 'v1.52.0'

def git(*args, **kwargs):
    return subprocess.run(['git', *args], cwd=root, check=True, stdout=subprocess.PIPE, **kwargs).stdout

patch = git('diff', '--binary', base, '--', '.')
for raw in git('ls-files', '--others', '--exclude-standard', '-z').split(b'\0'):
    if not raw:
        continue
    name = raw.decode()
    path = root / name
    if not path.is_file() or path.suffix in ('.log', '.patch') or name.startswith('dialogue-lab/samples/') or name == 'dialogue-lab/test-results.txt':
        continue
    result = subprocess.run(['git', 'diff', '--no-index', '--binary', '--', '/dev/null', name], cwd=root, stdout=subprocess.PIPE)
    assert result.returncode in (0, 1), name
    patch += result.stdout

# Verify completeness on a clean upstream checkout without modifying this tree.
with tempfile.TemporaryDirectory(prefix='frame-de-port-') as temp:
    tree = Path(temp) / 'upstream'
    git('worktree', 'add', '--detach', str(tree), base, stderr=subprocess.PIPE)
    try:
        subprocess.run(['git', 'apply', '--check', '-'], cwd=tree, input=patch, check=True)
    finally:
        git('worktree', 'remove', '--force', str(tree))
output = root / 'dist/Frame-Player-DE-porting.patch'
output.parent.mkdir(exist_ok=True)
output.write_bytes(patch)
print(f'Exported DE changes against {base}; clean-base application check passed.\n{output}')
