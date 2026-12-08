// SPDX-License-Identifier: GPL-3.0-or-later
// Uses jsdom from the pinned Jellyfin Web development dependencies.
// DE_WEB_PACKAGE_JSON must name that checkout's package.json.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountDEMenu } from '../web/de-menu.mjs';
if (!process.env.DE_WEB_PACKAGE_JSON) throw new Error('Set DE_WEB_PACKAGE_JSON to the pinned Jellyfin Web package.json');
const require = createRequire(pathToFileURL(resolve(process.env.DE_WEB_PACKAGE_JSON)));
const { JSDOM } = require('jsdom');
const defaults = { enabled: false, dialogue: true, gainDb: 3, night: false };
function fixture(options = {}) {
    const dom = new JSDOM('<main></main>');
    globalThis.document = dom.window.document;
    const root = document.querySelector('main');
    const applied = [];
    const menu = mountDEMenu(root, { layout: '5.1', initial: defaults, onApply: async result => { applied.push(result); }, ...options });
    const field = name => root.querySelector(`[name="${name}"]`);
    const key = (element, key, repeat = false) => element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true }));
    return { dom, root, applied, menu, field, key, close() { menu.destroy(); dom.window.close(); delete globalThis.document; } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('change-only checkbox activation unlocks dialogue without an input event', () => {
    const f = fixture();
    try {
        assert(f.field('gainDb').matches(':disabled'));
        f.field('enabled').checked = true;
        f.field('enabled').dispatchEvent(new f.dom.window.Event('change', { bubbles: true }));
        assert(!f.field('gainDb').matches(':disabled'));
        assert.match(f.root.querySelector('.de-status').textContent, /Enhanced audio/);
    } finally { f.close(); }
});
test('remote Enter toggles checkbox and ignores held-key repeats', () => {
    const f = fixture();
    try {
        f.key(f.field('enabled'), 'Enter');
        assert.equal(f.field('enabled').checked, true);
        assert(!f.field('gainDb').matches(':disabled'));
        f.key(f.field('enabled'), 'Enter', true);
        assert.equal(f.field('enabled').checked, true);
        f.key(f.field('dialogue'), 'Enter');
        assert.equal(f.field('dialogue').checked, false);
        assert(f.field('gainDb').matches(':disabled'));
    } finally { f.close(); }
});
test('remote Apply calls the host once with the enabled, feathered profile', async () => {
    const f = fixture();
    try {
        f.key(f.field('enabled'), 'Enter');
        f.field('gainDb').value = '6.3';
        f.field('gainDb').dispatchEvent(new f.dom.window.Event('input', { bubbles: true }));
        f.key(f.root.querySelector('.de-apply'), 'Enter');
        await flush();
        assert.equal(f.applied.length, 1);
        assert.equal(f.applied[0].profile.enabled, true);
        assert.equal(f.applied[0].profile.gainDb, 6.3);
        assert.match(f.applied[0].graph, /pan=stereo/);
        assert.equal(f.root.querySelector('.de-status').textContent, 'Applied.');
    } finally { f.close(); }
});
test('busy state prevents a second Apply and inherited-disabled checkbox changes', async () => {
    let finish;
    let calls = 0;
    const f = fixture({ initial: { ...defaults, enabled: true }, onApply: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
    try {
        f.root.querySelector('.de-apply').click();
        f.key(f.field('dialogue'), 'Enter');
        f.root.querySelector('.de-apply').click();
        assert.equal(f.field('dialogue').checked, true);
        assert.equal(calls, 1);
        finish(); await flush();
        assert(!f.field('gainDb').matches(':disabled'));
    } finally { f.close(); }
});
test('host can close and destroy the menu after a successful Apply', async () => {
    let f;
    f = fixture({ initial: { ...defaults, enabled: true }, onApply: async () => { f.menu.destroy(); } });
    try {
        f.root.querySelector('.de-apply').click();
        await flush();
        assert.equal(f.root.childElementCount, 0);
    } finally { f.close(); }
});
test('unsupported current track still allows switching an enabled profile off', async () => {
    const f = fixture({ layout: 'stereo', initial: { ...defaults, enabled: true } });
    try {
        assert.equal(f.field('enabled').disabled, false);
        f.key(f.field('enabled'), 'Enter');
        f.root.querySelector('.de-apply').click(); await flush();
        assert.equal(f.applied[0].graph, null);
    } finally { f.close(); }
});
