// SPDX-License-Identifier: GPL-3.0-or-later
import { LAYOUTS, processingGraph, validateProfile } from '../audio-profile.mjs';

// Host-owned callback is the integration seam. This component never changes
// playback, writes user preferences or requests a media URL on its own.
export function mountDEMenu(root, { layout = '5.1(side)', initial, onApply, onClose = () => {} }) {
    root.innerHTML = `<form class="de-menu" aria-label="DE Audio">
      <h2>DE Audio</h2><p class="de-description">Blend in dialogue and soften volume changes.</p>
      <label class="de-row"><span>Enable DE</span><input name="enabled" type="checkbox"></label>
      <fieldset><legend>Audio enhancement</legend>
        <label class="de-row"><span>Dialogue enhancement</span><input name="dialogue" type="checkbox"></label>
        <label for="de-gain">Dialogue boost <output id="de-value"></output></label>
        <input id="de-gain" name="gainDb" type="range" min="0" max="12" step="0.1" aria-describedby="de-gain-help">
        <p id="de-gain-help">0 dB keeps the normal center blend. Increase gradually to bring dialogue forward.</p>
        <label class="de-row"><span>Night mode</span><input name="night" type="checkbox"></label>
        <p>Brings quiet and loud passages closer together.</p>
      </fieldset>
      <p class="de-status" role="status" aria-live="polite"></p>
      <div class="de-actions"><button type="button" class="de-apply">Apply</button><button type="button" class="de-cancel">Cancel</button></div>
    </form>`;
    const form = root.querySelector('form');
    const field = name => form.elements.namedItem(name);
    const status = root.querySelector('.de-status');
    let busy = false;
    let disposed = false;
    const p = validateProfile(initial ?? { enabled: false, dialogue: true, gainDb: 3, night: false });
    for (const name of ['enabled', 'dialogue', 'night']) field(name).checked = p[name];
    field('gainDb').value = p.gainDb;
    const read = () => validateProfile({ enabled: field('enabled').checked, dialogue: field('dialogue').checked, gainDb: Number(field('gainDb').value), night: field('night').checked });
    function update() {
        const p = read(), supported = LAYOUTS.includes(layout);
        root.querySelector('output').value = `${p.gainDb.toFixed(1)} dB`;
        field('enabled').disabled = busy || (!supported && !p.enabled);
        root.querySelector('fieldset').disabled = busy || !p.enabled || !supported;
        field('gainDb').disabled = busy || !p.dialogue;
        root.querySelector('.de-apply').disabled = busy || (p.enabled && !supported);
        root.querySelector('.de-cancel').disabled = busy;
        status.textContent = !supported ? 'This track is not supported. Choose surround audio with a discrete center channel.'
            : p.enabled && (p.dialogue || p.night) ? 'Enhanced audio will be stereo. Applying during playback may briefly buffer.' : 'Original audio selected.';
    }
    form.addEventListener('input', update);
    // Some TV remote/browser paths emit change/click without input.
    form.addEventListener('change', update);
    form.addEventListener('click', event => {
        if (event.target.matches('input[type=checkbox]')) update();
    });
    async function apply(event) {
        event?.preventDefault();
        if (busy) return;
        const profile = read();
        try {
            const graph = processingGraph(layout, profile);
            busy = true; update(); status.textContent = 'Applying…';
            await onApply({ profile, layout, graph });
            if (!disposed) status.textContent = 'Applied.';
        } catch (error) { if (!disposed) status.textContent = `Could not apply: ${error.message}`; }
        finally { busy = false; if (!disposed) { const message = status.textContent; update(); status.textContent = message; } }
    }
    root.querySelector('.de-apply').addEventListener('click', apply);
    form.addEventListener('submit', apply);
    root.querySelector('.de-cancel').addEventListener('click', () => { if (!busy) onClose(); });
    form.addEventListener('keydown', event => {
        // The dialog isolates player shortcuts; provide explicit remote Select
        // behavior rather than relying on Jellyfin's document-level key handler.
        if (['Enter', 'Select'].includes(event.key) || event.keyCode === 13) {
            if (event.repeat) { event.preventDefault(); return; }
            const target = event.target;
            if (target.matches('input[type=checkbox]') && !target.matches(':disabled')) {
                event.preventDefault();
                target.checked = !target.checked;
                update();
            } else if (target.matches('button') && !target.matches(':disabled')) {
                event.preventDefault();
                target.click();
            }
        }
        if (['Escape', 'BrowserBack', 'GoBack'].includes(event.key) || event.keyCode === 461) { event.preventDefault(); if (!busy) onClose(); }
        // TV remotes often deliver arrows without native spatial navigation.
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
            const controls = [...form.querySelectorAll('input,button')].filter(el => !el.matches(':disabled'));
            const index = controls.indexOf(document.activeElement);
            event.preventDefault(); controls[(index + (event.key === 'ArrowDown' ? 1 : -1) + controls.length) % controls.length]?.focus();
        }
    });
    update(); field('enabled').focus();
    return { destroy() { disposed = true; root.replaceChildren(); } };
}
