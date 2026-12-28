import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from './core.js';
import { addCards } from './decks.js';
import { MAX_CARDS_PER_DECK, MAX_CARDS_PER_REQUEST } from '../../shared/deckLimits.js';

function mockDeckClient(t, query) {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  t.mock.method(getPool(), 'connect', async () => ({ query, release() {} }));
}

test('card additions lock the deck and insert a parameterized batch', async (t) => {
  const queries = [];
  mockDeckClient(t, async (sql, params) => {
    queries.push({ sql, params });
    if (sql.startsWith('SELECT 1 FROM decks')) return { rows: [{}] };
    if (sql.startsWith('SELECT COUNT')) return { rows: [{ count: 2, last: 1 }] };
    return { rows: [] };
  });
  const cards = await addCards('u', 'd', [
    { id: 'a', front: 'A', back: 'B' }, { id: 'b', front: 'C', back: 'D' },
  ]);
  assert.equal(cards.length, 2);
  assert.match(queries[1].sql, /FOR UPDATE/);
  const insert = queries.find(({ sql }) => sql.startsWith('INSERT INTO cards'));
  assert.match(insert.sql, /\$14/);
  assert.equal(insert.params.length, 14);
  assert.equal(insert.params[6], 2);
  assert.equal(insert.params[13], 3);
  assert.equal(queries.at(-1).sql, 'COMMIT');
});

test('full decks and oversized requests are rejected', async (t) => {
  const queries = [];
  mockDeckClient(t, async (sql) => {
    queries.push(sql);
    if (sql.startsWith('SELECT 1 FROM decks')) return { rows: [{}] };
    if (sql.startsWith('SELECT COUNT')) return { rows: [{ count: MAX_CARDS_PER_DECK, last: 999 }] };
    return { rows: [] };
  });
  await assert.rejects(addCards('u', 'd', [{ front: 'a', back: 'b' }]), { status: 409 });
  assert.equal(queries.some(sql => sql.startsWith('INSERT INTO cards')), false);
  assert.equal(queries.at(-1), 'ROLLBACK');
  await assert.rejects(addCards('u', 'd', Array(MAX_CARDS_PER_REQUEST + 1).fill({})), { status: 400 });
});
