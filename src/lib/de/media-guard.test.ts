import { expect, it } from 'vitest';
import { beginMediaDeletion, beginPlaybackTransition, mediaDeletionActive, withMediaDeletion } from './media-guard';
it('refuses deletion until all existing playback transitions settle', () => {
  const a = beginPlaybackTransition()!;
  const b = beginPlaybackTransition()!;
  expect(() => beginMediaDeletion()).toThrow();
  a(); a();
  expect(() => beginMediaDeletion()).toThrow();
  b();
  const release = beginMediaDeletion();
  try {
    expect(mediaDeletionActive()).toBe(true);
    expect(beginPlaybackTransition()).toBeNull();
    expect(() => beginMediaDeletion()).toThrow();
  } finally { release(); }
  const next = beginPlaybackTransition();
  expect(next).not.toBeNull(); next?.();
});

it('keeps the deletion lock until the native promise settles, including errors', async () => {
  let fail!: (e: Error) => void;
  const native = new Promise<void>((_, reject) => { fail = reject; });
  const task = withMediaDeletion(() => native);
  expect(beginPlaybackTransition()).toBeNull();
  fail(new Error('native deletion failed'));
  await expect(task).rejects.toThrow('native deletion failed');
  const next = beginPlaybackTransition(); expect(next).not.toBeNull(); next?.();
});
