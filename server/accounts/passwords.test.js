import assert from 'node:assert/strict';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { login } from './passwords.js';
import { hashPasswordAsync } from './core.js';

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

test('a password changed after verification cannot create a session', async (t) => {
  const previous = { url: process.env.DATABASE_URL, domains: process.env.ALLOWED_EMAIL_DOMAINS };
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  process.env.ALLOWED_EMAIL_DOMAINS = '@gimb.org';
  t.after(() => {
    for (const [key, value] of [['DATABASE_URL', previous.url], ['ALLOWED_EMAIL_DOMAINS', previous.domains]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const salt = 'test-salt';
  const oldHash = await hashPasswordAsync('old-password', salt);
  const newHash = await hashPasswordAsync('new-password', salt);
  const pool = getPool();
  const statements = [];
  t.mock.method(pool, 'query', async () => ({
    rows: [{ id: 'u', email: 'student@gimb.org', password_hash: oldHash, password_salt: salt }],
  }));
  t.mock.method(pool, 'connect', async () => ({
    async query(sql, params = []) {
      statements.push(sql);
      if (sql.includes('FOR UPDATE')) {
        assert.deepEqual(params, ['u', oldHash, salt]);
        return { rows: params[1] === newHash ? [{ id: 'u' }] : [] };
      }
      return { rows: [] };
    },
    release() {},
  }));
  await assert.rejects(login('student@gimb.org', 'old-password'), { status: 401 });
  assert.ok(statements.includes('ROLLBACK'));
  assert.ok(!statements.some((sql) => sql.includes('INSERT INTO sessions')));
});

test('a successful login inserts the session while holding the user lock', async (t) => {
  const previous = { url: process.env.DATABASE_URL, domains: process.env.ALLOWED_EMAIL_DOMAINS };
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  process.env.ALLOWED_EMAIL_DOMAINS = '@gimb.org';
  t.after(() => {
    for (const [key, value] of [['DATABASE_URL', previous.url], ['ALLOWED_EMAIL_DOMAINS', previous.domains]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const salt = 'test-salt';
  const hash = await hashPasswordAsync('correct-password', salt);
  const pool = getPool();
  const statements = [];
  t.mock.method(pool, 'query', async () => ({
    rows: [{ id: 'u', email: 'student@gimb.org', password_hash: hash, password_salt: salt }],
  }));
  t.mock.method(pool, 'connect', async () => ({
    async query(sql) {
      statements.push(sql);
      if (sql.startsWith('SELECT id FROM users')) return { rows: [{ id: 'u' }] };
      if (sql.startsWith('SELECT id, email, tokens')) return {
        rows: [{ id: 'u', email: 'student@gimb.org', tokens: 10, tokens_updated_at: Date.now() }],
      };
      return { rows: [] };
    },
    release() {},
  }));
  const result = await login('student@gimb.org', 'correct-password');
  assert.match(result.token, /^[a-f0-9]{64}$/);
  assert.equal(statements[0], 'BEGIN');
  assert.match(statements[1], /FOR UPDATE/);
  assert.match(statements[2], /INSERT INTO sessions/);
  assert.equal(statements[3], 'COMMIT');
});
