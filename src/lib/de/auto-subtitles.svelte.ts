import { invoke } from '@tauri-apps/api/core';
import { join, resourceDir } from '@tauri-apps/api/path';
import { command, getProperty } from 'tauri-plugin-libmpv-api';
import { isPrivatePath, rememberDownloadedSub } from '../history.svelte';
import { locale } from '../i18n.svelte';
import { openSubtitlesLanguages, parseLangList } from '../languages';
import { isLocalFile, parseTorrentUrl } from '../source';
import { showOsd } from '../osd.svelte';
import type { SubHit } from '../subs.svelte';
import { torrent as torrentState } from '../torrent/state.svelte';
import { torrentSubtitles } from '../torrent/files';
import { bestSubtitle, subtitleIdentity } from './subtitle-match';

export const autoSubtitles = $state({ enabled: true, status: '' });
let initialized = false;
const KEY = 'de.autoSubtitles.enabled';
export async function setAutoSubtitles(enabled: boolean) {
  autoSubtitles.enabled = enabled;
  try { localStorage.setItem(KEY, String(enabled)); } catch { /* preference only */ }
  if (initialized) await command('set', ['user-data/de-auto-subs-enabled', enabled ? 'yes' : 'no']);
}
interface Request { token: string; path: string; fps: number }

/** Small boot seam; all DE matching and orchestration stays out of upstream playback. */
export async function initAutoSubtitles(): Promise<() => void> {
  try { autoSubtitles.enabled = localStorage.getItem(KEY) !== 'false'; } catch { /* default */ }
  await command('load-script', [await join(await resourceDir(), 'lua', 'de_autosubs.lua')]);
  // load-script returns before Lua has necessarily registered its hook.
  for (let n = 0; n < 50; n++) {
    if (await getProperty('user-data/de-auto-subs-ready', 'string').catch(() => '') === 'true') break;
    if (n === 49) throw new Error('DE subtitle hook did not initialize');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  initialized = true;
  await setAutoSubtitles(autoSubtitles.enabled);
  let stopped = false;
  let polling = false;
  let lastToken = '';
  const current = async (request: Request) => {
    if (stopped || !autoSubtitles.enabled) return false;
    const raw = await getProperty('user-data/de-auto-subs-request', 'string');
    try { return JSON.parse(String(raw)).token === request.token; } catch { return false; }
  };
  async function resolve(request: Request) {
    let subtitle = '';
    // Leave margin before Lua's 40-second fail-open deadline. Do not start a
    // 15-second provider download once too little time remains to use it.
    const deadline = Date.now() + 38000;
    try {
      let local: string | null = isLocalFile(request.path) ? request.path : null;
      const torrent = parseTorrentUrl(request.path);
      if (!local && !torrent) return;
      if (isPrivatePath(local ?? request.path)) return;
      if (torrent) {
        const info = torrentState.info;
        const video = info?.info_hash === torrent.infoHash ? info.files.find(f => f.index === torrent.index) : null;
        if (info && video && torrentSubtitles(info, video.path).length) return;
        const disk = await invoke<{ path: string; complete: boolean } | null>('torrent_local_path', torrent);
        if (disk && isPrivatePath(disk.path)) return;
        if (disk?.complete) local = disk.path;
      }
      const source = subtitleIdentity(request.path);
      const prefs = parseLangList(String(await getProperty('slang', 'string') ?? ''));
      const languages = [...new Set((prefs.length ? prefs : [locale()]).map(openSubtitlesLanguages))];
      // Torrent hashes are immutable content identities. Local paths are not.
      const identity = torrent ? torrent.infoHash + ':' + torrent.index
        : request.path + ':' + await invoke<string>('de_media_fingerprint', { path: local });
      const cacheKey = `v2:${identity}|${languages.join(',')}`;
      let cache: Record<string, string> = {};
      try {
        const saved = JSON.parse(localStorage.getItem('de.autoSubtitles.cache') ?? '{}');
        if (saved && typeof saved === 'object' && !Array.isArray(saved)) cache = saved;
      } catch { /* empty */ }
      if (!await current(request)) return;
      if (typeof cache[cacheKey] === 'string') {
        const exists = await invoke<boolean[]>('paths_exist', { paths: [cache[cacheKey]] });
        if (exists[0]) { subtitle = cache[cacheKey]; autoSubtitles.status = 'Subtitles ready.'; return; }
      }
      autoSubtitles.status = 'Finding matching subtitles…';
      showOsd(autoSubtitles.status);
      const result = await invoke<{ items: SubHit[] }>('subs_search', {
        path: local, query: source.title || null, languages: languages.join(','),
        season: source.season, episode: source.episode,
      });
      const hit = bestSubtitle(result.items, source, languages, request.fps || null);
      if (!hit || Date.now() + 16000 > deadline || !await current(request)) { autoSubtitles.status = 'No confident subtitle match.'; return; }
      autoSubtitles.status = 'Downloading subtitles…';
      const downloaded = await invoke<{ path: string }>('subs_download', {
        // Automatic downloads live in the central subtitle cache; manual Save keeps upstream behavior.
        fileId: hit.file_id, videoPath: null, language: hit.language,
      });
      rememberDownloadedSub(downloaded.path);
      try {
        cache[cacheKey] = downloaded.path;
        localStorage.setItem('de.autoSubtitles.cache', JSON.stringify(Object.fromEntries(Object.entries(cache).slice(-200))));
      } catch { /* downloaded subtitle remains usable */ }
      if (await current(request)) { subtitle = downloaded.path; autoSubtitles.status = 'Subtitles ready.'; }
    } catch {
      autoSubtitles.status = 'Automatic subtitles unavailable; continuing playback.';
    } finally {
      // Lua validates the token and checks for tracks again. A late response
      // can never attach subtitles to the next file or release its loading hook.
      if (!stopped) await command('script-message-to', ['de_autosubs', 'ready', request.token, subtitle]).catch(() => {});
    }
  }
  const timer = setInterval(() => {
    if (polling || stopped) return;
    polling = true;
    void getProperty('user-data/de-auto-subs-request', 'string').then(raw => {
      if (!raw || stopped) return;
      try {
        const req = JSON.parse(String(raw)) as Request;
        if (!req.token || req.token === lastToken || !req.path) return;
        lastToken = req.token;
        void resolve(req);
      } catch { /* no pending request */ }
    }).catch(() => {}).finally(() => { polling = false; });
  }, 200);
  return () => { stopped = true; initialized = false; clearInterval(timer); };
}
