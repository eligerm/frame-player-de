/** Keep committed cleanup and application playback transitions mutually exclusive.
 * Prompts hold no lock: Retain/Cancel never block playback. Existing opening work
 * prevents deletion; a committed delete briefly refuses new opens until it finishes.
 */
let openings = 0;
let generation = 0;
export function playbackGeneration(): number { return generation; }
let deleting = false;
export function beginPlaybackTransition(): (() => void) | null {
  if (deleting) return null;
  openings++; generation++;
  let released = false;
  return () => { if (!released) { released = true; openings--; } };
}
export function beginMediaDeletion(): () => void {
  if (deleting || openings) throw new Error('Playback is changing. Cleanup cancelled; try again when it settles.');
  deleting = true;
  return () => { deleting = false; };
}
export function mediaDeletionActive(): boolean { return deleting; }

/** Wrap the native promise itself, before applying any UI timeout. A timed-out
 * display must not unlock deletion while native filesystem work is still alive. */
export async function withMediaDeletion<T>(work: () => Promise<T>): Promise<T> {
  const release = beginMediaDeletion();
  try { return await work(); } finally { release(); }
}
