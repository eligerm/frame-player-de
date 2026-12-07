import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { message } from '@tauri-apps/plugin-dialog';
import { command, getProperty } from 'tauri-plugin-libmpv-api';
import { withFileDialog } from '../chrome.svelte';
import { cancelAdvance } from '../endscreen.svelte';
import { flushPosition, forgetRecent } from '../history.svelte';
import { endCast } from '../cast/handback';
import { cast, session } from '../cast/state.svelte';
import { playback } from '../playback.svelte';
import { player } from '../player.svelte';
import { isLocalFile, parseTorrentUrl } from '../source';
import { showOsd } from '../osd.svelte';
import { beginMediaDeletion, playbackGeneration } from './media-guard';
import { setQuitHandler } from './quit-interceptor';
import { movieInFolder, shouldOfferCleanup, type CleanupSnapshot } from './cleanup-policy';

export const cleanup = $state({ enabled: true, busy: false });
const KEY = 'de.cleanup.enabled';
export function setCleanupEnabled(enabled: boolean) {
  cleanup.enabled = enabled;
  try { localStorage.setItem(KEY, String(enabled)); } catch { /* optional */ }
}
interface Row { path: string; info_hash: string | null }
interface Plan { snapshot: CleanupSnapshot; local: string | null; row: Row | null; variants: string[] }
let last: CleanupSnapshot | null = null;
let quitting = false;
let active: Promise<boolean> | null = null;
const asked = new Set<string>();
const snapshot = (): CleanupSnapshot | null => {
  const source = session.castSrcPath ?? player.filePath;
  return source ? { source, generation: playbackGeneration(), position: playback.position, duration: playback.duration, paused: playback.paused,
    prepared: session.preparedPath ? [session.preparedPath] : [] } : null;
};
async function planFor(s: CleanupSnapshot): Promise<Plan | null> {
  let local = isLocalFile(s.source) ? s.source : null;
  const ref = parseTorrentUrl(s.source);
  if (ref) local = (await invoke<{ path: string } | null>('torrent_local_path', ref))?.path ?? null;
  if (local) {
    const exists = await invoke<boolean[]>('paths_exist', { paths: [local] });
    if (!exists[0]) local = null;
  }
  const variantSource = local;
  if (local) local = await invoke<string>('de_canonical_media_path', { path: local });
  const rows = await invoke<Row[]>('torrent_list');
  const row = local ? rows.find(r => movieInFolder(local!, r.path)) ?? null : null;
  const variants = await invoke<string[]>('de_media_variants', { source: variantSource ?? '', known: s.prepared });
  if (!local && !variants.length) return null;
  return { snapshot: s, local, row, variants };
}
async function retain(plan: Plan) {
  if (plan.variants.length) await invoke('de_retain_variants', { paths: plan.variants });
}
function assertSameSource(plan: Plan) {
  const now = snapshot();
  if (playbackGeneration() !== plan.snapshot.generation || (now && now.source !== plan.snapshot.source)) throw new Error('The playing file changed. Cleanup cancelled.');
}
async function assertIdle(generation: number) {
  const check = () => {
    if (playbackGeneration() !== generation || snapshot() || cast.active) throw new Error('Playback started. Cleanup cancelled.');
  };
  check();
  // The native player can be opening a file before its mirrored path arrives.
  if (await getProperty('idle-active', 'flag') !== true) throw new Error('The player is not idle. Files kept.');
  check();
}
async function remove(plan: Plan) {
  const release = beginMediaDeletion();
  try {
    assertSameSource(plan);
    cancelAdvance();
    // Only an explicit Delete stops playback. Validate again after every wait.
    if (cast.active) await endCast({ osd: 'Clearing selected media', resumeLocal: false, requireDisconnect: true });
    assertSameSource(plan);
    await command('stop');
    for (let n = 0; n < 60; n++) {
      assertSameSource(plan);
      // A failed query is not evidence that the player released the file.
      const idle = await getProperty('idle-active', 'flag');
      assertSameSource(plan);
      if (idle === true) break;
      if (n === 59) throw new Error('The player is still using a file. Cleanup cancelled.');
      await new Promise(r => setTimeout(r, 50));
    }
    assertSameSource(plan);
    if (plan.local && plan.row) {
      await invoke('torrent_forget_exact', { path: plan.row.path, file: plan.local });
    } else if (plan.local) {
      await invoke('trash_file', { path: plan.local });
    }
    assertSameSource(plan);
    const exists = await invoke<boolean[]>('paths_exist', { paths: plan.variants });
    assertSameSource(plan);
    const remaining = plan.variants.filter((_, i) => exists[i]);
    if (remaining.length) await invoke('de_delete_variants', { paths: remaining });
    forgetRecent(plan.snapshot.source);
    showOsd('Selected movie and cached TV mixes cleared.');
  } finally { release(); }
}
async function reportCleanupFailure(e: unknown) {
  // Native OSD is invisible on an idle start screen; keep failures reviewable.
  showOsd('Cleanup could not finish; the app remains open.', { sub: String(e) });
  await withFileDialog(() => message(`Cleanup was cancelled. The app remains open.\n\n${String(e)}`, {
    title: 'Frame Player: DE — Cleanup cancelled', kind: 'error',
  }));
}
async function offer(s: CleanupSnapshot, quit: boolean): Promise<boolean> {
  cleanup.busy = true;
  try {
    const plan = await planFor(s);
    if (!plan) return quit ? await offerIdleCaches() : true;
    const sourceText = plan.local ? plan.row
      ? `Downloaded movie: ${plan.local}\nDelete files permanently removes this movie. Other episodes are kept.`
      : `Local movie: ${plan.local}\nDelete files moves this original movie to Trash.` : 'No local movie file.';
    const mixText = `${plan.variants.length} cached TV mix${plan.variants.length === 1 ? '' : 'es'}${plan.variants.length ? '\n' + plan.variants.slice(0, 5).map(p => p.split(/[\\/]/).pop()).join('\n') : ''}${plan.variants.length > 5 ? '\n…and ' + (plan.variants.length - 5) + ' more mixes for this movie.' : ''}`;
    const answer = await withFileDialog(() => message(`${quit ? 'Before quitting' : 'Playback is paused past 90%'}: retain these files for future viewing?\n\n${sourceText}\n\n${mixText}\n\nRetain keeps the movie and TV mixes for reuse. Delete removes the listed cache copies too.`, {
      title: 'Frame Player: DE — Media cleanup', kind: 'warning',
      // First/default is safe. Escape/closing is Cancel, never Delete.
      buttons: { yes: 'Retain files', no: 'Delete files', cancel: quit ? 'Cancel quit' : 'Cancel' },
    }));
    if (answer === 'Delete files') { await remove(plan); return true; }
    if (answer === 'Retain files') { await retain(plan); return true; }
    return false;
  } catch (e) {
    await reportCleanupFailure(e);
    return false;
  } finally { cleanup.busy = false; }
}
async function offerIdleCaches(): Promise<boolean> {
  const generation = playbackGeneration();
  cleanup.busy = true;
  try {
    const rows = await invoke<Row[]>('torrent_list');
    const variants = await invoke<string[]>('de_cached_variants');
    if (!rows.length && !variants.length) return true;
    const folders = rows.map(r => r.path).join('\n');
    const mixes = variants.join('\n');
    const answer = await withFileDialog(() => message(`Before quitting: retain your cached media?\n\n${rows.length} managed download folder(s):\n${folders}\n\n${variants.length} cached full-movie TV mix(es):\n${mixes}\n\nRetain keeps these for future viewing. Delete cached files permanently removes ALL listed download folders, including unwatched episodes, and these TV mixes. Desktop originals, settings and your API key are kept.`, {
      title: 'Frame Player: DE — Cached media', kind: 'warning',
      buttons: { yes: 'Retain files', no: 'Delete cached files', cancel: 'Cancel quit' },
    }));
    if (answer === 'Retain files') {
      if (variants.length) await invoke('de_retain_variants', { paths: variants });
      await assertIdle(generation);
      return true;
    }
    if (answer !== 'Delete cached files') return false;
    const release = beginMediaDeletion();
    try {
      await assertIdle(generation);
      for (const row of rows) {
        await assertIdle(generation);
        await invoke('torrent_forget', { path: row.path });
      }
      await assertIdle(generation);
      const exists = await invoke<boolean[]>('paths_exist', { paths: variants });
      await assertIdle(generation);
      const remaining = variants.filter((_, i) => exists[i]);
      if (remaining.length) await invoke('de_delete_variants', { paths: remaining });
    } finally { release(); }
    return true;
  } catch (e) {
    await reportCleanupFailure(e);
    return false;
  } finally { cleanup.busy = false; }
}

