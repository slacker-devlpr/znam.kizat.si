import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRetryCards } from './practice.js';

test('retry includes only reviewed cards that stayed the same or worsened', () => {
  const cards = [
    { id: 'improved', score: 0 },
    { id: 'same', score: 2 },
    { id: 'worse', score: 2 },
    { id: 'maximum', score: 3 },
    { id: 'unreviewed', score: 1 },
  ];
  const reviewed = new Set(['improved', 'same', 'worse', 'maximum']);
  const scores = { improved: 1, same: 2, worse: 1, maximum: 3, unreviewed: 1 };

  assert.deepEqual(buildRetryCards(cards, reviewed, scores), [
    { id: 'same', score: 2 },
    { id: 'worse', score: 1 },
    { id: 'maximum', score: 3 },
  ]);
  assert.equal(cards[2].score, 2);
});

test('retry is empty when every reviewed card improved or none were reviewed', () => {
  const cards = [{ id: 'a', score: 0 }, { id: 'b', score: 1 }];

  assert.deepEqual(buildRetryCards(cards, new Set(['a', 'b']), { a: 1, b: 2 }), []);
  assert.deepEqual(buildRetryCards(cards, new Set(), {}), []);
});

test('a retry round compares against the previous round’s final scores', () => {
  const cards = [{ id: 'a', score: 2 }];
  const reviewed = new Set(['a']);
  const retryCards = buildRetryCards(cards, reviewed, { a: 1 });

  assert.deepEqual(buildRetryCards(retryCards, reviewed, { a: 2 }), []);
  assert.deepEqual(buildRetryCards(retryCards, reviewed, { a: 1 }), [{ id: 'a', score: 1 }]);
});
