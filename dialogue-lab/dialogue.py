#!/usr/bin/env python3
"""Isolated surround-to-stereo dialogue preparation prototype. No player control."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys

# Explicit layouts only: never guess a center channel from a channel count.
LAYOUTS = {
    '3.0': ('FL', 'FR', 'FC'),
    '3.1': ('FL', 'FR', 'FC', 'LFE'),
    '5.0': ('FL', 'FR', 'FC', 'BL', 'BR'),
    '5.0(side)': ('FL', 'FR', 'FC', 'SL', 'SR'),
    '5.1': ('FL', 'FR', 'FC', 'LFE', 'BL', 'BR'),
    '5.1(side)': ('FL', 'FR', 'FC', 'LFE', 'SL', 'SR'),
    '7.1': ('FL', 'FR', 'FC', 'LFE', 'BL', 'BR', 'SL', 'SR'),
}

def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(path)
    ]))['streams']

def audio_filter(layout, boost):
    if layout not in LAYOUTS:
        raise ValueError('Unsupported layout or no discrete center channel: ' + str(layout))
    if not math.isfinite(boost) or not 0 <= boost <= 12:
        raise ValueError('Center boost must be between 0 and 12 dB')
    channels = LAYOUTS[layout]
    center = math.sqrt(0.5) * 10 ** (boost / 20)
    left = f'FL+{center:.10f}*FC'
    right = f'FR+{center:.10f}*FC'
    for channel in ('BL', 'SL'):
        if channel in channels:
            left += f'+0.7071067812*{channel}'
    for channel in ('BR', 'SR'):
        if channel in channels:
            right += f'+0.7071067812*{channel}'
    # No automatic matrix normalization: FL/FR contributions remain unity.
    # Linked peak limiter may lower BOTH outputs only when the mix overloads.
    return f'pan=stereo|FL={left}|FR={right},alimiter=limit=0.95:level=false:latency=true'

def prepare(source, output, stream, boost):
    source, output = Path(source).resolve(), Path(output).resolve()
    if source == output or output.exists():
        raise ValueError('Output must be a new file; originals are never overwritten')
    if output.suffix.lower() != '.mkv':
        raise ValueError('Use an .mkv output to preserve the original video codec')
    streams = probe(source)
    audio = [s for s in streams if s['codec_type'] == 'audio']
    if stream < 0 or stream >= len(audio):
        raise ValueError('Audio track index is out of range')
    selected = audio[stream]
    filt = audio_filter(selected.get('channel_layout'), boost)
    cmd = ['ffmpeg', '-n', '-hide_banner', '-i', str(source),
           '-map', '0:v:0', '-map', f'0:{selected["index"]}', '-map', '0:s?',
           '-map_metadata', '0', '-map_chapters', '0', '-c:v', 'copy',
           '-c:s', 'copy', '-c:a', 'aac', '-b:a', '320k', '-af', filt,
           '-metadata:s:a:0', f'title=Dialogue stereo (+{boost:g} dB center)', str(output)]
    try:
        subprocess.run(cmd, check=True)
        result = probe(output)
        out_audio = next(s for s in result if s['codec_type'] == 'audio')
        assert out_audio['channels'] == 2, 'Output did not become stereo'
        original_video = next(s for s in streams if s['codec_type'] == 'video')
        out_video = next(s for s in result if s['codec_type'] == 'video')
        assert original_video['codec_name'] == out_video['codec_name'], 'Video codec changed'
    except BaseException:
        # Keep any partial file for inspection; never delete user files.
        print('Preparation failed; any partial output should not be used.', file=sys.stderr)
        raise
    print(f'Created and probed: {output}')

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('--inspect', action='store_true', help='List audio tracks without writing')
    p.add_argument('--audio-track', type=int, default=0, help='Zero-based audio track index')
    p.add_argument('--boost', type=float, default=6, help='Center boost in dB, 0 to 12')
    p.add_argument('--output', type=Path)
    a = p.parse_args()
    if a.inspect:
        tracks = [s for s in probe(a.source) if s['codec_type'] == 'audio']
        for i, s in enumerate(tracks):
            layout = s.get('channel_layout', 'unknown')
            print(json.dumps(dict(track=i, codec=s['codec_name'], layout=layout,
                                  eligible=layout in LAYOUTS, tags=s.get('tags', {}))))
    elif not a.output:
        p.error('--output is required unless using --inspect')
    else:
        prepare(a.source, a.output, a.audio_track, a.boost)

if __name__ == '__main__':
    try:
        main()
    except (ValueError, subprocess.CalledProcessError) as e:
        sys.exit(str(e))
