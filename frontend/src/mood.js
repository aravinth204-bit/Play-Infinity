import { hasWord } from './songFilters.js';

// First match wins: "love failure" is sad, "love melody" is love
const MOOD_WORDS = {
  devotional: ['devotional', 'bhakti', 'murugan', 'amman', 'ayyappan', 'vinayagar', 'god songs', 'பக்தி', 'முருகன்'],
  motivation: ['motivation', 'motivational', 'workout', 'gym', 'inspiring', 'energetic'],
  kuthu: ['kuthu', 'kuththu', 'koothu', 'dappankuthu', 'gana', 'gaana', 'dance', 'mass', 'folk', 'party', 'beat', 'dj', 'குத்து', 'கானா'],
  sad: ['sad', 'sogam', 'soga', 'love failure', 'breakup', 'heartbreak', 'pain', 'feeling', 'lonely', 'சோகம்', 'சோக'],
  love: ['love', 'kadhal', 'kaadhal', 'romantic', 'romance', 'காதல்'],
  melody: ['melody', 'melodies', 'chill', 'relax', 'மெலடி'],
  old: ['80s', '90s', 'classic', 'old', 'retro', 'பழைய'],
};

export const MOOD_LABELS = {
  devotional: 'Devotional 🙏', motivation: 'Motivation 💪', kuthu: 'Kuthu 🔥', sad: 'Sad 😢',
  love: 'Love ❤️', melody: 'Melody 🎶', old: 'Classics 📻'
};

// Mood the user searched for ("sad songs"), or null ("naa ready")
export const detectMood = (query = '') =>
  Object.keys(MOOD_WORDS).find(mood => MOOD_WORDS[mood].some(word => hasWord(query, word))) ?? null;
