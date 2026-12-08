// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, test } from 'bun:test';
import { LAYOUTS, NIGHT_FILTER, processingGraph, profileKey, validateProfile } from '../audio-profile.mjs';
import { dialogueGraph } from '../../src/lib/dialogue-mix';

const profile = { enabled: true, dialogue: true, gainDb: 3, night: false };
describe('DE audio compatibility and request validation', () => {
    for (const layout of LAYOUTS) for (const gainDb of [0, 0.1, 3.2, 6, 12]) {
        test(`${layout} at ${gainDb} dB matches existing DE`, () => {
            expect(processingGraph(layout, { ...profile, gainDb })).toBe(dialogueGraph(layout, gainDb));
            expect(processingGraph(layout, { ...profile, gainDb, night: true })).toBe(
                dialogueGraph(layout, gainDb).replace('alimiter=', `${NIGHT_FILTER},alimiter=`));
        });
    }
    test('off preserves the original stream, including stereo', () => {
        expect(processingGraph('stereo', { ...profile, enabled: false })).toBeNull();
        expect(processingGraph('5.1', { ...profile, dialogue: false })).toBeNull();
    });
    test('night-only uses existing DE normalizer and final limiter', () => {
        expect(processingGraph('5.1', { ...profile, dialogue: false, night: true })).toBe(
            `aformat=channel_layouts=stereo,${NIGHT_FILTER},alimiter=limit=0.95:level=false:latency=true`);
    });
    test('no channel-count guessing or stereo enhancement', () => {
        for (const layout of ['stereo', 'mono', '6 channels', 'unknown', '7.1(wide)']) {
            expect(() => processingGraph(layout, profile)).toThrow();
            expect(() => processingGraph(layout, { ...profile, dialogue: false, night: true })).toThrow();
        }
    });
    test('rejects invalid values and filter injection', () => {
        for (const gainDb of [-1, 12.1, NaN, Infinity, '6', '1,volume=999', null]) {
            expect(() => validateProfile({ ...profile, gainDb })).toThrow();
        }
        for (const enabled of [1, 'false', null]) expect(() => validateProfile({ ...profile, enabled })).toThrow();
        for (const p of [null, [], {}, 'on']) expect(() => validateProfile(p)).toThrow();
    });
    test('cache profile separates audible settings and ignores inactive gain', () => {
        expect(profileKey('5.1', profile)).not.toBe(profileKey('5.1(side)', profile));
        expect(profileKey('5.1', profile)).not.toBe(profileKey('5.1', { ...profile, night: true }));
        expect(profileKey('5.1', profile)).not.toBe(profileKey('5.1', { ...profile, gainDb: 6 }));
        expect(profileKey('5.1', { ...profile, dialogue: false, night: true })).toBe(
            profileKey('5.1', { ...profile, dialogue: false, night: true, gainDb: 12 }));
    });
});
