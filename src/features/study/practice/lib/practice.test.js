import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRetryCards } from './practice.js';

test('retry includes only difficult cards with their latest scores', () => {
  const cards = [
    { id: 'a', score: 2 },
    { id: 'b', score: 1 },
    { id: 'c', score: 3 },
  ];

  assert.deepEqual(buildRetryCards(cards, new Set(['a', 'c']), { a: 0, c: 2 }), [
    { id: 'a', score: 0 },
    { id: 'c', score: 2 },
  ]);
  assert.deepEqual(buildRetryCards(cards, new Set(), {}), []);
  assert.equal(cards[0].score, 2);
});
