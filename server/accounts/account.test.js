import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { spendTokensForTutorMessage } from './account.js';

function mockAccountPool(t, { editPosition = 3, editExists = true, regenerateTarget = null, tokens = 10, pending = false } = {}) {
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
      if (sql.startsWith('SELECT 1 FROM messages')) return { rows: pending ? [{}] : [] };
      if (sql.startsWith('SELECT tokens')) {
        return { rows: [{ tokens, tokens_updated_at: Date.now() }] };
      }
      if (sql.includes('FROM messages target')) {
        return { rows: regenerateTarget ? [regenerateTarget] : [] };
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

test('does not charge or alter a chat while another response is pending', async (t) => {
  const queries = mockAccountPool(t, { pending: true });
  await assert.rejects(
    spendTokensForTutorMessage('user', 'chat', { role: 'user', text: 'Question' }),
    (error) => error.status === 409
  );
  assert.ok(queries.some(({ sql }) => sql === 'ROLLBACK'));
  assert.ok(!queries.some(({ sql }) => sql.startsWith('UPDATE users') || sql.startsWith('INSERT INTO messages')));
});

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
  assert.ok(queries.some(({ sql, params }) =>
    sql.includes("VALUES ($1, $2, 'assistant', '', TRUE") &&
    params[2] === 4
  ));
  assert.equal(result.assistantMessage.pending, true);
  assert.equal(typeof result.assistantMessage.id, 'string');
  assert.ok(queries.some(({ sql }) => sql === 'COMMIT'));
  assert.ok(!queries.some(({ sql }) => (
    sql.startsWith('INSERT INTO messages') && !sql.includes("'assistant'")
  )));
});

test('regeneration charges once, keeps the original user message and removes the target and later messages', async (t) => {
  const queries = mockAccountPool(t, {
    regenerateTarget: {
      position: 4,
      target_id: 'answer',
      user_id: 'question',
      user_role: 'user',
      user_position: 3,
      user_text: '',
      user_image: 'data:image/png;base64,abc',
    },
  });
  const result = await spendTokensForTutorMessage(
    'user', 'chat', { role: 'user', text: 'Untrusted replacement' }, null, 'answer'
  );
  assert.equal(result.remaining, 9);
  assert.deepEqual(result.message, {
    id: 'question', role: 'user', text: '', image: 'data:image/png;base64,abc', reasoning: null,
  });
  assert.ok(queries.some(({ sql, params }) =>
    sql.startsWith('DELETE FROM messages') &&
    sql.includes('(position, id) >=') &&
    params[0] === 'chat' && params[1] === 4 && params[2] === 'answer'
  ));
  assert.ok(queries.some(({ sql }) => (
    sql.includes('INSERT INTO messages') && sql.includes("'assistant'")
  )));
  assert.ok(!queries.some(({ sql }) => sql.startsWith('UPDATE messages SET text')));
  assert.ok(queries.some(({ sql }) => sql === 'COMMIT'));
});

test('regeneration rejects missing targets or targets without a preceding user message without charging', async (t) => {
  for (const regenerateTarget of [null, { user_role: 'assistant' }]) {
    await t.test(`target ${regenerateTarget ? 'without user' : 'missing'}`, async (subtest) => {
      const queries = mockAccountPool(subtest, { regenerateTarget });
      await assert.rejects(
        spendTokensForTutorMessage('user', 'chat', { role: 'user' }, null, 'answer'),
        (error) => error.status === 409
      );
      assert.ok(queries.some(({ sql }) => sql === 'ROLLBACK'));
      assert.ok(!queries.some(({ sql }) => sql.startsWith('DELETE FROM messages') || sql.startsWith('UPDATE users SET tokens')));
    });
  }
});

test('regeneration does not remove history when there are insufficient credits', async (t) => {
  const queries = mockAccountPool(t, { tokens: 0 });
  await assert.rejects(
    spendTokensForTutorMessage('user', 'chat', { role: 'user' }, null, 'answer'),
    (error) => error.status === 402
  );
  assert.ok(!queries.some(({ sql }) => sql.startsWith('DELETE FROM messages')));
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