async function requestQuit() {
  if (quitting) return;
  quitting = true;
  try {
    // Resolve an existing pause prompt first; quitting has its own cancellable decision.
    if (active) { if (!await active) return; active = null; }
    const s = snapshot() ?? last;
    if (cleanup.enabled && s) {
      active = offer(s, true);
      if (!await active) return;
    } else if (cleanup.enabled) {
      active = offerIdleCaches();
      if (!await active) return;
    }
    if (s && playbackGeneration() !== s.generation) return;
    flushPosition();
    await invoke('de_finish_quit');
  } finally { active = null; quitting = false; }
}
export async function initCleanup(): Promise<() => void> {
  last = null; asked.clear();
  try { cleanup.enabled = localStorage.getItem(KEY) !== 'false'; } catch { /* default */ }
  const unlisten = await listen('de://request-quit', () => { void requestQuit(); });
  setQuitHandler(requestQuit);
  await invoke('de_cleanup_ready');
  const timer = setInterval(() => {
    const s = snapshot();
    if (s) last = s;
    if (!s || !cleanup.enabled || active || quitting || asked.has(s.source) || !shouldOfferCleanup(s)) return;
    asked.add(s.source);
    active = offer(s, false);
    void active.finally(() => { active = null; });
  }, 1000);
  return () => { clearInterval(timer); unlisten(); setQuitHandler(null); };
}
