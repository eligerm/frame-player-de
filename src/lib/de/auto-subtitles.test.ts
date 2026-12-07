import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(), command: vi.fn(), getProperty: vi.fn(), isPrivate: vi.fn(), remember: vi.fn(), osd: vi.fn(), torrent: { info: null as null | { info_hash: string; files: { index: number; path: string }[] } }, existingSubs: vi.fn(),
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke: mocks.invoke }));
vi.mock('@tauri-apps/api/path', () => ({ resourceDir: async () => '/resources', join: async (...s: string[]) => s.join('/') }));
vi.mock('tauri-plugin-libmpv-api', () => ({ command: mocks.command, getProperty: mocks.getProperty }));
vi.mock('../history.svelte', () => ({ isPrivatePath: mocks.isPrivate, rememberDownloadedSub: mocks.remember }));
vi.mock('../osd.svelte', () => ({ showOsd: mocks.osd }));
vi.mock('../torrent/state.svelte', () => ({ torrent: mocks.torrent }));
vi.mock('../torrent/files', () => ({ torrentSubtitles: mocks.existingSubs }));
vi.mock('../source', () => ({
  isLocalFile: (s: string) => s.startsWith('/'),
  parseTorrentUrl: (s: string) => s.startsWith('http://127.0.0.1:') ? { infoHash: 'a'.repeat(40), index: 1 } : null,
}));
import { autoSubtitles, initAutoSubtitles, setAutoSubtitles } from './auto-subtitles.svelte';
const movie = '/Begin.Again.2013.1080p.BluRay.x264.YIFY.mp4';
const hit = { file_id: 123, language: 'en', movie: '2013 - Begin Again', year: 2013, episode: null, season: null, release: 'Begin Again 2013 YIFY', fps: 23.976, hash_match: true, downloads: 10 };
let pending = '';
let cleanup: (() => void) | undefined;
const start = async (path = movie) => {
  cleanup = await initAutoSubtitles();
  pending = JSON.stringify({ token: '1', path, fps: 23.976 });
  await vi.advanceTimersByTimeAsync(220);
};
const calls = (name: string) => mocks.invoke.mock.calls.filter(([cmd]) => cmd === name);
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear(); pending = '';
  mocks.torrent.info = null; mocks.existingSubs.mockReturnValue([]);
  mocks.isPrivate.mockReturnValue(false);
  mocks.getProperty.mockImplementation(async (name: string) => name.endsWith('-ready') ? 'true' : name === 'slang' ? 'eng' : pending);
  mocks.command.mockResolvedValue(null);
  mocks.invoke.mockImplementation(async (name: string) => {
    if (name === 'de_media_fingerprint') return 'inode:100:1';
    if (name === 'subs_search') return { items: [hit] };
    if (name === 'subs_download') return { path: '/cache/sub.srt' };
    if (name === 'paths_exist') return [true];
    if (name === 'torrent_local_path') return null;
    throw new Error('Unexpected command ' + name);
  });
});
afterEach(() => { cleanup?.(); cleanup = undefined; vi.useRealTimers(); });
describe('DE automatic subtitle orchestration', () => {
  it('searches preferred language, downloads once, then replies with this load token', async () => {
    await start();
    expect(calls('subs_search')[0][1]).toMatchObject({ path: movie, languages: 'en', query: 'Begin Again' });
    expect(calls('subs_download')).toHaveLength(1);
    expect(mocks.command).toHaveBeenCalledWith('script-message-to', ['de_autosubs', 'ready', '1', '/cache/sub.srt']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls('subs_download')).toHaveLength(1);
  });
  it('skips private media and unrelated network URLs', async () => {
    mocks.isPrivate.mockReturnValue(true);
    await start();
    expect(calls('subs_search')).toHaveLength(0);
    cleanup?.(); pending = '';
    mocks.isPrivate.mockReturnValue(false);
    await start('https://example.com/movie.mp4');
    expect(calls('subs_search')).toHaveLength(0);
  });
  it('continues on search failure without downloading', async () => {
    mocks.invoke.mockRejectedValue(new Error('Service unavailable'));
    await start();
    expect(calls('subs_download')).toHaveLength(0);
    expect(mocks.command).toHaveBeenCalledWith('script-message-to', ['de_autosubs', 'ready', '1', '']);
  });
  it('does not spend download allowance after a load was cancelled', async () => {
    mocks.invoke.mockImplementation(async () => { pending = ''; return { items: [hit] }; });
    await start();
    expect(calls('subs_download')).toHaveLength(0);
  });
  it('never attaches a late download to another file', async () => {
    mocks.invoke.mockImplementation(async (name: string) => {
      if (name === 'de_media_fingerprint') return 'inode:100:1';
    if (name === 'subs_search') return { items: [hit] };
      if (name === 'subs_download') { pending = JSON.stringify({ token: '2', path: '/other.mp4' }); return { path: '/cache/sub.srt' }; }
    });
    await start();
    expect(mocks.command).toHaveBeenCalledWith('script-message-to', ['de_autosubs', 'ready', '1', '']);
  });
  it('reuses a successful download for a torrent with a changed server port', async () => {
    await start('http://127.0.0.1:100/t/hash/1/Begin.Again.2013.mp4');
    expect(calls('subs_search')[0][1]).toMatchObject({ path: null });
    cleanup?.(); pending = '';
    await start('http://127.0.0.1:200/t/hash/1/Begin.Again.2013.mp4');
    expect(calls('subs_search')).toHaveLength(1);
    expect(calls('subs_download')).toHaveLength(1);
  });
  it('hashes only completed torrents', async () => {
    const base = mocks.invoke.getMockImplementation()!;
    mocks.invoke.mockImplementation(async (name: string, args: unknown) => name === 'torrent_local_path' ? { path: movie, complete: true } : base(name, args));
    await start('http://127.0.0.1:100/t/hash/1/Begin.Again.2013.mp4');
    expect(calls('subs_search')[0][1]).toMatchObject({ path: movie });
  });
  it('honors the disabled setting and recovers from malformed cache data', async () => {
    localStorage.setItem('de.autoSubtitles.cache', 'null');
    localStorage.setItem('de.autoSubtitles.enabled', 'false');
    await start();
    expect(calls('subs_search')).toHaveLength(0);
    expect(autoSubtitles.enabled).toBe(false);
    await setAutoSubtitles(true);
    pending = JSON.stringify({ token: '2', path: movie, fps: 23.976 });
    await vi.advanceTimersByTimeAsync(220);
    expect(calls('subs_download')).toHaveLength(1);
  });
  it('re-matches a changed local file at the same path but reuses an unchanged file', async () => {
    const base = mocks.invoke.getMockImplementation()!;
    let fingerprint = 'inode:100:1';
    mocks.invoke.mockImplementation(async (name: string, args: unknown) => name === 'de_media_fingerprint' ? fingerprint : base(name, args));
    await start(); cleanup?.(); pending = '';
    await start();
    expect(calls('subs_search')).toHaveLength(1);
    cleanup?.(); pending = ''; fingerprint = 'inode:200:2';
    await start();
    expect(calls('subs_search')).toHaveLength(2);
    expect(calls('subs_download')).toHaveLength(2);
  });

  it('does not spend download quota once the playback deadline is too close', async () => {
    const base = mocks.invoke.getMockImplementation()!;
    mocks.invoke.mockImplementation(async (name: string, args: unknown) => {
      if (name === 'subs_search') { vi.setSystemTime(Date.now() + 25000); return { items: [hit] }; }
      return base(name, args);
    });
    await start();
    expect(calls('subs_download')).toHaveLength(0);
    expect(mocks.command).toHaveBeenCalledWith('script-message-to', ['de_autosubs', 'ready', '1', '']);
  });

  it("uses a torrent release's own sidecar subtitles before spending API quota", async () => {
    mocks.torrent.info = { info_hash: 'a'.repeat(40), files: [{ index: 1, path: 'Begin.Again.2013.mp4' }] };
    mocks.existingSubs.mockReturnValue([{ url: 'http://127.0.0.1:100/subtitle.srt' }]);
    await start('http://127.0.0.1:100/t/hash/1/Begin.Again.2013.mp4');
    expect(calls('subs_search')).toHaveLength(0);
    expect(calls('subs_download')).toHaveLength(0);
    expect(mocks.command).toHaveBeenCalledWith('script-message-to', ['de_autosubs', 'ready', '1', '']);
  });

});
