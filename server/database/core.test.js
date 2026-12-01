import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool, initDb } from './core.js';

test('initialization shares work, retries failures, and limits database round trips', async (t) => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  const pool = getPool();
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  let fail = true;
  const query = t.mock.method(pool, 'query', async () => {
    if (fail) throw new Error('database unavailable');
    return { rows: [] };
  });

  await assert.rejects(initDb(), /database unavailable/);
  fail = false;
  const first = initDb();
  const second = initDb();
  assert.equal(first, second);
  await Promise.all([first, second]);
  assert.equal(query.mock.callCount(), 19);
  await initDb();
  assert.equal(query.mock.callCount(), 19);
});
