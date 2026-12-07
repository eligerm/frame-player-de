export interface CleanupSnapshot { source: string; generation?: number; position: number; duration: number; paused: boolean; prepared: string[] }
/** Position is the playback transport's position, never the locally parked cast frame. */
export function shouldOfferCleanup(s: CleanupSnapshot): boolean {
  return !!s.source && s.paused && Number.isFinite(s.position) && Number.isFinite(s.duration) && s.duration > 0 && s.position / s.duration >= 0.9;
}
export function movieInFolder(path: string, folder: string): boolean {
  const clean = (s: string) => s.replace(/\\/g, '/').replace(/\/$/, '');
  const a = clean(path), b = clean(folder);
  return a.startsWith(b + '/');
}
