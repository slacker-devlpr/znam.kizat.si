import assert from 'node:assert/strict';
import test from 'node:test';
import { sendApiError } from './http.js';
import { ApiError } from '../accounts/users.js';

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
