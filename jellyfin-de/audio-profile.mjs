// SPDX-License-Identifier: GPL-3.0-or-later
// Keep behavior aligned with src-tauri/src/dialogue_core.rs.
export const PROFILE_VERSION = 1;
export const LAYOUTS = ['3.0', '3.1', '5.0', '5.0(side)', '5.1', '5.1(side)', '7.1'];
export const NIGHT_FILTER = 'dynaudnorm=f=250:g=15:p=0.9';
const LIMITER = 'alimiter=limit=0.95:level=false:latency=true';

export function validateProfile(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid DE profile');
    const { enabled, dialogue, gainDb, night } = value;
    if ([enabled, dialogue, night].some(v => typeof v !== 'boolean')) throw new Error('DE switches must be booleans');
    if (typeof gainDb !== 'number' || !Number.isFinite(gainDb) || gainDb < 0 || gainDb > 12) throw new Error('Dialogue gain must be between 0 and 12 dB');
    return { enabled, dialogue, gainDb, night };
}

export function processingGraph(layout, value) {
    const profile = validateProfile(value);
    // Off means an unchanged playback request, including no forced stereo conversion.
    if (!profile.enabled || (!profile.dialogue && !profile.night)) return null;
    if (!LAYOUTS.includes(layout)) throw new Error('DE currently requires a supported surround track with a discrete center channel');
    let base = 'aformat=channel_layouts=stereo';
    if (profile.dialogue) {
        const center = (Math.SQRT1_2 * 10 ** (profile.gainDb / 20)).toFixed(10);
        let left = `FL+${center}*FC`, right = `FR+${center}*FC`;
        const pairs = layout === '7.1' ? [['BL', 'BR'], ['SL', 'SR']]
            : layout.includes('(side)') ? [['SL', 'SR']]
            : layout.startsWith('5.') ? [['BL', 'BR']] : [];
        for (const [l, r] of pairs) {
            left += `+0.7071067812*${l}`;
            right += `+0.7071067812*${r}`;
        }
        base = `pan=stereo|FL=${left}|FR=${right}`;
    }
    return [base, ...(profile.night ? [NIGHT_FILTER] : []), LIMITER].join(',');
}

// A cache identity must also include the server's validated source fingerprint,
// selected audio stream index, encoder version and output codec. No file paths
// or filter strings should ever be accepted from an untrusted playback client.
export function profileKey(layout, value) {
    const p = validateProfile(value);
    const graph = processingGraph(layout, p);
    return graph === null ? 'original' : JSON.stringify([PROFILE_VERSION, layout, p.dialogue, p.dialogue ? p.gainDb : 0, p.night]);
}
