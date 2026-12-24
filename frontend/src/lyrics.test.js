import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLyrics } from './lyrics.js';

const song = { title: 'Hukum - Jailer | Rajinikanth | Anirudh', durationSeconds: 208 };
const track = (trackName, duration, plainLyrics) => ({ trackName, duration, plainLyrics });

test('prefers Tamil script, then the closest duration', () => {
  assert.equal(pickLyrics(song, [
    track('Hukum', 208, 'hukum latin'),
    track('Hukum (From "Jailer")', 215, 'ஹுக்கும் 215'),
    track('Hukum', 209, 'ஹுக்கும் 209'),
  ]), 'ஹுக்கும் 209');
});

test('returns null instead of lyrics of another song, version or language', () => {
  assert.equal(pickLyrics(song, [
    track('Kaavaalaa', 208, 'other song'),
    track('Hukum', 90, 'short remix'),
    track('Hukum', 208, 'హుకుం'),
    track('Hukum', 208, null),
  ]), null);
});
