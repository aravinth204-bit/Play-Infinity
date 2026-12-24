import test from 'node:test';
import assert from 'node:assert/strict';
import { detectMood, MOOD_LABELS } from './mood.js';

test('finds the mood of a search', () => {
  for (const [query, mood] of [
    ['tamil kuthu songs', 'kuthu'], ['Nalla beat songs', 'kuthu'], ['gana', 'kuthu'], ['குத்து பாட்டு', 'kuthu'],
    ['sad songs', 'sad'], ['love failure songs', 'sad'], ['சோக பாடல்', 'sad'],
    ['kadhal songs', 'love'], ['tamil love melody romantic songs', 'love'], ['காதல் பாடல்', 'love'],
    ['Melody', 'melody'], ['90s Hits', 'old'], ['murugan songs', 'devotional'],
  ]) assert.equal(detectMood(query), mood, query);
  assert.ok(MOOD_LABELS.kuthu);
});

test('a song name is not a mood', () => {
  for (const query of ['naa ready leo', 'vaathi coming', 'hukum', 'clover', 'golden sparrow', 'god bless u', '']) assert.equal(detectMood(query), null, query);
});
