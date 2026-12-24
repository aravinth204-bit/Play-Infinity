import { isLikelySameSong, songNameParts } from './songFilters.js';

// Videos and album tracks of one song differ by a few seconds. A bigger gap is usually another song.
const MAX_DURATION_GAP = 30;
const TAMIL_SCRIPT = /\p{Script=Tamil}/u;
const OTHER_INDIAN_SCRIPT = /[\p{Script=Telugu}\p{Script=Devanagari}\p{Script=Malayalam}\p{Script=Kannada}]/u;

// Picks the best LRCLIB result for a YouTube song, or null. Wrong lyrics are worse than none.
export const pickLyrics = (song, results) => {
  const gap = (r) => (song.durationSeconds ? Math.abs(r.duration - song.durationSeconds) : 0);
  const [best] = results
    .filter(r => r.plainLyrics
      && gap(r) <= MAX_DURATION_GAP
      && !OTHER_INDIAN_SCRIPT.test(r.plainLyrics)
      && isLikelySameSong(song.title, r.trackName))
    .sort((a, b) => TAMIL_SCRIPT.test(b.plainLyrics) - TAMIL_SCRIPT.test(a.plainLyrics) || gap(a) - gap(b));
  return best ? best.plainLyrics.trim() : null;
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
