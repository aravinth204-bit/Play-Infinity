const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whole-word match (optional plural "s"), so "cover" does not hit "Discover"
export const hasWord = (text, word) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(word)}s?(?![\\p{L}\\p{N}])`, 'iu').test(text);

const NON_TAMIL_KEYWORDS = [
  // Hindi indicators
  'hindi', 'bollywood', 'bhojpuri', 'rajasthani', 'haryanvi', 'punjabi', 'urdu',
  // Telugu
  'telugu', 'tollywood', 'andhra', 'naa songs', 'naa peru',
  // Malayalam
  'malayalam', 'mollywood',
  // Kannada
  'kannada', 'sandalwood',
  // Other
  'sinhala', 'korean'
];

const isTamilSong = (song) => {
  const text = `${song.title || ''} ${song.artist || ''}`.toLowerCase();
  return !NON_TAMIL_KEYWORDS.some(kw => text.includes(kw));
};

const BLOCKED_TITLE_WORDS = [
  'jukebox', 'mashup', 'collection', 'nonstop', 'full album', 'short',
  'reel', 'status', 'teaser', 'trailer', 'karaoke',
  'whatsapp', 'ringtone', '8d', 'podcast', 'reaction',
  'cover', 'promo', 'making of', 'behind the scenes', 'top 10', 'top 50',
  'best of', 'all songs', 'hit list', 'songs list',
  'news', 'press meet', 'interview', 'speech', 'audio launch', 'public review'
];

// News and gossip channels. Checked against the channel name only: some are also movie titles.
const BLOCKED_CHANNELS = [
  'news', 'glitz', 'galatta', 'behindwoods', 'polimer', 'thanthi', 'puthiya thalaimurai',
  'sun tv', 'vijay tv', 'zee tamil', 'kalaignar', 'captain tv', 'jebam', 'seithigal',
  'cinema vikatan', 'valai pechu', 'rednool', 'touring talkies'
];

// query: what the user typed. Words they asked for (e.g. "karaoke") are not blocked.
export const filterSongs = (songs, query = '') => {
  const blockedWords = BLOCKED_TITLE_WORDS.filter(w => !hasWord(query, w));
  return songs.filter(s => {
    const channel = (s.artist || '').toLowerCase();
    return isTamilSong(s)
      && !blockedWords.some(w => hasWord(s.title || '', w))
      && !BLOCKED_CHANNELS.some(c => channel.includes(c));
  });
};

const NON_SONG_WORDS = [
  'movie', 'marriage', 'interview', 'news', 'trailer', 'teaser', 'drama', 'serial', 'speech', 'scene',
  'comedy', 'reaction', 'review'
];

// Search-box suggestions: drops other languages and non-music ("vaathi movie", but not "vaathi movie songs")
export const filterSuggestions = (suggestions) => suggestions.filter(text =>
  isTamilSong({ title: text }) && (hasWord(text, 'song') || !NON_SONG_WORDS.some(w => hasWord(text, w))));

const STOP_WORDS = new Set([
  'official', 'video', 'audio', 'lyric', 'lyrics', 'lyrical', 'song', 'songs', 'full', 'hd', '4k', 'version',
  'sad', 'mix', 'remix', 'slowed', 'reverb', 'topic', 'movie', 'film', 'tamil', 'telugu', 'hindi',
  'malayalam', 'kannada', 'jukebox', 'shorts'
]);

const removeBrackets = (title) => title.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');

export const normalizeTitleKey = (title = '') =>
  removeBrackets(title.toLowerCase())
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !STOP_WORDS.has(word))
    .join(' ');

// Titles look like "Song - Movie | Actor | Composer". Only the first two parts identify the
// song; the rest is shared by every song of the same movie.
export const songNameParts = (title) =>
  removeBrackets(title).split(/\s[-–—]\s|[|｜•]/).map(normalizeTitleKey).filter(Boolean).slice(0, 2);

const songNameWords = (title) => new Set(songNameParts(title).join(' ').split(' ').filter(Boolean));

// Spelling variants: "mallapur" vs "mallapuram"
const sameWord = (a, b) =>
  a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

export const isLikelySameSong = (titleA = '', titleB = '') => {
  const [few, many] = [[...songNameWords(titleA)], [...songNameWords(titleB)]].sort((a, b) => a.length - b.length);
  if (few.length === 0) return false;
  const shared = few.filter(w => many.some(m => sameWord(w, m))).length;
  return shared / few.length > 0.75;
};
