// SPDX-License-Identifier: GPL-3.0-or-later
import { processingGraph, validateProfile } from './audio-profile.mjs';

export const DEFAULT_PROFILE = Object.freeze({ enabled: false, dialogue: true, gainDb: 3, night: false });
export const active = profile => profile.enabled && (profile.dialogue || profile.night);
export const itemKey = item => `${item.ServerId}:${item.Id}`;

// Per-player and per-item, never account-wide or global. Requests capture an
// immutable snapshot so a response cannot pick up another request's settings.
export class DEAudioSessions {
    #players = new WeakMap();
    get(player, key) {
        const state = this.#players.get(player);
        return state?.key === key ? state.profile : DEFAULT_PROFILE;
    }
    async apply(player, key, value, restart) {
        const profile = Object.freeze(validateProfile(value));
        const previous = this.#players.get(player);
        if (previous?.busy) throw new Error('An audio change is already in progress.');
        const state = { key, profile, busy: true };
        this.#players.set(player, state);
        try { await restart(); }
        catch (error) {
            if (this.#players.get(player) === state) {
                if (previous) this.#players.set(player, previous);
                else this.#players.delete(player);
            }
            throw error;
        } finally { state.busy = false; }
    }
}

export const deAudioSessions = new DEAudioSessions();

export function dePlaybackQuery(query, profile) {
    if (!active(profile)) return query;
    return { ...query, EnableDirectPlay: false, EnableDirectStream: false, AllowAudioStreamCopy: false };
}

export function dePlaybackResult(result, profile, audioIndex) {
    if (!active(profile)) return result;
    const sources = (result.MediaSources ?? []).map(source => {
        const index = audioIndex ?? source.DefaultAudioStreamIndex;
        const stream = source.MediaStreams?.find(s => s.Type === 'Audio' && s.Index === index);
        if (!stream) throw new Error('The selected audio track could not be identified.');
        // Client-side feedback only: server independently validates its own metadata.
        processingGraph(stream.ChannelLayout, profile);
        if (!source.SupportsTranscoding || !source.TranscodingUrl) throw new Error('This client/source cannot provide an enhanced audio stream.');
        const [path, raw = ''] = source.TranscodingUrl.split('?');
        const query = new URLSearchParams(raw);
        query.set('de-dialogue', String(profile.dialogue));
        query.set('de-gain', String(profile.gainDb));
        query.set('de-night', String(profile.night));
        return { ...source, SupportsDirectPlay: false, SupportsDirectStream: false, TranscodingUrl: `${path}?${query}` };
    });
    if (!sources.length) throw new Error('No enhanced playback source was returned.');
    return { ...result, MediaSources: sources };
}
