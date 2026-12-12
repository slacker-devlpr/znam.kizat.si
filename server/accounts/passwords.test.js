import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { login } from './passwords.js';

function mockLoginPool(t) {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  const pool = getPool();
  const queries = [];
  t.mock.method(pool, 'query', async (sql, params = []) => {
    queries.push({ sql, params });
    return { rows: [] };
  });
  return queries;
}

test('login records an unsupported email before rejecting it', async (t) => {
  const previousDomains = process.env.ALLOWED_EMAIL_DOMAINS;
  process.env.ALLOWED_EMAIL_DOMAINS = '@gimb.org';
  t.after(() => {
    if (previousDomains === undefined) delete process.env.ALLOWED_EMAIL_DOMAINS;
    else process.env.ALLOWED_EMAIL_DOMAINS = previousDomains;
  });

  const queries = mockLoginPool(t);
  await assert.rejects(
    login('  Student@Example.com  ', 'password'),
    (error) =>
      error.status === 400 &&
      error.code === 'school_not_allowed'
  );

  const insert = queries.find(({ sql }) => sql.includes('INSERT INTO unsupported_emails'));
  assert.ok(insert);
  assert.equal(insert.params[0], 'student@example.com');
  assert.ok(!queries.some(({ sql }) => sql.includes('FROM users')));
});
