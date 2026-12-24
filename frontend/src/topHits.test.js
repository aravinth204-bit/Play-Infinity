import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlay, topHits } from './topHits.js';

test('top hits are the most played songs, not the most recent', () => {
  const heard = ['a', 'b', 'a', 'c', 'a', 'b', 'd'];
  const songPlays = heard.reduce((list, id) => addPlay(list, { id }), []);
  assert.deepEqual(topHits(songPlays).map(s => [s.id, s.plays]), [['a', 3], ['b', 2], ['d', 1], ['c', 1]]);
});
