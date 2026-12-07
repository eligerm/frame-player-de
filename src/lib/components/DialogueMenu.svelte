<script lang="ts">
  import { cast } from '$lib/cast/state.svelte';
  import { leveling, refreshLeveling } from '$lib/leveling.svelte';
  import { refreshDialogue } from '$lib/dialogue.svelte';
  import { overlays } from '$lib/overlays.svelte';
  import DialogueControl from './DialogueControl.svelte';
  import MenuBack from './MenuBack.svelte';
  import MenuBody from './MenuBody.svelte';

  $effect(() => {
    void refreshLeveling();
    void refreshDialogue();
  });
</script>

<div class="menu dialogue-menu" role="dialog" aria-label="Audio enhancement">
  <MenuBody>
    <MenuBack />
    <div class="dialogue-menu-head">
      <span class="menu-title">Audio enhancement</span>
      <button class="dialogue-close" aria-label="Close dialogue menu" onclick={() => (overlays.menu = null)}>×</button>
    </div>
    <DialogueControl bitstream={leveling.bitstream && !cast.remote} />
  </MenuBody>
</div>

<style>
  .menu.dialogue-menu { --menu-cap: 440px; width: 380px; min-width: 0; max-width: calc(100vw - 40px); }
  .dialogue-menu-head { display: flex; align-items: center; justify-content: space-between; padding: 4px 10px 0; }
  .dialogue-close { color: #b9b9c3; background: transparent; border: 0; border-radius: 6px; font-size: 22px; line-height: 1; padding: 4px 8px; cursor: pointer; }
  .dialogue-close:hover { background: rgba(255,255,255,0.1); }
</style>
