import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRetryCards, nextPracticeScore, nextScore } from './practice.js';

test('answers update scores within the three-level scale', () => {
  assert.deepEqual(
    [0, 1, 2].map((score) => ['know', 'kinda', 'dont'].map((answer) => nextScore(score, answer))),
    [[1, 1, 0], [2, 1, 0], [2, 1, 1]]
  );
  assert.throws(() => nextScore(1, 'unknown'), /Unknown practice answer/);
});

test('a repeated card changes by at most one level per practice', () => {
  const partial = nextPracticeScore(0, 'kinda', 0);
  assert.equal(partial, 1);
  assert.equal(nextPracticeScore(partial, 'know', 0), 1);
  const forgotten = nextPracticeScore(2, 'dont', 2);
  assert.equal(forgotten, 1);
  assert.equal(nextPracticeScore(forgotten, 'dont', 2), 1);
  assert.equal(nextPracticeScore(partial, 'dont', 0), 0);
});

test('retry includes only reviewed, non-mastered cards that stayed the same or worsened', () => {
  const cards = [
    { id: 'improved', score: 0 },
    { id: 'same', score: 1 },
    { id: 'worse', score: 1 },
    { id: 'maximum', score: 2 },
    { id: 'forgotten', score: 2 },
    { id: 'maximum-fallback', score: 2 },
    { id: 'unreviewed', score: 1 },
  ];
  const reviewed = new Set(['improved', 'same', 'worse', 'maximum', 'forgotten', 'maximum-fallback']);
  const scores = { improved: 1, same: 1, worse: 0, maximum: 2, forgotten: 1, unreviewed: 1 };

  assert.deepEqual(buildRetryCards(cards, reviewed, scores), [
    { id: 'same', score: 1 },
    { id: 'worse', score: 0 },
    { id: 'forgotten', score: 1 },
  ]);
  assert.equal(cards[2].score, 1);
});

test('retry is empty when reviewed cards improved, are mastered, or none were reviewed', () => {
  const cards = [{ id: 'a', score: 0 }, { id: 'b', score: 1 }];

  assert.deepEqual(buildRetryCards(cards, new Set(['a', 'b']), { a: 1, b: 2 }), []);
  assert.deepEqual(buildRetryCards([{ id: 'mastered', score: 2 }], new Set(['mastered']), { mastered: 2 }), []);
  assert.deepEqual(buildRetryCards(cards, new Set(), {}), []);
});

test('a retry round compares against the previous round’s final scores', () => {
  const cards = [{ id: 'a', score: 2 }];
  const reviewed = new Set(['a']);
  const retryCards = buildRetryCards(cards, reviewed, { a: 1 });

  assert.deepEqual(buildRetryCards(retryCards, reviewed, { a: 2 }), []);
  assert.deepEqual(buildRetryCards(retryCards, reviewed, { a: 1 }), [{ id: 'a', score: 1 }]);
});
