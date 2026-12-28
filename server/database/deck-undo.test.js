import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from './core.js';
import { deleteDeck, restoreDeck } from './decks.js';
import { DECK_UNDO_TTL_MS, MAX_DECKS_PER_USER } from '../../shared/deckLimits.js';

function mockDeckPool(t, { count = 0, restored = true } = {}) {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  const queries = [];
  const cards = Array.from({ length: 201 }, (_, i) => ({
    id: `c${i}`, front: `Q${i}`, back: `A${i}`, type: 'oneway', score: i % 3,
  }));
  const query = async (sql, params = []) => {
    queries.push({ sql, params });
    if (sql.startsWith('UPDATE decks SET deleted_at = $3')) return { rowCount: 1 };
    if (sql.startsWith('SELECT COUNT(*)')) return { rows: [{ count }] };
    if (sql.startsWith('UPDATE decks SET deleted_at = NULL')) return { rowCount: restored ? 1 : 0 };
    if (sql.startsWith('SELECT id, name, practised')) return {
      rows: [{ id: 'd', name: 'Deck', practised: 2, color: 'blue', created_at: 1, updated_at: 2 }],
    };
    if (sql.startsWith('SELECT id, front, back')) return { rows: cards };
    return { rows: [] };
  };
  const pool = getPool();
  t.mock.method(pool, 'query', query);
  t.mock.method(pool, 'connect', async () => ({ query, release() {} }));
  return queries;
}

test('delete and undo preserve the original deck and its full card set', async (t) => {
  const queries = mockDeckPool(t);
  assert.equal(await deleteDeck('u', 'd'), true);
  const deleted = queries[0];
  assert.match(deleted.sql, /WHERE id = \$1 AND user_id = \$2 AND deleted_at IS NULL/);
  assert.deepEqual(deleted.params.slice(0, 2), ['d', 'u']);
  const deck = await restoreDeck('u', 'd');
  assert.equal(deck.cards.length, 201);
  const restore = queries.find(({ sql }) => sql.startsWith('UPDATE decks SET deleted_at = NULL'));
  assert.deepEqual(restore.params.slice(0, 2), ['d', 'u']);
  assert.equal(restore.params[2] - restore.params[3], DECK_UNDO_TTL_MS);
  assert.ok(queries.some(({ sql }) => sql === 'COMMIT'));
  assert.ok(!queries.some(({ sql }) => /^(DELETE|INSERT) (FROM|INTO) (decks|cards|share_requests)/.test(sql)));
});

test('expired or missing decks cannot be restored', async (t) => {
  const queries = mockDeckPool(t, { restored: false });
  assert.equal(await restoreDeck('u', 'd'), null);
  assert.equal(queries.at(-1).sql, 'ROLLBACK');
});

test('restoring cannot exceed the active deck limit', async (t) => {
  const queries = mockDeckPool(t, { count: MAX_DECKS_PER_USER });
  await assert.rejects(restoreDeck('u', 'd'), { status: 409 });
  assert.equal(queries.at(-1).sql, 'ROLLBACK');
  assert.ok(!queries.some(({ sql }) => sql.startsWith('UPDATE decks SET deleted_at = NULL')));
});
