// SPDX-License-Identifier: GPL-3.0-or-later
import { mountDEMenu } from './de-menu.mjs';
import { DEFAULT_PROFILE } from '../session-profile.mjs';
import dialogHelper from 'components/dialogHelper/dialogHelper.js';
import './de-menu.css';
import './jellyfin-dialog.css';

export function showDEAudioDialog(manager, player, positionTo) {
    const source = manager.currentMediaSource(player);
    const index = manager.getAudioStreamIndex(player);
    const stream = source?.MediaStreams?.find(s => s.Type === 'Audio' && s.Index === index);
    const dialog = dialogHelper.createDialog({ removeOnClose: true });
    dialog.classList.add('de-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'DE Audio');
    const root = document.createElement('div');
    dialog.append(root);
    let closed = false;
    function close() {
        if (closed) return;
        closed = true;
        dialogHelper.close(dialog);
    }
    dialog.addEventListener('close', () => { closed = true; menu.destroy(); positionTo?.focus(); }, { once: true });
    // Keep Jellyfin's global key handlers from acting on the underlying player.
    dialog.addEventListener('keydown', event => event.stopPropagation());
    const menu = mountDEMenu(root, {
        layout: stream?.ChannelLayout ?? 'unknown',
        initial: manager.getDEAudioProfile(player) ?? DEFAULT_PROFILE,
        onApply: async ({ profile }) => { await manager.setDEAudioProfile(profile, player); close(); },
        onClose: close
    });
    dialogHelper.open(dialog);
    root.querySelector('input:not(:disabled),button:not(:disabled)')?.focus();
}
