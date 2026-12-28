import assert from 'node:assert/strict';
import test from 'node:test';
import { sendApiError, assertSameOrigin, appBaseUrl } from './http.js';
import { ApiError } from '../accounts/users.js';

test('state changes require the exact origin, including scheme and port', () => {
  const headers = { host: 'znam.kizat.si', 'x-forwarded-proto': 'https' };
  assert.doesNotThrow(() => assertSameOrigin({ headers: { ...headers, origin: 'https://znam.kizat.si' } }));
  for (const origin of ['https://evil.kizat.si', 'http://znam.kizat.si', 'https://znam.kizat.si:444', 'null', '']) {
    assert.throws(() => assertSameOrigin({ headers: { ...headers, origin } }), { status: 403 });
  }
  assert.doesNotThrow(() => assertSameOrigin({ headers: { ...headers, referer: 'https://znam.kizat.si/nastavitve' } }));
});

test('production password reset URLs do not trust request host', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalUrl = process.env.APP_URL;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.APP_URL;
    assert.equal(appBaseUrl({ headers: { host: 'evil.example', 'x-forwarded-proto': 'https' } }), 'https://znam.kizat.si');
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = originalNodeEnv;
    if (originalUrl === undefined) delete process.env.APP_URL; else process.env.APP_URL = originalUrl;
  }
});

test('reset URL ignores untrusted headers in development and preview', () => {
  const previous = Object.fromEntries(['APP_URL', 'NODE_ENV', 'VERCEL', 'VERCEL_ENV'].map((key) => [key, process.env[key]]));
  try {
    for (const key of Object.keys(previous)) delete process.env[key];
    const request = { headers: { origin: 'https://evil.example', host: 'evil.example', 'x-forwarded-host': 'evil.example' } };
    assert.equal(appBaseUrl(request), 'http://localhost:5173');
    process.env.VERCEL_ENV = 'preview';
    assert.equal(appBaseUrl(request), 'https://znam.kizat.si');
    process.env.APP_URL = 'https://preview.example/';
    assert.equal(appBaseUrl(request), 'https://preview.example');
    for (const invalid of ['https://user@evil.example', 'http://example.org', 'https://example.org/path', 'not a URL']) {
      process.env.APP_URL = invalid;
      assert.throws(() => appBaseUrl(request), /APP_URL/);
    }
    process.env.APP_URL = 'http://localhost:5174';
    assert.equal(appBaseUrl(request), 'http://localhost:5174');
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

function makeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(payload) {
      this.body = payload;
    },
  };
}

test('sendApiError priloži novo stanje kreditov, kadar je na voljo', () => {
  const res = makeResponse();
  sendApiError(res, new ApiError(422, 'V dokumentu ni besedila.'), { tokens: 3 });

  assert.equal(res.statusCode, 422);
  assert.deepEqual(JSON.parse(res.body), {
    error: 'V dokumentu ni besedila.',
    tokens: 3,
  });
});

test('sendApiError brez dodatnih polj ohrani obliko napake', () => {
  const res = makeResponse();
  sendApiError(res, new ApiError(400, 'Neveljavna zahteva.'));

  assert.equal(res.statusCode, 400);
  assert.deepEqual(JSON.parse(res.body), { error: 'Neveljavna zahteva.' });
});
