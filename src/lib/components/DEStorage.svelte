<script lang="ts">
  import { revealItemInDir } from '@tauri-apps/plugin-opener';
  import { storage, storageGB } from '$lib/de/storage.svelte';
  let expanded = $state(false);
  const rows = $derived(storage.value ? [
    ['Application', storage.value.app], ['Downloaded movies', storage.value.movies],
    ['Prepared TV mixes', storage.value.mixes], ['Settings and other caches', storage.value.other],
    ['External movies opened this session', storage.value.external],
  ] as const : []);
</script>
<div class="de-storage">
  {#if expanded}
    <div class="de-storage-panel" role="region" aria-label="DE storage usage">
      <strong>Frame Player: DE storage</strong>
      {#each rows as [label, bytes]}<div class="de-storage-row"><span>{label}</span><span>{storageGB(bytes)}</span></div>{/each}
      <p>Estimated file sizes; shared/cloned disk blocks may use less space. External originals stay in their own folders.</p>
      {#if storage.value}<button onclick={() => revealItemInDir(storage.value!.folder)}>Open DE storage folder</button>{/if}
    </div>
  {/if}
  <button class="de-storage-meter" onclick={() => expanded = !expanded} aria-expanded={expanded} aria-label="Show DE storage usage" title={storage.value?.folder ?? storage.error}>
    Storage {storage.value ? storageGB(storage.value.total) : storage.error ? 'unavailable' : '…'}
  </button>
</div>
<style>
  .de-storage { position: fixed; right: 12px; top: 52px; z-index: 95; font: 11px system-ui; color: #eee; }
  .de-storage-meter { border: 1px solid #ffffff24; border-radius: 6px; background: #181818d9; color: inherit; padding: 4px 8px; cursor: pointer; }
  .de-storage-panel { width: 310px; max-width: calc(100vw - 24px); padding: 14px; margin-bottom: 6px; border-radius: 10px; background: #202020f5; box-shadow: 0 5px 24px #0008; }
  .de-storage-row { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; }
  p { opacity: .7; line-height: 1.4; }
  .de-storage-panel button { color: inherit; cursor: pointer; background: #ffffff16; border: 1px solid #ffffff26; border-radius: 6px; padding: 6px 10px; }
</style>
