import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { handleDeckRoutes } from './deck-routes.js';
import { handleShareRoutes } from './share-routes.js';
import { handleAccountRoutes } from './auth-routes.js';
import { handleChatRoutes } from './chat-routes.js';
import { parseApiRequest } from './route-request.js';

function makeResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(payload) {
      this.body = JSON.parse(payload);
    },
  };
}

test('parses local API paths and normalizes the HTTP method', () => {
  const parsed = parseApiRequest({ url: '/api/decks/deck-1/cards', method: 'post' });

  assert.deepEqual(parsed.segments, ['decks', 'deck-1', 'cards']);
  assert.equal(parsed.method, 'POST');
});

test('extracted deck and sharing routes reject unauthenticated requests', async () => {
  for (const [handler, seg] of [
    [handleDeckRoutes, ['decks']],
    [handleShareRoutes, ['shares']],
  ]) {
    const res = makeResponse();
    const handled = await handler({
      req: {},
      res,
      seg,
      method: 'GET',
      user: null,
    });

    assert.equal(handled, true);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'Prijavi se.');
  }
});

test('install prompt claim requires an authenticated user', async () => {
  const res = makeResponse();
  const handled = await handleAccountRoutes({
    req: {},
    res,
    seg: ['me', 'install-prompt'],
    method: 'POST',
    user: null,
  });

  assert.equal(handled, true);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'Prijavi se.');
});

test('boot route requires an authenticated user', async () => {
  const res = makeResponse();
  const handled = await handleAccountRoutes({
    req: {},
    res,
    seg: ['boot'],
    method: 'GET',
    user: null,
  });

  assert.equal(handled, true);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'Prijavi se.');
});

test('deck action decisions require an authenticated user', async () => {
  const res = makeResponse();
  const handled = await handleChatRoutes({
    req: {},
    res,
    seg: ['chats', 'chat-1', 'messages', 'message-1', 'deck-action-decision'],
    method: 'POST',
    user: null,
  });

  assert.equal(handled, true);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error, 'Prijavi se.');
});

test('chat rename rejects a blank title', async () => {
  const req = Readable.from([JSON.stringify({ title: '   ' })]);
  const res = makeResponse();
  const handled = await handleChatRoutes({
    req,
    res,
    seg: ['chats', 'chat-1'],
    method: 'PATCH',
    user: { id: 'user-1' },
  });

  assert.equal(handled, true);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'Ime pogovora ne sme biti prazno.');
});

test('uses the forwarded path provided by the Vercel rewrite', () => {
  const parsed = parseApiRequest({
    url: '/api?__path=chats%2Fchat-1%2Fmessages',
    method: 'POST',
  });

  assert.deepEqual(parsed.segments, ['chats', 'chat-1', 'messages']);
  assert.equal(parsed.method, 'POST');
});
