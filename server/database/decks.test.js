import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from './core.js';
import { applyScores, listDecks } from './decks.js';

test('lists decks and ordered cards in one user-scoped query, including empty decks', async (t) => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  const pool = getPool();
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  const firstDeck = { id: 'first', name: 'First', practised: 1, color: 'blue', created_at: '1', updated_at: '2' };
  const secondDeck = { id: 'empty', name: 'Empty', practised: 0, color: null, created_at: '1', updated_at: '1' };
  const query = t.mock.method(pool, 'query', async (sql, params) => {
    assert.match(sql, /WHERE d\.user_id = \$1/);
    assert.match(sql, /ORDER BY d\.updated_at DESC, d\.created_at DESC, d\.id, c\.position, c\.id/);
    assert.equal(params[0], 'user');
    assert.equal(typeof params[1], 'number');
    return { rows: [
      { ...firstDeck, card_id: 'a', front: 'A', back: 'B', type: 'oneway', score: 1 },
      { ...firstDeck, card_id: 'b', front: 'C', back: 'D', type: null, score: 2 },
      { ...secondDeck, card_id: null },
    ] };
  });

  const decks = await listDecks('user');

  assert.equal(query.mock.callCount(), 1);
  assert.deepEqual(decks, [
    { id: 'first', name: 'First', practised: 1, color: 'blue', updatedAt: 2, cards: [
      { id: 'a', front: 'A', back: 'B', type: 'oneway', score: 1 },
      { id: 'b', front: 'C', back: 'D', type: 'oneway', score: 2 },
    ] },
    { id: 'empty', name: 'Empty', practised: 0, color: 'blue', updatedAt: 1, cards: [] },
  ]);
});

test('correcting a completed practice updates scores without counting another practice', async (t) => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  const pool = getPool();
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  const deck = { id: 'deck', name: 'Test', practised: 0, color: 'blue', created_at: 1, updated_at: 1 };
  const card = { id: 'card', front: 'Q', back: 'A', type: 'oneway', score: 1 };
  const client = {
    async query(sql, params = []) {
      if (sql.startsWith('SELECT 1 FROM decks')) return { rows: [{}] };
      if (sql.startsWith('UPDATE cards SET score')) card.score = params[1];
      if (sql.startsWith('UPDATE decks SET practised')) {
        assert.match(sql, /practised\s*=\s*practised\s*\+\s*\$3/);
        deck.practised += params[2];
      }
      return { rows: [] };
    },
    release() {},
  };
  t.mock.method(pool, 'connect', async () => client);
  t.mock.method(pool, 'query', async (sql) => {
    if (sql.startsWith('SELECT id, name, practised')) return { rows: [deck] };
    if (sql.startsWith('SELECT id, front, back')) return { rows: [card] };
    throw new Error(`Unexpected query: ${sql}`);
  });

  const completed = await applyScores('user', 'deck', { card: 3 });
  const corrected = await applyScores('user', 'deck', { card: 1 }, false);

  assert.equal(completed.practised, 1);
  assert.equal(completed.cards[0].score, 2);
  assert.equal(corrected.practised, 1);
  assert.equal(corrected.cards[0].score, 1);
});
