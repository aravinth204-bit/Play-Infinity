import test from 'node:test';
import assert from 'node:assert/strict';
import { activeLineIndex, parseSyncedLyrics, pickLyrics } from './lyrics.js';

const song = { title: 'Hukum - Jailer | Rajinikanth | Anirudh', durationSeconds: 208 };
const track = (trackName, duration, plainLyrics) => ({ trackName, duration, plainLyrics });

test('prefers Tamil script, then the closest duration', () => {
  assert.equal(pickLyrics(song, [
    track('Hukum', 208, 'hukum latin'),
    track('Hukum (From "Jailer")', 215, 'ஹுக்கும் 215'),
    track('Hukum', 209, 'ஹுக்கும் 209'),
  ]).plain, 'ஹுக்கும் 209');
});

test('uses timed lyrics only when the video is as long as the track', () => {
  const timed = (duration) => [{ ...track('Hukum', duration, 'plain'), syncedLyrics: '[00:10.00] one\n[00:20.50] two' }];
  assert.equal(pickLyrics(song, timed(209)).synced.length, 2);
  assert.equal(pickLyrics(song, timed(220)).synced, null);
  assert.equal(pickLyrics({ title: song.title }, timed(208)).synced, null);
});

test('parses timed lines and finds the current one', () => {
  const lines = parseSyncedLyrics('[ar: X]\n[00:10.00][01:05.50] chorus\n[00:20.00]\nno time');
  assert.deepEqual(lines, [{ time: 10, text: 'chorus' }, { time: 20, text: '' }, { time: 65.5, text: 'chorus' }]);
  assert.equal(activeLineIndex(lines, 5), -1);
  assert.equal(activeLineIndex(lines, 20), 1);
  assert.equal(activeLineIndex(lines, 999), 2);
});

test('returns null instead of lyrics of another song, version or language', () => {
  assert.equal(pickLyrics(song, [
    track('Kaavaalaa', 208, 'other song'),
    track('Hukum', 90, 'short remix'),
    track('Hukum', 208, 'హుకుం'),
    track('Hukum', 208, null),
  ]), null);
});
