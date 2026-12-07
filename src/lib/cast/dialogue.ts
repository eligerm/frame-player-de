import { beginPlaybackTransition } from '../de/media-guard';
import { invoke } from '@tauri-apps/api/core';
import { getProperty } from 'tauri-plugin-libmpv-api';
import { dialogue } from '../dialogue.svelte';
import { player } from '../player/state.svelte';
import { isPrivatePath } from '../history.svelte';
import { showOsd } from '../osd.svelte';
import { withPrepareProgress } from './prepare';
import { castCacheCapGb } from './prefs';
import { cast, session } from './state.svelte';

export async function prepareDialogue(path: string): Promise<string> {
  const selected = player.audioTracks.find(t => t.selected);
  if (!selected || selected.external) throw new Error('Choose an embedded audio track.');
  return withPrepareProgress(() => invoke<string>('dialogue_prepare', {
    path, audioIndex: player.audioTracks.indexOf(selected), boost: dialogue.gain,
    enhanceCenter: dialogue.enabled && Boolean(dialogue.layout), nightMode: player.normalize,
    hevcTag: false, duration: player.duration, capBytes: castCacheCapGb() * 1024 ** 3,
  }));
}
export async function applyDialogueToTv() {
  const src = session.castSrcPath;
  if (!src || cast.transport !== 'dlna' || dialogue.busy || cast.state === 'preparing') return;
  const release = beginPlaybackTransition();
  if (!release) return;
  dialogue.busy = true; dialogue.error = '';
  const device = session.currentDevice;
  try {
    const prepared = (dialogue.enabled && dialogue.layout) || player.normalize ? await prepareDialogue(src) : src;
    if (!cast.active || session.currentDevice !== device || session.castSrcPath !== src) return;
    const previous = session.preparedPath;
    session.advancing = true;
    await invoke('dlna_load', { path: prepared, position: cast.time,
      title: isPrivatePath(src) ? null : player.displayTitle, hidden: isPrivatePath(src), subtitle: session.dlnaSubPath });
    session.preparedPath = prepared === src ? null : prepared;
    session.preparedHidden = isPrivatePath(src);
    if (previous && previous !== prepared && (session.preparedHidden || castCacheCapGb() === 0)) {
      void invoke('cast_forget_prepared', { path: previous }).catch(() => {});
    }
    showOsd(player.normalize ? 'Night mode applied to TV' : dialogue.enabled && dialogue.layout ? `Dialogue +${dialogue.gain.toFixed(1)} dB` : 'Original audio restored');
  } catch (e) { dialogue.error = String(e); showOsd('Dialogue mix could not be applied'); }
  finally { session.advancing = false; dialogue.busy = false; release(); }
}
