import { isLikelySameSong, songNameParts } from './songFilters.js';

// Videos and album tracks of one song differ by a few seconds. A bigger gap is usually another song.
const MAX_DURATION_GAP = 30;
const TAMIL_SCRIPT = /\p{Script=Tamil}/u;
const OTHER_INDIAN_SCRIPT = /[\p{Script=Telugu}\p{Script=Devanagari}\p{Script=Malayalam}\p{Script=Kannada}]/u;

// Line timings only fit a video of practically the same length as the album track
const MAX_SYNC_GAP = 3;

// "[01:02.50] text" -> { time: 62.5, text }. One line can carry several timestamps.
export const parseSyncedLyrics = (lrc = '') =>
  lrc.split('\n')
    .flatMap(line => {
      const text = line.replace(/\[[^\]]*\]/g, '').trim();
      return [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map(([, min, sec]) => ({ time: min * 60 + Number(sec), text }));
    })
    .sort((a, b) => a.time - b.time);

// Index of the line being sung at `time`, -1 before the first one
export const activeLineIndex = (lines, time) => lines.findLastIndex(line => line.time <= time);

// Picks the best LRCLIB result for a YouTube song as { plain, synced }, or null. Wrong lyrics are worse than none.
export const pickLyrics = (song, results) => {
  const gap = (r) => (song.durationSeconds ? Math.abs(r.duration - song.durationSeconds) : 0);
  const canSync = (r) => Boolean(r.syncedLyrics && song.durationSeconds && gap(r) <= MAX_SYNC_GAP);
  const [best] = results
    .filter(r => r.plainLyrics
      && gap(r) <= MAX_DURATION_GAP
      && !OTHER_INDIAN_SCRIPT.test(r.plainLyrics)
      && isLikelySameSong(song.title, r.trackName))
    .sort((a, b) => TAMIL_SCRIPT.test(b.plainLyrics) - TAMIL_SCRIPT.test(a.plainLyrics) || canSync(b) - canSync(a) || gap(a) - gap(b));
  if (!best) return null;
  const lines = canSync(best) ? parseSyncedLyrics(best.syncedLyrics) : [];
  return { plain: best.plainLyrics.trim(), synced: lines.length > 0 ? lines : null };
};

// LRCLIB is free, needs no key and has Tamil songs. Returns null when there are no lyrics.
export const fetchLyrics = async (song) => {
  // "Song - Movie" and "Movie - Song" are both common, so try both parts together, then each alone
  const parts = songNameParts(song.title || '');
  for (const query of new Set([parts.join(' '), ...parts])) {
    if (!query) continue;
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
      const lyrics = res.ok && pickLyrics(song, await res.json());
      if (lyrics) return lyrics;
    } catch (err) {
      console.warn('Lyrics search failed:', err);
    }
  }
  return null;
};
