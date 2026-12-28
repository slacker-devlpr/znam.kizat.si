import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { getUserWithTokens } from './sessions.js';
import { deleteAccount, spendTokensForTutorMessage } from './account.js';
import { hashPassword, DAY_MS } from './core.js';

function mockClient(t, query) {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  const client = { query, release() {} };
  t.mock.method(getPool(), 'connect', async () => client);
  return client;
}

test('profile top ups lock the balance and normalize bigint timestamps', async (t) => {
  const queries = [];
  const timestamp = Date.now();
  mockClient(t, async (sql, params) => {
    queries.push({ sql, params });
    if (sql.startsWith('SELECT id, email')) return {
      rows: [{ id: 'u', email: 'u@example.org', tokens: 9, tokens_updated_at: String(timestamp) }],
    };
    return { rows: [] };
  });
  assert.equal((await getUserWithTokens('u')).tokens, 9);
  assert.match(queries[1].sql, /FOR UPDATE/);
  assert.equal(queries.some(({ sql }) => sql.startsWith('UPDATE users')), false);
});

test('daily top up is persisted while holding the user lock', async (t) => {
  const queries = [];
  mockClient(t, async (sql, params) => {
    queries.push({ sql, params });
    if (sql.startsWith('SELECT id, email')) return {
      rows: [{ id: 'u', tokens: 9, tokens_updated_at: String(Date.now() - DAY_MS - 1000) }],
    };
    return { rows: [] };
  });
  assert.equal((await getUserWithTokens('u')).tokens, 15);
  assert.match(queries[1].sql, /FOR UPDATE/);
  assert.equal(queries[2].params[0], 15);
  assert.equal(queries.at(-1).sql, 'COMMIT');
});

test('account deletion rejects a wrong password before deleting data', async (t) => {
  const queries = [];
  mockClient(t, async (sql) => {
    queries.push(sql);
    if (sql.startsWith('SELECT email')) return {
      rows: [{ email: 'u@example.org', password_salt: 'salt', password_hash: hashPassword('correct-password', 'salt') }],
    };
    return { rows: [] };
  });
  await assert.rejects(deleteAccount('u', 'wrong-password'), { status: 401 });
  assert.match(queries[1], /FOR UPDATE/);
  assert.equal(queries.some(sql => /^(DELETE|INSERT)/.test(sql)), false);
  assert.equal(queries.at(-1), 'ROLLBACK');
});

test('only the first inserted tutor message is eligible for a title', async (t) => {
  let next = 0;
  mockClient(t, async (sql) => {
    if (sql.startsWith('SELECT 1 FROM chats')) return { rows: [{}] };
    if (sql.startsWith('SELECT 1 FROM messages')) return { rows: [] };
    if (sql.startsWith('SELECT tokens, tokens_updated_at')) return {
      rows: [{ tokens: 10, tokens_updated_at: String(Date.now()) }],
    };
    if (sql.startsWith('SELECT COALESCE(MAX(position)')) return { rows: [{ next }] };
    return { rows: [] };
  });
  const first = await spendTokensForTutorMessage('u', 'c', { role: 'user', text: 'Hello' });
  assert.equal(first.firstMessage, true);
  assert.equal(first.remaining, 9);
  next = 2;
  const second = await spendTokensForTutorMessage('u', 'c', { role: 'user', text: 'Again' });
  assert.equal(second.firstMessage, false);
});
