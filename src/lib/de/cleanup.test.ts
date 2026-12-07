import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ invoke: vi.fn(), command: vi.fn(), property: vi.fn(), message: vi.fn(), listener: null as null | (() => void),
  player: { filePath: '', timePos: 0 }, playback: { position: 95, duration: 100, paused: true },
  cast: { active: false }, session: { castSrcPath: null, preparedPath: '/cache/cast/mix.mkv' }, end: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: m.invoke }));
vi.mock('@tauri-apps/api/event', () => ({ listen: async (_: string, cb: () => void) => { m.listener = cb; return () => {}; } }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ message: m.message }));
vi.mock('tauri-plugin-libmpv-api', () => ({ command: m.command, getProperty: m.property }));
vi.mock('../chrome.svelte', () => ({ withFileDialog: (fn: () => unknown) => fn() }));
vi.mock('../endscreen.svelte', () => ({ cancelAdvance: vi.fn() }));
vi.mock('../history.svelte', () => ({ flushPosition: vi.fn(), forgetRecent: vi.fn() }));
vi.mock('../cast/handback', () => ({ endCast: m.end }));
vi.mock('../cast/state.svelte', () => ({ cast: m.cast, session: m.session }));
vi.mock('../playback.svelte', () => ({ playback: m.playback }));
vi.mock('../player.svelte', () => ({ player: m.player }));
vi.mock('../source', () => ({ isLocalFile: (p: string) => p.startsWith('/'), parseTorrentUrl: () => null }));
vi.mock('../osd.svelte', () => ({ showOsd: vi.fn() }));
import { beginPlaybackTransition } from './media-guard';
import { cancelAdvance } from '../endscreen.svelte';
import { initCleanup } from './cleanup.svelte';
import { shouldOfferCleanup, movieInFolder } from './cleanup-policy';
let teardown: (() => void) | undefined;
let seq = 0;
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear();
  m.player.filePath = `/movies/movie-${++seq}.mkv`; m.playback.position = 95; m.playback.duration = 100; m.playback.paused = true; m.cast.active = false; m.session.preparedPath = '/cache/cast/mix.mkv';
  m.message.mockResolvedValue('Retain files'); m.property.mockResolvedValue(true); m.command.mockResolvedValue(null); m.end.mockResolvedValue(null);
  m.invoke.mockImplementation(async (name: string, args?: { path: string }) => {
    if (name === 'de_canonical_media_path') return args?.path;
    if (name === 'torrent_list') return [];
    if (name === 'de_cached_variants') return ['/cache/cast/mix.mkv'];
    if (name === 'de_media_variants') return ['/cache/cast/mix.mkv'];
    if (name === 'paths_exist') return [true];
    return null;
  });
});
afterEach(() => { teardown?.(); vi.useRealTimers(); });
it('requires paused playback at or above 90%, with a known duration', () => {
  const s = { source: '/movie', position: 90, duration: 100, paused: true, prepared: [] };
  expect(shouldOfferCleanup(s)).toBe(true);
  expect(shouldOfferCleanup({ ...s, position: 89.9 })).toBe(false);
  expect(shouldOfferCleanup({ ...s, paused: false })).toBe(false);
  expect(shouldOfferCleanup({ ...s, duration: 0 })).toBe(false);
  expect(shouldOfferCleanup({ ...s, position: NaN })).toBe(false);
  expect(movieInFolder('/cache2/movie', '/cache')).toBe(false);
});
it('retains and pins TV mixes without stopping playback or deleting anything, and asks once', async () => {
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(4000);
  expect(m.message).toHaveBeenCalledTimes(1);
  expect(m.invoke).toHaveBeenCalledWith('de_retain_variants', { paths: ['/cache/cast/mix.mkv'] });
  expect(m.command).not.toHaveBeenCalled(); expect(m.end).not.toHaveBeenCalled();
  expect(m.invoke.mock.calls.some(([name]) => /delete|trash|forget/.test(name))).toBe(false);
});
it('does not prompt while the actual transport is playing or before 90%', async () => {
  m.playback.paused = false; teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  m.playback.paused = true; m.playback.position = 50; await vi.advanceTimersByTimeAsync(1000);
  expect(m.message).not.toHaveBeenCalled();
});
it('cancel quit leaves the app and all files alone', async () => {
  m.message.mockResolvedValue('Cancel quit'); teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.invoke.mock.calls.some(([name]) => name === 'de_finish_quit')).toBe(false);
  expect(m.command).not.toHaveBeenCalled();
});
it('retains mixes before allowing a normal quit', async () => {
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  const names = m.invoke.mock.calls.map(([name]) => name);
  expect(names.indexOf('de_retain_variants')).toBeLessThan(names.indexOf('de_finish_quit'));
  expect(names).toContain('de_finish_quit');
});
it('only an explicit Delete stops playback and removes the movie plus TV mixes', async () => {
  m.message.mockResolvedValue('Delete files'); m.cast.active = true;
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(m.end).toHaveBeenCalledTimes(1);
  expect(m.command).toHaveBeenCalledWith('stop');
  expect(m.invoke).toHaveBeenCalledWith('trash_file', { path: m.player.filePath });
  expect(m.invoke).toHaveBeenCalledWith('de_delete_variants', { paths: ['/cache/cast/mix.mkv'] });
  expect(m.invoke.mock.invocationCallOrder[m.invoke.mock.calls.findIndex(([n]) => n === 'trash_file')]).toBeGreaterThan(m.command.mock.invocationCallOrder[0]);
});
it('a changed movie cancels a stale destructive decision', async () => {
  m.message.mockImplementation(async () => { m.player.filePath = '/other/movie.mkv'; return 'Delete files'; });
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(m.command).not.toHaveBeenCalled();
  expect(m.invoke.mock.calls.some(([name]) => /delete|trash|forget/.test(name))).toBe(false);
});
it('a failed cache lookup cannot close the app or delete files', async () => {
  m.invoke.mockImplementation(async (name: string) => { if (name === 'torrent_list') throw new Error('unavailable'); });
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.invoke.mock.calls.some(([name]) => name === 'de_finish_quit')).toBe(false);
  expect(m.command).not.toHaveBeenCalled();
});

