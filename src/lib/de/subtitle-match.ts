import { parseEpisode } from '../format';
import { snapFps } from '../sub-speed';
import type { SubHit } from '../subs.svelte';

export function subtitleIdentity(path: string) {
  let name = path.split(/[?#]/)[0].split(/[\\/]/).pop() ?? '';
  try { name = decodeURIComponent(name); } catch { /* literal filename */ }
  const release = name.replace(/\.(mkv|mp4|avi|mov|m4v|webm|ts)$/i, '');
  const ep = parseEpisode(name);
  const year = [...release.matchAll(/(?:^|[ ._(])((?:19|20)\d{2})(?=[ ._)\-]|$)/g)].at(-1);
  const clean = release.replace(/[._]/g, ' ');
  const title = ep?.title || (year ? release.slice(0, year.index) : clean.split(/\b(?:2160p|1080p|720p|480p|bluray|blu-ray|webrip|web-dl|hdtv|dvdrip)\b/i)[0]);
  return { title: title.replace(/[._()[\]]/g, ' ').replace(/\s+/g, ' ').trim(),
    year: ep ? null : year ? Number(year[1]) : null, season: ep?.season ?? null,
    episode: ep?.episode ?? null, release };
}
const normalized = (s: string) => s.replace(/^\d{4}\s*[-–:]\s*/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 1));

/** Reject ambiguity before scoring quality: popularity cannot make a wrong movie correct. */
export function bestSubtitle(items: SubHit[], source: ReturnType<typeof subtitleIdentity>, languages: string[], fps: number | null): SubHit | null {
  const releaseTokens = tokens(source.release);
  const scored = items.flatMap(hit => {
    // Automatic selection must not apply only the first half of a multi-CD release.
    if (hit.file_count !== undefined && hit.file_count !== 1) return [];
    const lang = languages.indexOf(hit.language);
    if (lang < 0) return [];
    if (!hit.hash_match) {
      if (!source.title || normalized(source.title) !== normalized(source.episode === null ? hit.movie : hit.parent)) return [];
      if (source.episode !== null) {
        if (hit.season !== source.season || hit.episode !== source.episode) return [];
      } else {
        // A title without a year could be a remake. Only exact hashes bypass this gate.
        if (!source.year || hit.year !== source.year || hit.episode !== null) return [];
      }
      if (fps && hit.fps && Math.abs(snapFps(fps) - snapFps(hit.fps)) > 0.001) return [];
    }
    const overlap = [...tokens(hit.release)].filter(x => releaseTokens.has(x)).length;
    const score = (hit.hash_match ? 100000 : 0) - lang * 1000 + overlap * 20
      + (fps && hit.fps && Math.abs(snapFps(fps) - snapFps(hit.fps)) < 0.001 ? 30 : 0)
      + (fps && hit.fps && Math.abs(snapFps(fps) - snapFps(hit.fps)) > 0.001 ? -100 : 0)
      + (hit.from_trusted ? 10 : 0) - (hit.ai_translated ? 30 : 0)
      - (hit.hearing_impaired ? 2 : 0) + Math.log10(1 + Math.max(0, hit.downloads));
    return [{ hit, score }];
  });
  scored.sort((a, b) => b.score - a.score || a.hit.file_id - b.hit.file_id);
  return scored[0]?.hit ?? null;
}
