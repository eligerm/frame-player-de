#!/usr/bin/env python3
"""Isolated libmpv gate integration test. Uses real user-supplied media, never either running app.
Usage: python3 dialogue-lab/test-auto-subtitles.py VIDEO_WITHOUT_SUBS MATCHING_SRT VIDEO_WITH_SUBS [--deadline]
No network calls, writes, rendering or audio output. The optional deadline test takes 40 seconds.
"""
import ctypes as c
import json
from pathlib import Path
import sys
import time
import http.server
import threading
import urllib.parse

root = Path(__file__).resolve().parent.parent
lib = c.CDLL('/Applications/Frame Player DE.app/Contents/Resources/lib/libmpv.dylib')
lib.mpv_create.restype = c.c_void_p
lib.mpv_initialize.argtypes = [c.c_void_p]
lib.mpv_set_option_string.argtypes = [c.c_void_p, c.c_char_p, c.c_char_p]
lib.mpv_command.argtypes = [c.c_void_p, c.POINTER(c.c_char_p)]
lib.mpv_get_property_string.argtypes = [c.c_void_p, c.c_char_p]
lib.mpv_get_property_string.restype = c.c_void_p
lib.mpv_free.argtypes = [c.c_void_p]
lib.mpv_terminate_destroy.argtypes = [c.c_void_p]
video, subtitle, embedded = map(lambda x: str(Path(x).resolve()), sys.argv[1:4])
assert all(Path(x).is_file() for x in (video, subtitle, embedded))
h = lib.mpv_create()
for key, value in {'config': 'no', 'idle': 'yes', 'vo': 'null', 'ao': 'null', 'pause': 'yes', 'terminal': 'no'}.items():
    assert lib.mpv_set_option_string(h, key.encode(), value.encode()) >= 0
assert lib.mpv_initialize(h) >= 0

def cmd(*args):
    argv = (c.c_char_p * (len(args) + 1))(*[x.encode() for x in args], None)
    assert lib.mpv_command(h, argv) >= 0, args[0]

def prop(name):
    p = lib.mpv_get_property_string(h, name.encode())
    if not p:
        return ''
    result = c.string_at(p).decode()
    lib.mpv_free(p)
    return result

def request():
    try:
        value = json.loads(prop('user-data/de-auto-subs-request'))
        return value if isinstance(value, dict) else None
    except ValueError:
        return None

def wait(check, seconds=8):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        value = check()
        if value:
            return value
        time.sleep(.04)
    raise AssertionError('Timed out waiting for isolated player')

def ready(token, path=''):
    cmd('script-message-to', 'de_autosubs', 'ready', token, path)

try:
    cmd('load-script', str(root / 'src-tauri/lua/de_autosubs.lua'))
    wait(lambda: prop('user-data/de-auto-subs-ready') == 'true')
    cmd('set', 'user-data/de-auto-subs-enabled', 'yes')
    cmd('loadfile', video)
    req = wait(request)
    assert req['fps'] > 0
    # Even an unpause issued by upstream loadFiles cannot bypass the gate.
    cmd('set', 'pause', 'no')
    time.sleep(.3)
    assert prop('time-pos') == '', 'Playback began before subtitle resolution'
    ready('stale-token', subtitle)
    assert request()['token'] == req['token'], 'A stale response released this file'
    ready(req['token'], subtitle)
    wait(lambda: prop('track-list/count') == '3' and not request())
    assert prop('sid') not in ('', 'no'), 'Downloaded subtitle was not selected'
    wait(lambda: float(prop('time-pos') or '0') > .1)
    print('PASS: real subtitle attached and selected before playback; FPS available; stale token ignored', flush=True)

    cmd('set', 'pause', 'yes')
    cmd('loadfile', embedded)
    wait(lambda: prop('path') == embedded and prop('time-pos') != '')
    assert not request()
    print('PASS: embedded subtitle tracks skip lookup', flush=True)

    cmd('set', 'user-data/de-auto-subs-supplied', video)
    cmd('loadfile', video)
    wait(lambda: prop('path') == video and prop('time-pos') != '')
    assert not request()
    print('PASS: subtitle explicitly supplied with video skips lookup', flush=True)

    cmd('loadfile', video)
    req = wait(request)
    ready(req['token'])
    wait(lambda: not request() and prop('time-pos') != '')
    assert prop('track-list/count') == '2'
    print('PASS: no result/API failure resumes without adding a subtitle', flush=True)

    cmd('loadfile', video)
    req = wait(request)
    cmd('stop')
    wait(lambda: not request() and prop('idle-active') == 'yes')
    cmd('loadfile', video)
    next_req = wait(request)
    assert next_req['token'] != req['token']
    ready(req['token'], subtitle)
    assert request()['token'] == next_req['token']
    cmd('set', 'user-data/de-auto-subs-enabled', 'no')
    wait(lambda: not request() and prop('time-pos') != '')
    print('PASS: stop cancels promptly; old file response ignored; disabling releases pending load', flush=True)

    # Exercise the actual loopback HTTP transport with a real file, using the
    # torrent server's URL shape. No live torrent session or application touched.
    class RangeHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass
        def do_GET(self):
            size = Path(video).stat().st_size
            start, end = 0, size - 1
            header = self.headers.get('Range')
            if header and header.startswith('bytes='):
                a, b = header[6:].split('-', 1)
                start = int(a or '0')
                end = min(int(b) if b else end, end)
            self.send_response(206 if header else 200)
            self.send_header('Content-Length', str(end - start + 1))
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Type', 'video/mp4')
            if header:
                self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
            self.end_headers()
            try:
                with open(video, 'rb') as f:
                    f.seek(start)
                    remaining = end - start + 1
                    while remaining:
                        data = f.read(min(65536, remaining))
                        if not data:
                            break
                        self.wfile.write(data)
                        remaining -= len(data)
            except (BrokenPipeError, ConnectionResetError):
                pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), RangeHandler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        cmd('set', 'user-data/de-auto-subs-enabled', 'yes')
        url = f'http://127.0.0.1:{server.server_port}/t/' + 'a' * 40 + '/0/' + urllib.parse.quote(Path(video).name)
        cmd('loadfile', url)
        req = wait(request)
        assert req['path'] == url and req['fps'] > 0
        ready(req['token'], subtitle)
        wait(lambda: not request() and prop('time-pos') != '')
        assert prop('track-list/count') == '3' and prop('sid') not in ('', 'no')
        cmd('stop')
        print('PASS: real video through torrent-shaped HTTP range stream attaches subtitle before playback', flush=True)
    finally:
        server.shutdown()
        server.server_close()

    if '--deadline' in sys.argv:
        cmd('set', 'user-data/de-auto-subs-enabled', 'yes')
        cmd('loadfile', video)
        wait(request)
        start = time.monotonic()
        wait(lambda: not request() and prop('time-pos') != '', 44)
        assert time.monotonic() - start < 42
        print('PASS: frontend failure safety deadline resumes playback within 42 seconds', flush=True)
finally:
    lib.mpv_terminate_destroy(h)