it('quitting with no movie open still offers cached TV mixes and retains them', async () => {
  m.player.filePath = ''; m.session.preparedPath = null as unknown as string;
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.message.mock.calls[0][0]).toContain('retain your cached media');
  expect(m.invoke).toHaveBeenCalledWith('de_retain_variants', { paths: ['/cache/cast/mix.mkv'] });
  expect(m.invoke.mock.calls.some(([name]) => name === 'de_finish_quit')).toBe(true);
  expect(m.command).not.toHaveBeenCalled();
});

it('revalidates after TV disconnect before issuing Stop', async () => {
  m.message.mockResolvedValue('Delete files'); m.cast.active = true;
  m.end.mockImplementation(async () => { m.player.filePath = '/movies/new.mkv'; });
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(m.command).not.toHaveBeenCalled();
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget/.test(n))).toBe(false);
});
it('fails closed when player release cannot be queried', async () => {
  m.message.mockResolvedValue('Delete files'); m.property.mockRejectedValue(new Error('mpv unavailable'));
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget/.test(n))).toBe(false);
});
it('rechecks playback between each idle bulk deletion', async () => {
  m.player.filePath = ''; m.session.preparedPath = null as unknown as string;
  m.message.mockResolvedValue('Delete cached files');
  const base = m.invoke.getMockImplementation()!;
  m.invoke.mockImplementation(async (n: string, args: unknown) => {
    if (n === 'torrent_list') return [{ path: '/cache/A', info_hash: null }, { path: '/cache/B', info_hash: null }];
    if (n === 'torrent_forget') { m.player.filePath = '/cache/B/new.mkv'; return 0; }
    return base(n, args);
  });
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.invoke.mock.calls.filter(([n]) => n === 'torrent_forget')).toHaveLength(1);
  expect(m.invoke).not.toHaveBeenCalledWith('de_finish_quit');
});
it('blocks new playback transitions for the complete committed deletion', async () => {
  m.message.mockResolvedValue('Delete files');
  const base = m.invoke.getMockImplementation()!;
  m.invoke.mockImplementation(async (n: string, args: unknown) => {
    if (n === 'trash_file' || n === 'de_delete_variants') expect(beginPlaybackTransition()).toBeNull();
    return base(n, args);
  });
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  const next = beginPlaybackTransition(); expect(next).not.toBeNull(); next?.();
});
it('existing asynchronous opens prevent cleanup without stopping or deleting', async () => {
  const release = beginPlaybackTransition()!;
  try {
    m.message.mockResolvedValue('Delete files'); teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
    expect(m.command).not.toHaveBeenCalled();
    expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget/.test(n))).toBe(false);
  } finally { release(); }
});
it('Retain and Cancel preserve automatic playlist advance', async () => {
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(cancelAdvance).not.toHaveBeenCalled();
  teardown(); m.message.mockResolvedValue('Cancel');
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(cancelAdvance).not.toHaveBeenCalled();
});
it('falls back to the idle inventory when the previous source no longer exists', async () => {
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  m.player.filePath = '';
  const base = m.invoke.getMockImplementation()!;
  m.invoke.mockImplementation(async (n: string, args: unknown) => {
    if (n === 'paths_exist') return [false];
    if (n === 'de_media_variants') return [];
    return base(n, args);
  });
  m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.message.mock.calls.at(-1)?.[0]).toContain('retain your cached media');
});

it('invalidates a decision when the same path was reopened', async () => {
  m.message.mockImplementation(async () => { beginPlaybackTransition()?.(); return 'Delete files'; });
  teardown = await initCleanup(); await vi.advanceTimersByTimeAsync(1000);
  expect(m.command).not.toHaveBeenCalled();
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget/.test(n))).toBe(false);
});
it('a failed TV disconnect prevents Stop, deletion and quit', async () => {
  m.cast.active = true; m.message.mockResolvedValue('Delete files'); m.end.mockRejectedValue(new Error('TV unavailable'));
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.command).not.toHaveBeenCalled();
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget|finish_quit/.test(n))).toBe(false);
});

it('idle cleanup rejects a native opening even before its mirrored source arrives', async () => {
  m.player.filePath = ''; m.session.preparedPath = null as unknown as string;
  m.message.mockResolvedValue('Delete cached files'); m.property.mockResolvedValue(false);
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget|finish_quit/.test(n))).toBe(false);
});
it('idle cleanup invalidates an open attempt even if its source mirror remains empty', async () => {
  m.player.filePath = ''; m.session.preparedPath = null as unknown as string;
  m.message.mockImplementation(async () => { beginPlaybackTransition()?.(); return 'Delete cached files'; });
  teardown = await initCleanup(); m.listener?.(); await vi.advanceTimersByTimeAsync(0);
  expect(m.invoke.mock.calls.some(([n]) => /delete|trash|forget|finish_quit/.test(n))).toBe(false);
});
