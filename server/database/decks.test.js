import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from './core.js';
import { applyScores } from './decks.js';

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
