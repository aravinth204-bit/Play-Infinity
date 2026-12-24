import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSongs, filterSuggestions, isLikelySameSong, hasWord } from './songFilters.js';

test('different songs of one movie are not the same song', () => {
  for (const [a, b] of [
    ['Vaathi Coming - Master | Thalapathy Vijay | Anirudh Ravichander', 'Kutti Story - Master | Thalapathy Vijay | Anirudh Ravichander'],
    ['Hukum - Jailer | Rajinikanth | Anirudh', 'Kaavaalaa - Jailer | Rajinikanth | Anirudh'],
    ['Hukum - Jailer - Rajinikanth - Anirudh', 'Kaavaalaa - Jailer - Rajinikanth - Anirudh'],
    ['Bigil - Verithanam Lyric Video (Tamil) | Vijay', 'Bigil - Singappenney Lyric Video (Tamil) | Vijay'],
    ['Captain Miller - Killer Killer', 'Captain Miller - Koranaaru'],
    ['Leo | Naa Ready', 'Leo | Badass'],
    ['Harris Jayaraj - Vaseegara', 'Harris Jayaraj - Uyire'],
  ]) assert.equal(isLikelySameSong(a, b), false, `${a} <> ${b}`);
});

test('re-uploads of one song are the same song', () => {
  for (const [a, b] of [
    ['Vaathi Coming - Master | Vijay', 'Master - Vaathi Coming Official Video (4K)'],
    ['Bigil - Verithanam Lyric Video (Tamil)', 'Verithanam'],
    ['Mallapuram', 'Mallapur (Audio)'],
  ]) assert.equal(isLikelySameSong(a, b), true, `${a} <> ${b}`);
  assert.equal(isLikelySameSong('', 'Hukum'), false);
});

test('suggestions keep songs and drop movies, gossip and other languages', () => {
  assert.deepEqual(
    filterSuggestions(['vaathi coming', 'vaathi movie', 'vaathi movie songs', 'anirudh marriage', 'anirudh telugu songs', 'நெஞ்சுக்குள்ளே']),
    ['vaathi coming', 'vaathi movie songs', 'நெஞ்சுக்குள்ளே']
  );
});

test('blocked words match whole words only', () => {
  const kept = (title, query, artist = 'Sony Music South') => filterSongs([{ title, artist }], query).length === 1;
  assert.ok(kept('Discover Tamil Melody'));
  assert.ok(kept('Recover'));
  assert.ok(kept('Galatta Kalyanam'));
  assert.ok(!kept('Hukum Cover by Ravi'));
  assert.ok(!kept('Hukum #shorts'));
  assert.ok(!kept('Vijay speech', '', 'IndiaGlitz Tamil'));
  assert.ok(!kept('Hukum Hindi'));
  assert.ok(!kept('Kanne Kalaimaane Karaoke'));
  assert.ok(kept('Kanne Kalaimaane Karaoke', 'karaoke songs'));
  assert.ok(!hasWord('arunraja', 'un') && hasWord('un vizhigalil', 'un'));
});
