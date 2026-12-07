import { invoke } from '@tauri-apps/api/core';
import { player } from '../player.svelte';
import { session } from '../cast/state.svelte';
import { isLocalFile } from '../source';
export interface StorageSummary { app: number; movies: number; mixes: number; other: number; external: number; total: number; folder: string }
export const storage = $state({ value: null as StorageSummary | null, error: '' });
export const storageGB = (n: number) => `${(n / 1e9).toFixed(2)} GB`;
export function initStorage(): () => void {
  let stopped = false, busy = false;
  const external = new Set<string>();
  const refresh = async () => {
    if (busy || stopped) return;
    busy = true;
    for (const s of [player.filePath, session.castSrcPath]) if (s && isLocalFile(s)) external.add(s);
    try {
      const value = await invoke<StorageSummary>('de_storage_summary', { external: [...external] });
      if (!stopped) { storage.value = value; storage.error = ''; }
    } catch { if (!stopped) storage.error = 'Storage usage unavailable'; }
    finally { busy = false; }
  };
  void refresh();
  const timer = setInterval(() => { void refresh(); }, 15000);
  return () => { stopped = true; clearInterval(timer); };
}
