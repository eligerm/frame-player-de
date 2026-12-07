import { dialogueGraph } from './dialogue-mix';
import { invoke } from '@tauri-apps/api/core';
import { command } from 'tauri-plugin-libmpv-api';
import { player } from './player/state.svelte';

export const dialogue = $state({ enabled: false, gain: 6, layout: '', reason: 'Open a local surround video to enable.', busy: false, error: '' });
let revision = 0;
let serial = Promise.resolve();
let previewRevision = 0;
export async function refreshDialogue() {
  const seq = ++revision;
  const selected = player.audioTracks.find(t => t.selected);
  const path = player.filePath;
  dialogue.layout = '';
  if (!path || !selected || selected.external || (selected.channels ?? 0) < 3) {
    dialogue.reason = 'Requires a local surround stream with a discrete center channel.';
    await previewDialogue(); return;
  }
  try {
    const layout = await invoke<string>('dialogue_inspect', { path, audioIndex: player.audioTracks.indexOf(selected) });
    if (seq !== revision) return;
    dialogue.layout = layout; dialogue.reason = ''; await previewDialogue();
  } catch (e) {
    if (seq !== revision) return;
    dialogue.reason = String(e); await previewDialogue();
  }
}
export function setDialogue(enabled: boolean, gain = dialogue.gain) {
  dialogue.enabled = enabled;
  dialogue.gain = Math.round(Math.max(0, Math.min(12, gain)) * 10) / 10;
  try { localStorage.setItem('dialogueDemo.mix', JSON.stringify({ enabled, gain: dialogue.gain })); } catch { /* optional */ }
  return previewDialogue();
}
export function previewDialogue() {
  // Serialize labelled filter replacements, so a fast drag cannot leave an old mix last.
  const requested = ++previewRevision;
  serial = serial.catch(() => {}).then(async () => {
    if (requested !== previewRevision) return;
    if (!dialogue.enabled || !dialogue.layout) {
      await command('af', ['remove', '@fpdialogue']).catch(() => {});
      return;
    }
    try {
      await command('af', ['add', `@fpdialogue:lavfi=[${dialogueGraph(dialogue.layout, dialogue.gain)}]`]);
      dialogue.error = '';
    } catch (e) { dialogue.error = String(e); }
  });
  return serial;
}
export function loadDialogue() {
  try {
    const saved = JSON.parse(localStorage.getItem('dialogueDemo.mix') ?? '{}');
    dialogue.enabled = saved.enabled === true;
    if (Number.isFinite(saved.gain)) dialogue.gain = Math.max(0, Math.min(12, saved.gain));
  } catch { /* defaults */ }
}

export function clearDialogue() {
  ++revision;
  dialogue.layout = '';
  void previewDialogue();
}
