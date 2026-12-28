import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import { getPool } from '../database/core.js';
import { handleShareRoutes } from './share-routes.js';
import { handleChatRoutes } from './chat-routes.js';

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = JSON.parse(body); },
  };
}

test('sharing returns the same response for missing and existing recipients', async (t) => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  const pool = getPool();
  t.mock.method(pool, 'query', async (sql, params) => {
    if (sql.includes('INSERT INTO rate_limits')) return { rows: [{ count: 1 }] };
    if (sql.includes('SELECT id, email FROM users')) {
      return { rows: params[0] === 'known@example.org' ? [{ id: 'target', email: params[0] }] : [] };
    }
    return { rows: [] };
  });
  t.mock.method(pool, 'connect', async () => ({
    async query(sql) {
      if (sql.startsWith('SELECT id FROM decks')) return { rows: [{ id: 'deck' }] };
      return { rows: [] };
    },
    release() {},
  }));
  async function share(email) {
    const req = Readable.from([JSON.stringify({ deckId: 'deck', email })]);
    const res = response();
    assert.equal(await handleShareRoutes({ req, res, seg: ['shares'], method: 'POST', user: { id: 'u' } }), true);
    return [res.statusCode, res.body];
  }
  assert.deepEqual(await share('known@example.org'), await share('missing@example.org'));
});

test('the standalone AI title route is unavailable', async () => {
  assert.equal(await handleChatRoutes({
    seg: ['chats', 'chat', 'title'], method: 'POST', user: { id: 'u' },
  }), false);
});
