import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { getPool } from '../database/core.js';
import { handleChatMessage } from './tutor.js';

test('search preserves card-action retries, suggestions, credits and persisted citations', async (t) => {
  const previous = {
    key: process.env.DEEPSEEK_API_KEY,
    base: process.env.DEEPSEEK_BASE_URL,
    database: process.env.DATABASE_URL,
  };
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.DEEPSEEK_BASE_URL = 'https://example.test';
  process.env.DATABASE_URL = 'postgresql://localhost/znam_test';
  t.after(() => {
    for (const [name, value] of [
      ['DEEPSEEK_API_KEY', previous.key],
      ['DEEPSEEK_BASE_URL', previous.base],
      ['DATABASE_URL', previous.database],
    ]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const pool = getPool();
  const saved = [];
  const queries = [];
  let regenerating = false;
  let imageHistory = null;
  t.mock.method(pool, 'query', async (sql, params = []) => {
    if (sql.includes('INSERT INTO rate_limits')) return { rows: [{ count: 1 }] };
    if (sql.startsWith('UPDATE messages m')) {
      saved.push(params);
      return {
        rows: [{
          id: params[0],
          role: 'assistant',
          text: params[3],
          reasoning: params[4],
          deck_action: params[5] ? JSON.parse(params[5]) : null,
          suggestions: params[6] ? JSON.parse(params[6]) : null,
          citations: params[7] ? JSON.parse(params[7]) : null,
          server_tool_calls: params[8] ? JSON.parse(params[8]) : null,
          pending: false,
        }],
      };
    }
    if (sql.includes('FROM messages m JOIN chats')) {
      if (imageHistory) return { rows: imageHistory };
      if (regenerating) {
        return { rows: [{ id: 'question', role: 'user', text: 'Original question' }] };
      }
      return {
        rows: [
          ...(saved.length ? [{
            id: 'assistant-message',
            role: 'assistant',
            text: saved[0][3],
            citations: saved[0][7] ? JSON.parse(saved[0][7]) : null,
            server_tool_calls: JSON.parse(saved[0][8]),
          }] : []),
          { id: 'user-message', role: 'user', text: 'Vprašanje' },
        ],
      };
    }
    return { rows: [] };
  });
  t.mock.method(pool, 'connect', async () => ({
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.startsWith('SELECT 1 FROM chats')) return { rows: [{}] };
      if (sql.startsWith('SELECT tokens')) return { rows: [{ tokens: 10, tokens_updated_at: Date.now() }] };
      if (sql.includes('FROM messages target')) {
        return { rows: [{
          position: 1, target_id: 'answer', user_id: 'question', user_role: 'user',
          user_position: 0,
          user_text: 'Original question', user_image: null,
        }] };
      }
      if (sql.startsWith('SELECT COALESCE(MAX(position)')) return { rows: [{ next: 1 }] };
      if (sql.includes('INSERT INTO messages') && params[2] === 'assistant') saved.push(params);
      return { rows: [] };
    },
    release() {},
  }));

  const call = (delta, extra = {}) => ({ choices: [{ index: 0, delta, ...extra }] });
  const oldCitation = { type: 'url_citation', url_citation: { url: 'https://old.example/', title: 'Old' } };
  const citation = { type: 'url_citation', url_citation: { url: 'https://example.org/', title: 'Vir' } };
  const specialCitation = { type: 'url_citation', url_citation: { url: 'https://example.org/a(b)', title: 'Vir [A]' } };
  const toolCalls = [{ index: 0, calls: [{
    id: 'search-1',
    type: 'deepseek_web_search',
    status: 'completed',
    action: { type: 'search', queries: ['Vprašanje'] },
  }] }];
  const responses = [
    [
      call({ content: 'Pripravljam. <deck_action>{}</deck_action>' }),
      call({ annotations: [oldCitation], server_tool_calls: toolCalls }, { finish_reason: 'stop' }),
    ],
    [
      call({}, { server_tool_event: { type: 'call_started', step: 0, call: { index: 0 } } }),
      call({}, { server_tool_event: { type: 'call_completed', step: 0, call: { index: 0, status: 'completed' } } }),
      call({ content: 'Pripravljam. <deck_action>{"type":"add_cards","cards":[{"front":"A","back":"B"}]}</deck_action>' }),
      call({ annotations: [citation, specialCitation], server_tool_calls: toolCalls }, { finish_reason: 'stop' }),
    ],
    [
      call({ content: 'Razlaga.<suggestions>{"suggestions":["Primer?","Še več?"]}</suggestions>' }),
      call({}, { finish_reason: 'stop' }),
    ],
    [
      call({ content: 'Pripravljam. <deck_action>{}</deck_action>' }),
      call({}, { finish_reason: 'stop' }),
    ],
    [
      call({ content: 'Razlaga.<suggestions>{"suggestions":["Primer?","Še več?"]}</suggestions>' }),
      call({}, { finish_reason: 'stop' }),
    ],
    [
      call({ content: 'New answer' }),
      call({}, { finish_reason: 'stop' }),
    ],
  ];
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    requests.push(JSON.parse(init.body));
    const body = responses.shift().map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n';
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  });

  const send = async (extra = {}) => {
    const req = Readable.from([JSON.stringify({ text: 'Vprašanje', ...extra })]);
    req.headers = {};
    const lines = [];
    const res = {
      setHeader() {},
      write(line) { lines.push(JSON.parse(line)); },
      end() {},
    };
    await handleChatMessage(req, res, { id: 'user' }, 'chat');
    return lines;
  };

  const searched = await send();
  const accepted = searched.find((event) => event.type === 'tokens');
  assert.equal(accepted.userMessage.role, 'user');
  assert.equal(typeof accepted.userMessage.id, 'string');
  assert.equal(typeof accepted.assistantMessageId, 'string');
  assert.equal(accepted.tokens, 9);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests.map((request) => request.tools), [
    [{ type: 'deepseek_web_search' }],
    [{ type: 'deepseek_web_search' }],
  ]);
  assert.ok(searched.some((event) => event.type === 'retry'));
  assert.deepEqual(searched.filter((event) => event.type === 'search_status').map((event) => event.active), [true, false]);
  const streamedText = searched.slice(searched.findIndex((event) => event.type === 'retry') + 1)
    .filter((event) => event.type === 'text').map((event) => event.delta).join('');
  assert.doesNotMatch(streamedText, /Viri:/);
  assert.deepEqual(searched.find((event) => event.type === 'citations').citations, [
    { url: 'https://example.org/', title: 'Vir' },
    { url: 'https://example.org/a(b)', title: 'Vir [A]' },
  ]);
  assert.equal(searched.find((event) => event.type === 'done').deckAction.type, 'add_cards');
  assert.equal(searched.find((event) => event.type === 'done').tokens, 9);
  assert.equal(saved[0][3], streamedText);
  assert.deepEqual(JSON.parse(saved[0][7]), [
    { url: 'https://example.org/', title: 'Vir' },
    { url: 'https://example.org/a(b)', title: 'Vir [A]' },
  ]);
  assert.deepEqual(JSON.parse(saved[0][8]), toolCalls);

  const ordinary = await send({ webSearch: false });
  assert.deepEqual(requests[2].tools, [{ type: 'deepseek_web_search' }]);
  const priorAnswer = requests[2].messages.find((message) => message.role === 'assistant');
  assert.match(priorAnswer.content, /Viri tega odgovora/);
  assert.match(priorAnswer.content, /https:\/\/example\.org\//);
  assert.ok(priorAnswer.content.startsWith(saved[0][3]));
  assert.match(priorAnswer.content, /spletno iskanje je bilo izvedeno/);
  assert.match(priorAnswer.content, /ne pomeni, da je bila vsaka navedena stran odprta/);
  assert.deepEqual(priorAnswer.server_tool_calls, toolCalls);
  assert.deepEqual(ordinary.find((event) => event.type === 'suggestions').suggestions, ['Primer?', 'Še več?']);
  assert.equal(ordinary.find((event) => event.type === 'done').tokens, 9);
  assert.equal(saved[1][7], null);
  assert.match(requests[2].messages[0].content, /<suggestions>/);

  const disabled = await send({ suggestionsEnabled: false });
  assert.ok(disabled.some((event) => event.type === 'retry'));
  assert.doesNotMatch(requests[3].messages[0].content, /<suggestions>/);
  assert.doesNotMatch(requests[4].messages[0].content, /<suggestions>/);
  assert.equal(disabled.some((event) => event.type === 'suggestions'), false);
  assert.doesNotMatch(disabled.filter((event) => event.type === 'text').map((event) => event.delta).join(''), /<suggestions>/);
  assert.equal(saved[2][6], null);
  regenerating = true;
  const previousQueryCount = queries.length;
  const events = await send({ regenerateMessageId: 'answer', text: 'Injected text' });
  const aiRequest = requests[5];
  const regenerateQueries = queries.slice(previousQueryCount);
  assert.equal(events.find((event) => event.type === 'tokens').userMessage.text, 'Original question');
  assert.equal(events.find((event) => event.type === 'done').tokens, 9);
  assert.ok(aiRequest.messages.some((message) =>
    message.role === 'user' && message.content.some((block) => block.text === 'Original question')
  ));
  assert.ok(!JSON.stringify(aiRequest.messages).includes('Injected text'));
  assert.ok(regenerateQueries.some(({ sql, params }) => sql.startsWith('DELETE FROM messages') && params[2] === 'answer'));
  assert.ok(!regenerateQueries.some(({ sql, params }) => sql.startsWith('INSERT INTO messages') && params[2] === 'user'));
  assert.ok(saved.some((params) => params[3] === 'New answer'));

  const image = `data:image/jpeg;base64,${'a'.repeat(16001)}`;
  imageHistory = [
    { id: 'question', role: 'user', text: '', image },
    { id: 'pending', role: 'assistant', text: '', pending: true },
  ];
  responses.push([call({ content: 'Slika' }), call({}, { finish_reason: 'stop' })]);
  const imageEvents = await send({ text: '', image });
  assert.deepEqual(requests[6].messages.slice(1), [
    { role: 'user', content: [{ type: 'image_url', image_url: { url: image } }] },
  ]);
  assert.ok(imageEvents.some((event) => event.type === 'done'));

  const searchCall = {
    index: 0,
    type: 'deepseek_web_search',
    status: 'completed',
    action: { type: 'search', queries: ['Novice'] },
    sources: [
      { url: 'https://news.example/article', title: 'Novice' },
      { url: 'javascript:alert(1)', title: 'Unsafe' },
    ],
  };
  responses.push([
    call({}, { server_tool_event: { type: 'call_completed', step: 0, call: searchCall } }),
    call({ content: 'Novice.<suggestions>["Kaj je novo?","Kdaj je bilo?"]</suggestions>' }),
    call({ server_tool_calls: [{ index: 0, calls: [searchCall] }] }, { finish_reason: 'stop' }),
  ]);
  const noCitationEvents = await send();
  assert.deepEqual(noCitationEvents.find((event) => event.type === 'citations'), {
    type: 'citations',
    citations: [],
    searched: true,
  });
  assert.equal(saved.at(-1)[7], null);
  assert.equal(noCitationEvents.find((event) => event.type === 'done').assistantMessage.pending, false);

  responses.push([
    call({}, { server_tool_event: { type: 'call_completed', step: 0, call: searchCall } }),
    call({ content: 'Povzetek.', annotations: [citation] }),
    call({ server_tool_calls: [{ index: 0, calls: [searchCall] }] }, { finish_reason: 'stop' }),
  ]);
  const citedEvents = await send();
  assert.deepEqual(citedEvents.find((event) => event.type === 'citations').citations, [
    { url: 'https://example.org/', title: 'Vir' },
  ]);
  assert.deepEqual(JSON.parse(saved.at(-1)[7]), citedEvents.find((event) => event.type === 'citations').citations);

  responses.push([
    call({ content: 'Razlaga.\n\n    ["Kaj točno dela KIZAT?", "Kje lahko izvem več o KIZAT?"]' }),
    call({}, { finish_reason: 'stop' }),
  ]);
  const untagged = await send();
  assert.equal(untagged.filter((event) => event.type === 'text').map((event) => event.delta).join(''), 'Razlaga.\n\n');
  assert.deepEqual(untagged.find((event) => event.type === 'suggestions').suggestions, [
    'Kaj točno dela KIZAT?', 'Kje lahko izvem več o KIZAT?',
  ]);
  assert.deepEqual(JSON.parse(saved.at(-1)[6]), untagged.find((event) => event.type === 'suggestions').suggestions);

  responses.push([
    call({ content: 'Razlaga.\n\n~~~' }),
    call({ content: 'json\n["Kdaj je Rok Potočnik postal direktor?",' }),
    call({ content: ' "Kdo je lastnik podjetja KATIZ?"]\n~~~' }),
    call({}, { finish_reason: 'stop' }),
  ]);
  const fenced = await send();
  assert.equal(fenced.filter((event) => event.type === 'text').map((event) => event.delta).join(''), 'Razlaga.\n\n');
  assert.deepEqual(fenced.find((event) => event.type === 'suggestions').suggestions, [
    'Kdaj je Rok Potočnik postal direktor?', 'Kdo je lastnik podjetja KATIZ?',
  ]);
  assert.deepEqual(JSON.parse(saved.at(-1)[6]), fenced.find((event) => event.type === 'suggestions').suggestions);

  responses.push([call({ content: 'Shranjeno kljub prekinitvi.' }), call({}, { finish_reason: 'stop' })]);
  const disconnected = Readable.from([JSON.stringify({ text: 'Vprašanje' })]);
  disconnected.headers = {};
  await handleChatMessage(disconnected, {
    setHeader() {},
    write() { throw new Error('connection closed'); },
    end() {},
  }, { id: 'user' }, 'chat');
  assert.equal(saved.at(-1)[3], 'Shranjeno kljub prekinitvi.');
});
