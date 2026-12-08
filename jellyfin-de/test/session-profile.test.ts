// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, test } from 'bun:test';
import { DEFAULT_PROFILE, DEAudioSessions, dePlaybackQuery, dePlaybackResult } from '../session-profile.mjs';
const profile = { enabled: true, dialogue: true, gainDb: 6, night: true };
const result = () => ({ MediaSources: [{ Id: 'source', DefaultAudioStreamIndex: 2, SupportsTranscoding: true, SupportsDirectPlay: true, SupportsDirectStream: true,
    TranscodingUrl: '/Videos/id/master.m3u8?api_key=metadata-fixture&PlaySessionId=session&SubtitleStreamIndex=4',
    MediaStreams: [{ Type: 'Audio', Index: 2, ChannelLayout: '5.1(side)' }] }] });

test('profiles are isolated by viewer and server/item identity', async () => {
    const sessions = new DEAudioSessions(), first = {}, second = {};
    await sessions.apply(first, 'server:item', profile, async () => {});
    expect(sessions.get(first, 'server:item')).toEqual(profile);
    expect(sessions.get(second, 'server:item')).toBe(DEFAULT_PROFILE);
    expect(sessions.get(first, 'other-server:item')).toBe(DEFAULT_PROFILE);
    expect(sessions.get(first, 'server:next-item')).toBe(DEFAULT_PROFILE);
    expect(Object.isFrozen(sessions.get(first, 'server:item'))).toBe(true);
});
test('failed restart rolls back the request profile', async () => {
    const sessions = new DEAudioSessions(), player = {};
    await expect(sessions.apply(player, 'item', profile, async () => { throw new Error('failed'); })).rejects.toThrow('failed');
    expect(sessions.get(player, 'item')).toBe(DEFAULT_PROFILE);
    await sessions.apply(player, 'item', profile, async () => {});
    await expect(sessions.apply(player, 'item', { ...profile, gainDb: 12 }, async () => { throw new Error('failed'); })).rejects.toThrow();
    expect(sessions.get(player, 'item').gainDb).toBe(6);
});
test('rejects overlapping profile changes instead of racing playback', async () => {
    const sessions = new DEAudioSessions(), player = {};
    let finish;
    const first = sessions.apply(player, 'item', profile, () => new Promise(resolve => { finish = resolve; }));
    await expect(sessions.apply(player, 'item', { ...profile, gainDb: 12 }, async () => {})).rejects.toThrow('already');
    finish(); await first;
    expect(sessions.get(player, 'item').gainDb).toBe(6);
});
test('on forces audio encoding without forcing video encoding', () => {
    const original = { EnableDirectPlay: true, EnableDirectStream: true, AllowVideoStreamCopy: true, SubtitleStreamIndex: 4, StartTimeTicks: 900000000 };
    const query = dePlaybackQuery(original, profile);
    expect(query.EnableDirectPlay).toBe(false);
    expect(query.EnableDirectStream).toBe(false);
    expect(query.AllowAudioStreamCopy).toBe(false);
    expect(query.AllowVideoStreamCopy).toBe(true);
    expect(query.SubtitleStreamIndex).toBe(4);
    expect(query.StartTimeTicks).toBe(original.StartTimeTicks);
    expect(original.EnableDirectPlay).toBe(true);
    expect(dePlaybackQuery(original, DEFAULT_PROFILE)).toBe(original);
});
test('stream URL carries validated profile and preserves subtitle/session parameters', () => {
    const original = result(), decorated = dePlaybackResult(original, profile, 2);
    const source = decorated.MediaSources[0];
    const query = new URL(source.TranscodingUrl, 'http://example.invalid').searchParams;
    expect(query.get('de-dialogue')).toBe('true'); expect(query.get('de-gain')).toBe('6'); expect(query.get('de-night')).toBe('true');
    expect(query.get('SubtitleStreamIndex')).toBe('4'); expect(query.get('PlaySessionId')).toBe('session');
    expect(source.SupportsDirectPlay).toBe(false); expect(source.SupportsDirectStream).toBe(false);
    expect(original.MediaSources[0].TranscodingUrl).not.toContain('de-gain');
    expect(dePlaybackResult(original, DEFAULT_PROFILE, 2)).toBe(original);
});
test('refuses missing, stereo and unavailable transcode sources', () => {
    expect(() => dePlaybackResult(result(), profile, 99)).toThrow('identified');
    const stereo = result(); stereo.MediaSources[0].MediaStreams[0].ChannelLayout = 'stereo';
    expect(() => dePlaybackResult(stereo, profile, 2)).toThrow('surround');
    const unavailable = result(); unavailable.MediaSources[0].SupportsTranscoding = false;
    expect(() => dePlaybackResult(unavailable, profile, 2)).toThrow('cannot');
    expect(() => dePlaybackResult({ MediaSources: [] }, profile, 2)).toThrow('No enhanced');
});
