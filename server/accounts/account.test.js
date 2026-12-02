import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { spendTokensForTutorMessage } from './account.js';

function mockAccountPool(t, { editPosition = 3, editExists = true } = {}) {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  const pool = getPool();
  const queries = [];
  const client = {
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.startsWith('SELECT 1 FROM chats')) return { rows: [{}] };
      if (sql.startsWith('SELECT tokens')) {
        return { rows: [{ tokens: 10, tokens_updated_at: Date.now() }] };
      }
      if (sql.includes('SELECT m.position')) {
        return { rows: editExists ? [{ position: editPosition }] : [] };
      }
      return { rows: [] };
    },
    release() {},
  };
  t.mock.method(pool, 'connect', async () => client);
  return queries;
}

test('editing a tutor message replaces it and removes all later progress atomically', async (t) => {
  const queries = mockAccountPool(t);
  const result = await spendTokensForTutorMessage(
    'user',
    'chat',
    { role: 'user', text: 'Updated question', image: null },
    'message-to-edit'
  );

  assert.equal(result.message.id, 'message-to-edit');
  assert.equal(result.message.text, 'Updated question');
  assert.ok(
    queries.some(
      ({ sql, params }) =>
        sql.startsWith('DELETE FROM messages') &&
        params[0] === 'chat' &&
        params[1] === 3
    )
  );
  assert.ok(queries.some(({ sql }) => sql.startsWith('UPDATE messages SET text')));
  assert.ok(queries.some(({ sql }) => sql === 'COMMIT'));
  assert.ok(!queries.some(({ sql }) => sql.startsWith('INSERT INTO messages')));
});

test('editing a missing or non-user tutor message leaves history untouched', async (t) => {
  const queries = mockAccountPool(t, { editExists: false });

  await assert.rejects(
    spendTokensForTutorMessage(
      'user',
      'chat',
      { role: 'user', text: 'Updated question', image: null },
      'missing-message'
    ),
    (error) => error.status === 409
  );

  assert.ok(queries.some(({ sql }) => sql === 'ROLLBACK'));
  assert.ok(!queries.some(({ sql }) => sql.startsWith('DELETE FROM messages')));
  assert.ok(!queries.some(({ sql }) => sql.startsWith('UPDATE users SET tokens')));
});
