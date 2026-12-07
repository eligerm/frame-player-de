<script lang="ts">
  import { holdSlider } from '$lib/dom';
  import { dialogue, setDialogue } from '$lib/dialogue.svelte';
  import { applyNormalize, player } from '$lib/player.svelte';
  import { session } from '$lib/cast/state.svelte';
  import { cast } from '$lib/cast/state.svelte';
  import { applyDialogueToTv } from '$lib/cast/dialogue';
  let { bitstream = false }: { bitstream?: boolean } = $props();
  const processing = $derived(dialogue.busy || cast.state === 'preparing');
  const available = $derived(Boolean(dialogue.layout) && !bitstream);
</script>
<div class="dialogue-control">
  <div class="dialogue-heading">
    <label><input type="checkbox" checked={dialogue.enabled} disabled={!available || processing}
      onchange={(e) => void setDialogue(e.currentTarget.checked)} /> Dialogue enhancement</label>
    <span>Surround → stereo</span>
  </div>
  <label class="dialogue-slider">Center blend <output>+{dialogue.gain.toFixed(1)} dB</output>
    <input aria-label="Center dialogue blend" type="range" min="0" max="12" step="0.1"
      style="--progress: {(dialogue.gain / 12) * 100}%"
      onpointerdown={(e) => { e.currentTarget.focus(); holdSlider(e, () => {}); }}
      onkeydown={(e) => {
        const steps: Record<string, number> = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1 };
        if (e.key in steps || e.key === 'Home' || e.key === 'End') {
          e.preventDefault(); e.stopPropagation();
          void setDialogue(true, e.key === 'Home' ? 0 : e.key === 'End' ? 12 : dialogue.gain + steps[e.key]);
        }
      }}
      value={dialogue.gain} disabled={!available || !dialogue.enabled || processing}
      oninput={(e) => void setDialogue(true, Number(e.currentTarget.value))} />
  </label>
  <p>{bitstream ? 'Disable audio passthrough to preview this mix.' : dialogue.reason || `${dialogue.layout}: feather the center into both speakers. Local preview is immediate.`}</p>
  <p>{player.normalize ? 'Night mode adjusts the overall mix level. Center boost remains independent.' : 'Side-channel mix levels stay fixed below peak limiting. Center audio may include music and effects.'}</p>
  <div class="night-row">
    <label><input type="checkbox" checked={player.normalize} disabled={!player.hasFile || bitstream || processing}
      onchange={(e) => applyNormalize(e.currentTarget.checked)} /> Night mode — even volume</label>
    <p>Lifts quiet passages and holds loud passages down, so you can leave the volume alone.</p>
  </div>
  {#if cast.remote}
    <button disabled={processing || cast.transport !== 'dlna' || !session.castSrcPath} onclick={() => void applyDialogueToTv()}>
      {processing ? 'Preparing audio mix…' : 'Apply mix to TV'}
    </button>
    <p>DLNA: prepares a separate copy, then resumes from the TV position. Off restores the original. Fully downloaded files only.</p>
  {/if}
  {#if dialogue.error}<p role="alert">{dialogue.error}</p>{/if}
</div>
<style>
  .dialogue-control { color: #e8e8ec; padding: 16px; width: 100%; max-width: 460px; box-sizing: border-box; text-align: left; }
  .dialogue-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
  .dialogue-heading label { font-weight: 600; font-size: 13px; }
  .dialogue-heading span { font-size: 11px; opacity: 0.6; }
  .night-row { border-top: 1px solid rgba(255,255,255,0.1); margin-top: 14px; padding-top: 12px; font-size: 13px; }
  .dialogue-slider { display: block; font-size: 12px; }
  output { float: right; font-variant-numeric: tabular-nums; }
  input[type='range'] { display: block; width: 100%; margin: 12px 0; accent-color: #a7a0ff; }
  p { font-size: 11px; line-height: 1.5; opacity: 0.65; margin: 6px 0; }
  button { padding: 8px 14px; margin-top: 8px; border-radius: 7px; background: #6258cf; color: white; }
  :disabled { opacity: 0.4; }
</style>
