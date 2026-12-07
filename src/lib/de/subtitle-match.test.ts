import { describe, expect, it } from 'vitest';
import { bestSubtitle, subtitleIdentity } from './subtitle-match';
import type { SubHit } from '../subs.svelte';
const hit = (over: Partial<SubHit> = {}): SubHit => ({ file_id: 1, file_name: 'Begin.Again.srt', language: 'en', release: 'Begin.Again.2013.1080p.BluRay.x264.YIFY', movie: '2013 - Begin Again', year: 2013, parent: '', season: null, episode: null, downloads: 100, hash_match: false, hearing_impaired: false, from_trusted: false, ai_translated: false, fps: 23.976, uploader: '', ...over });
const movie = subtitleIdentity('/movies/Begin.Again.2013.1080p.BluRay.x264.YIFY.mp4');
describe('DE automatic subtitle matching', () => {
  it('extracts release title and year from a torrent URL', () => {
    expect(subtitleIdentity('http://127.0.0.1:12/t/hash/1/Begin%20Again%20(2013)%201080p.mp4')).toMatchObject({ title: 'Begin Again', year: 2013 });
  });
  it('preserves numeric titles while finding the release year', () => {
    expect(subtitleIdentity('/2001.A.Space.Odyssey.1968.1080p.mkv')).toMatchObject({ title: '2001 A Space Odyssey', year: 1968 });
    expect(subtitleIdentity('/Blade.Runner.2049.2017.1080p.mkv')).toMatchObject({ title: 'Blade Runner 2049', year: 2017 });
  });
  it('prefers the exact file to a popular title result', () => {
    expect(bestSubtitle([hit({ downloads: 999999 }), hit({ file_id: 2, hash_match: true, downloads: 0 })], movie, ['en'], 23.976)?.file_id).toBe(2);
  });
  it('rejects the wrong film, remake, episode, language and FPS', () => {
    for (const over of [{ movie: 'Begin Again documentary' }, { year: 2020 }, { episode: 1 }, { language: 'fr' }, { fps: 25 }, { fps: 24 }]) {
      expect(bestSubtitle([hit(over)], movie, ['en'], 23.976)).toBeNull();
    }
  });
  it('requires a year for title-only movie matches', () => {
    expect(bestSubtitle([hit()], subtitleIdentity('/Begin.Again.mp4'), ['en'], 23.976)).toBeNull();
  });
  it('uses episode identity and rejects a different episode', () => {
    const source = subtitleIdentity('/The.Show.S02E03.1080p.WEB.mkv');
    const episode = hit({ parent: 'The Show', movie: 'Episode title', season: 2, episode: 3 });
    expect(bestSubtitle([episode], source, ['en'], 23.976)).toBe(episode);
    expect(bestSubtitle([{ ...episode, episode: 4 }], source, ['en'], 23.976)).toBeNull();
  });
  it('prefers language order then matching release and trusted sources', () => {
    expect(bestSubtitle([hit({ language: 'fr', file_id: 2 }), hit()], movie, ['fr', 'en'], 23.976)?.file_id).toBe(2);
    expect(bestSubtitle([hit({ release: 'Begin Again DVDRip', downloads: 999999 }), hit({ file_id: 3, from_trusted: true })], movie, ['en'], 23.976)?.file_id).toBe(3);
  });
  it('does not collapse different non-Latin titles into the same identity', () => {
    expect(bestSubtitle([hit({ movie: '別の映画' })], { ...movie, title: '君の名は' }, ['en'], 23.976)).toBeNull();
  });
  it('accepts rounded NTSC rates and unknown FPS', () => {
    expect(bestSubtitle([hit()], movie, ['en'], 24000 / 1001)).not.toBeNull();
    expect(bestSubtitle([hit({ fps: null })], movie, ['en'], 23.976)).not.toBeNull();
  });
  it('rejects multipart results even when their hash matches', () => {
    expect(bestSubtitle([hit({ hash_match: true, file_count: 2 })], movie, ['en'], 23.976)).toBeNull();
    expect(bestSubtitle([hit({ file_count: 1 })], movie, ['en'], 23.976)).not.toBeNull();
  });

});
