import assert from 'node:assert/strict';
import test from 'node:test';
import { addMessage, listMessages } from './chats.js';
import { getPool } from './core.js';

test('stores and reloads assistant recommended replies', async (t) => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  const pool = getPool();
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  let inserted;
  const client = {
    async query(sql, params = []) {
      if (sql.startsWith('SELECT 1 FROM chats')) return { rows: [{}] };
      if (sql.startsWith('SELECT COALESCE(MAX(position)')) return { rows: [{ next: 0 }] };
      if (sql.startsWith('INSERT INTO messages')) {
        inserted = { sql, params };
      }
      return { rows: [] };
    },
    release() {},
  };
  t.mock.method(pool, 'connect', async () => client);
  t.mock.method(pool, 'query', async (sql) => {
    assert.match(sql, /m\.suggestions/);
    return {
      rows: [
        {
          id: 'assistant-message',
          role: 'assistant',
          text: 'Answer',
          image: null,
          reasoning: null,
          deck_action: null,
          deck_action_decision: null,
          deck_action_applied: null,
          suggestions: ['Explain more?', 'Give an example?'],
          citations: [{ url: 'https://example.org/', title: 'Source' }],
          server_tool_calls: [{ index: 0, calls: [] }],
        },
      ],
    };
  });

  const message = {
    role: 'assistant',
    text: 'Answer',
    suggestions: ['Explain more?', 'Give an example?'],
    citations: [{ url: 'https://example.org/', title: 'Source' }],
    serverToolCalls: [{ index: 0, calls: [] }],
  };
  const saved = await addMessage('user', 'chat', message);
  const [reloaded] = await listMessages('user', 'chat');

  assert.match(inserted.sql, /suggestions/);
  assert.equal(inserted.params[7], JSON.stringify(message.suggestions));
  assert.deepEqual(saved.suggestions, message.suggestions);
  assert.deepEqual(reloaded.suggestions, message.suggestions);
  assert.equal(inserted.params[10], JSON.stringify(message.citations));
  assert.equal(inserted.params[11], JSON.stringify(message.serverToolCalls));
  assert.deepEqual(saved.citations, message.citations);
  assert.deepEqual(reloaded.citations, message.citations);
  assert.deepEqual(reloaded.serverToolCalls, message.serverToolCalls);
});
