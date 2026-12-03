import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCardsJson, buildCardsRetryInput, buildTutorSystemPrompt, streamTutor, streamCardTutor, toApiMessages } from './ai.js';
import { buildAiInput, MAX_AI_INPUT_CHARS, MAX_IMAGE_CHARS } from '../api/validation.js';
import { extractCitations } from '../api/tutor.js';
import { readNdjsonStream } from '../../src/features/study/shared/lib/ndjson.js';

test('tutor search is automatic and preserves streaming, citations and card tutoring', async (t) => {
  const previousKey = process.env.DEEPSEEK_API_KEY;
  const previousUrl = process.env.DEEPSEEK_BASE_URL;
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.DEEPSEEK_BASE_URL = 'https://example.test';
  t.after(() => {
    if (previousKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = previousKey;
    if (previousUrl === undefined) delete process.env.DEEPSEEK_BASE_URL;
    else process.env.DEEPSEEK_BASE_URL = previousUrl;
  });

  const toolCalls = [{ index: 0, calls: [{ id: 'tool-1', type: 'deepseek_web_search' }] }];
  const annotations = [{ type: 'url_citation', url_citation: { url: 'https://example.org/a', title: 'Vir' } }];
  const requests = [];
  let chunks = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    requests.push(JSON.parse(init.body));
    const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n';
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  });
  const choice = (delta, extra = {}) => ({ choices: [{ index: 0, delta, ...extra }] });
  const collect = async () => {
    const output = [];
    for await (const chunk of streamTutor([{ role: 'user', text: 'Vprašanje' }])) {
      output.push(chunk);
    }
    return output;
  };

  chunks = [
    choice({ reasoning_content: 'Razmislek' }),
    choice({}, { server_tool_event: { type: 'call_started', step: 0, call: { index: 0 } } }),
    choice({}, { server_tool_event: { type: 'call_completed', step: 0, call: { index: 0, status: 'completed' } } }),
    choice({ content: 'Odgovor' }),
    choice({ annotations, server_tool_calls: toolCalls }),
    choice({}, { finish_reason: 'stop' }),
  ];
  assert.deepEqual(await collect(), [
    { type: 'reasoning', delta: 'Razmislek' },
    { type: 'search_status', active: true },
    { type: 'search_status', active: false },
    { type: 'text', delta: 'Odgovor' },
    { type: 'search_result', annotations, serverToolCalls: toolCalls, searchResults: [], searched: true },
  ]);
  assert.deepEqual(requests[0].tools, [{ type: 'deepseek_web_search' }]);
  assert.equal(requests[0].max_tokens, 16384);
  assert.deepEqual(requests[0].thinking, { type: 'enabled' });
  const history = buildAiInput([{ role: 'assistant', text: 'Odgovor', serverToolCalls: toolCalls }]);
  assert.deepEqual(toApiMessages(history)[0].server_tool_calls, toolCalls);

  chunks = [choice({ content: 'Običajen odgovor' }), choice({}, { finish_reason: 'stop' })];
  assert.deepEqual(await collect(), [
    { type: 'text', delta: 'Običajen odgovor' },
    { type: 'search_result', annotations: [], serverToolCalls: null, searchResults: [], searched: false },
  ]);
  assert.deepEqual(requests[1].tools, [{ type: 'deepseek_web_search' }]);
  const cardOutput = [];
  for await (const chunk of streamCardTutor(
    { front: 'A', back: 'B', visibleSide: 'front', revealed: false },
    [{ role: 'user', text: 'Namig?' }]
  )) cardOutput.push(chunk);
  assert.deepEqual(cardOutput, [{ type: 'text', delta: 'Običajen odgovor' }]);
  assert.equal('tools' in requests[2], false);

  chunks = [
    choice({}, { server_tool_event: { type: 'call_completed', step: 0, call: { index: 0, status: 'failed' } } }),
    choice({}, { finish_reason: 'stop' }),
  ];
  assert.ok((await collect()).some((chunk) => chunk.type === 'search_error'));
  chunks = [
    choice({}, { finish_reason: 'tool_calls' }),
    choice({ content: 'Nadaljevanje iskanja' }),
    choice({}, { finish_reason: 'stop' }),
  ];
  assert.ok((await collect()).some((chunk) => (
    chunk.type === 'text' && chunk.delta === 'Nadaljevanje iskanja'
  )));
  chunks = [choice(undefined, { finish_reason: 'stop' })];
  assert.deepEqual(await collect(), [
    { type: 'search_result', annotations: [], serverToolCalls: null, searchResults: [], searched: false },
  ]);
  chunks = [choice({ content: 'Delni odgovor' })];
  await assert.rejects(collect(), /prekinjen/);
  chunks = [
    choice({ content: 'Delni odgovor' }),
    choice({}, { finish_reason: 'length' }),
  ];
  const truncated = await collect();
  assert.deepEqual(truncated, [
    { type: 'text', delta: 'Delni odgovor' },
    { type: 'search_truncated' },
    { type: 'search_result', annotations: [], serverToolCalls: null, searchResults: [], searched: false },
  ]);

  chunks = [choice({ content: 'Nepopoln namig' })];
  await assert.rejects(async () => {
    for await (const _chunk of streamCardTutor(
      { front: 'A', back: 'B', visibleSide: 'front', revealed: false },
      [{ role: 'user', text: 'Namig?' }]
    )) { /* consume */ }
  }, /prekinjen/);
});

test('citations only contain unique, safe web links', () => {
  assert.deepEqual(extractCitations([
    { type: 'url_citation', url_citation: { url: 'https://example.org/a', title: 'Vir' } },
    { type: 'url_citation', url_citation: { url: 'https://example.org/a', title: 'Podvojen' } },
    { type: 'url_citation', url_citation: { url: 'javascript:alert(1)' } },
    { type: 'url_citation', url_citation: { url: 'https://user:pass@example.org/' } },
    { type: 'url_citation', url_citation: { url: 'https://example.net/', title: '' } },
  ]), [
    { url: 'https://example.org/a', title: 'Vir' },
    { url: 'https://example.net/', title: 'example.net' },
  ]);
});

test('adds saved sources to their assistant answer in model history', () => {
  const citations = [
    { title: 'Prvi "vir"', url: 'https://example.org/a' },
    { title: 'Drugi vir', url: 'https://example.net/' },
  ];
  const original = [
    { role: 'assistant', text: 'Razlaga.', citations },
    { role: 'user', text: 'Od kod to veš?' },
  ];
  const history = buildAiInput(original);
  const apiMessages = toApiMessages(history);

  assert.equal(
    apiMessages[0].content,
    `Razlaga.\n\nViri tega odgovora (naslovi in povezave, ne vsebina strani): ${JSON.stringify(citations)}`
  );
  assert.equal(original[0].text, 'Razlaga.');
  assert.equal(apiMessages[1].content[0].text, 'Od kod to veš?');
  assert.equal(buildAiInput([{ role: 'assistant', text: 'Brez virov.' }])[0].text, 'Brez virov.');
  const searchResults = buildAiInput([{
    role: 'assistant',
    text: 'Razlaga.',
    citations: [{ ...citations[0], cited: false }],
  }])[0].text;
  assert.match(searchResults, /Rezultati spletnega iskanja \(niso nujno uporabljeni/);

  const longHistory = buildAiInput([
    { role: 'assistant', text: 'a'.repeat(MAX_AI_INPUT_CHARS - 85), citations },
    { role: 'user', text: 'Nadaljuj.' },
  ]);
  assert.deepEqual(longHistory.map((message) => message.role), ['assistant', 'user']);
  assert.match(longHistory[0].text, /Viri tega odgovora so izpuščeni/);
  assert.ok(longHistory.reduce((total, message) => total + message.text.length, 0) <= MAX_AI_INPUT_CHARS);
});

test('keeps image messages and text history within separate budgets', () => {
  const image = `data:image/jpeg;base64,${'a'.repeat(MAX_AI_INPUT_CHARS + 1)}`;
  for (const text of ['', 'Kaj je na sliki?']) {
    const history = buildAiInput([
      { role: 'user', text: 'Prejšnje vprašanje' },
      { role: 'assistant', text: 'Prejšnji odgovor' },
      { role: 'user', text, image },
      { role: 'assistant', text: '', pending: true },
    ]);
    const apiMessages = toApiMessages(history);
    assert.deepEqual(apiMessages.map((message) => message.role), ['user', 'assistant', 'user']);
    assert.deepEqual(apiMessages[2].content, [
      { type: 'image_url', image_url: { url: image } },
      ...(text ? [{ type: 'text', text }] : []),
    ]);
  }

  const longText = 'a'.repeat(MAX_AI_INPUT_CHARS + 1);
  assert.equal(buildAiInput([
    { role: 'user', text: longText },
    { role: 'assistant', text: '', pending: true },
  ])[0].text, longText);

  const largeImage = 'a'.repeat(MAX_IMAGE_CHARS);
  const history = buildAiInput([
    { role: 'user', text: '', image: largeImage },
    { role: 'assistant', text: 'Odgovor' },
    { role: 'user', text: '', image },
    { role: 'assistant', text: '' },
  ]);
  assert.deepEqual(history.map((message) => message.role), ['assistant', 'user']);
  assert.equal(history[1].image, image);
});

test('preserves verified search provenance without assuming failed searches or page visits', () => {
  const successful = {
    type: 'deepseek_web_search',
    action: { type: 'search', queries: ['Ljubljana'] },
    status: 'completed',
  };
  const history = buildAiInput([
    { role: 'assistant', text: 'Razlaga z viri.', serverToolCalls: [{ calls: [successful] }] },
    { role: 'user', text: 'Katere vire si uporabil?' },
  ]);
  assert.match(history[0].text, /spletno iskanje je bilo izvedeno/);
  assert.match(history[0].text, /ne pomeni, da je bila vsaka navedena stran odprta/);

  for (const call of [
    { ...successful, status: 'failed' },
    { ...successful, action: { type: 'open_page' } },
    { ...successful, status: undefined },
  ]) {
    const [message] = buildAiInput([
      { role: 'assistant', text: 'Odgovor.', serverToolCalls: [{ calls: [call] }] },
    ]);
    assert.equal(message.text, 'Odgovor.');
  }
});

test('tutor prompt uses the current date in Slovenia', () => {
  const prompt = buildTutorSystemPrompt(new Date('2026-12-01T23:30:00Z'));
  assert.match(prompt, /Današnji datum v Sloveniji: 2\. 12\. 2026/);
  assert.match(prompt, /prejšnjem odgovoru/);
  assert.match(prompt, /če učenec izrecno ne zahteva virov, ne dodajaj naslova »Viri:«/);
  assert.match(prompt, /Če učenec izrecno zahteva vire/);
});

test('tutor prompt documents graph, quiz and flowchart blocks with their limits', () => {
  const prompt = buildTutorSystemPrompt();
  for (const language of ['graph', 'quiz', 'flowchart']) assert.match(prompt, new RegExp(`fenced blok(?:om)? \`${language}\``));
  assert.match(prompt, /indeks pravilne možnosti, ki se šteje od 0/);
  assert.match(prompt, /vsako poševnico v LaTeXu podvoji/);
  assert.match(prompt, /2–20 vozlišč in 1–40 povezav/);
  assert.match(prompt, /nikoli ne podvajaj istega izraza/);
  assert.match(prompt, /Vsak par dolarskih oklepajev mora biti popoln/);
  assert.match(prompt, /vsak \\frac pa ima natanko dva polna argumenta/);
  assert.match(prompt, /Nikoli ne uporabljaj XML\/HTML-style oznak <graph>/);
  assert.match(prompt, /1–6 nizov, vsak z 1–500 točkami/);
  assert.match(prompt, /razen pri krožnici/);
  assert.match(prompt, /samo ASCII črke A–Z\/a–z/);
  assert.match(prompt, /"from" in "to" morata biti id-ja obstoječih vozlišč/);
  assert.match(prompt, /1–40 povezav/);
  assert.match(prompt, /tremi povratnimi narekovaji/);
});

test('forwards search status and citations alongside ordinary stream events', async () => {
  const events = [
    { type: 'search_status', active: true },
    { type: 'search_status', active: false },
    { type: 'citations', citations: [{ url: 'https://example.org/', title: 'Vir' }] },
    { type: 'suggestions', suggestions: ['Primer?'] },
    { type: 'done', tokens: 4 },
  ];
  const body = events.map((event) => JSON.stringify(event)).join('\n') + '\n';
  const received = [];
  const result = await readNdjsonStream(new Response(body), () => {}, (event) => received.push(event));
  assert.deepEqual(received, events.slice(0, -1));
  assert.equal(result.tokens, 4);
});

const formula = String.raw`\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`;

test('ohrani LaTeX cloze kartico, kadar je odgovor vstavljen v večji matematični izraz', () => {
  const raw = JSON.stringify({
    cards: [
      {
        type: 'cloze',
        front: `Rešitvi enačbe $ax^2 + bx + c = 0$ sta $x = ${formula}$.`,
        back: `$${formula}$`,
      },
    ],
  });

  const cards = parseCardsJson(raw);

  assert.equal(cards.length, 1);
  assert.equal(cards[0].type, 'cloze');
  assert.equal(cards[0].back, formula);
});

test('neveljavne cloze kartice spremeni v enosmerne, namesto da bi jih zavrgel', () => {
  const raw = JSON.stringify({
    cards: [
      { type: 'cloze', front: 'Voda je pomembna.', back: 'sonce' },
      { type: 'cloze', front: 'Prazna kartica.', back: '' },
    ],
  });

  assert.deepEqual(parseCardsJson(raw), [
    { front: 'Voda je pomembna.', back: 'sonce', type: 'oneway' },
  ]);
});

test('prazno polje kartic vrne prazen seznam', () => {
  assert.deepEqual(parseCardsJson(JSON.stringify({ cards: [] })), []);
});

// Model pri LaTeXu pogosto vrne enojne poševnice ali dobesedne prelome vrstic.
// Tak izpis mora parser popraviti, ne pa zavreči vseh kartic.
const B = '\\';

test('ohrani LaTeX z enojnimi poševnicami (\\frac, \\alpha, \\underline)', () => {
  const raw =
    '{"cards":[' +
    `{"type":"oneway","front":"Koliko je $${B}frac{1}{2}$?","back":"$0.5$"},` +
    `{"type":"oneway","front":"Izračunaj $${B}alpha + ${B}beta$.","back":"x"},` +
    `{"type":"oneway","front":"Zapiši $${B}underline{x}$.","back":"x"}]}`;

  const cards = parseCardsJson(raw);

  assert.equal(cards.length, 3);
  assert.equal(cards[0].front, `Koliko je $${B}frac{1}{2}$?`);
  assert.equal(cards[1].front, `Izračunaj $${B}alpha + ${B}beta$.`);
  assert.equal(cards[2].front, `Zapiši $${B}underline{x}$.`);
});

test('sprejme dobesedne prelome vrstic znotraj LaTeXovega niza', () => {
  const raw = [
    '{"cards":[{"type":"oneway","front":"Reši: $$' + `${B}begin{aligned}`,
    'a &= b',
    `${B}end{aligned}$$","back":"a = b"}]}`,
  ].join('\n');

  const cards = parseCardsJson(raw);

  assert.equal(cards.length, 1);
  assert.equal(
    cards[0].front,
    'Reši: $$' + B + 'begin{aligned}\na &= b\n' + B + 'end{aligned}$$'
  );
});

test('ohrani ubežan prelom vrstice v besedilu kartice', () => {
  const raw = '{"cards":[{"front":"Prva vrstica\\nDruga vrstica","back":"x"}]}';

  assert.equal(parseCardsJson(raw)[0].front, 'Prva vrstica\nDruga vrstica');
});

test('ne zavrže kartic zaradi dodatnih polj z oklepaji', () => {
  const before = '{"povzetek":"Obseg [0,1] je zaprt.","cards":[{"front":"a","back":"b"}]}';
  const after = '{"cards":[{"front":"a","back":"b"}],"opomba":"Glej [1]."}';

  assert.equal(parseCardsJson(before).length, 1);
  assert.equal(parseCardsJson(after).length, 1);
});

test('odstrani vejico pred zaklepajem in markdown ograjo z besedilom', () => {
  assert.equal(parseCardsJson('{"cards":[{"front":"a","back":"b"},]}').length, 1);
  assert.equal(
    parseCardsJson('```json\n{"cards":[{"front":"a","back":"b"}]}\n```\nUpam, da pomaga!').length,
    1
  );
});

test('kartice z neznanimi polji vrnejo prazen seznam', () => {
  assert.deepEqual(parseCardsJson('{"cards":[{"question":"a","answer":"b"}]}'), []);
});

test('ponovni klic modelu vsebuje napako in zahtevo po veljavnem JSON-u', () => {
  const retry = buildCardsRetryInput(
    [
      { role: 'system', content: 'sistem' },
      { role: 'user', content: 'gradivo' },
    ],
    '{"cards":[',
    'Prišlo je do napake. Poskusi znova.'
  );

  assert.equal(retry.length, 4);
  assert.equal(retry[2].role, 'assistant');
  assert.equal(retry[2].content, '{"cards":[');
  assert.equal(retry[3].role, 'user');
  assert.match(retry[3].content, /ni bil veljaven JSON/);
  assert.match(retry[3].content, /"cards"/);
});

test('ena slabo ubežana kartica ne zavrže ostalih v seriji', () => {
  const raw =
    '{"cards":[' +
    `{"type":"oneway","front":"Prva $${B}alpha$.","back":"a"},` +
    '{"type":"oneway","front":"Druga z $' +
    B +
    'frac{1}{2}$\nin dobesednim prelomom.","back":"b"},' +
    `{"type":"oneway","front":"Tretja ${B}beta$.","back":"c"}]}`;

  const cards = parseCardsJson(raw);

  assert.equal(cards.length, 3);
  assert.equal(
    cards[1].front,
    'Druga z $' + B + 'frac{1}{2}$\nin dobesednim prelomom.'
  );
});

test('sprejme tudi seznam kartic brez ovoja', () => {
  assert.equal(parseCardsJson('[{"front":"a","back":"b"}]').length, 1);
});

test('obnovi \\text in \\times, ki sta se spremenila v tabulator', () => {
  const raw =
    '{"cards":[{"front":"$' + B + 'text{hitrost} ' + B + 'times 2$","back":"x"}]}';

  assert.equal(
    parseCardsJson(raw)[0].front,
    '$' + B + 'text{hitrost} ' + B + 'times 2$'
  );
});

test('obnovi \\neq, ki se je spremenil v prelom vrstice', () => {
  const raw = '{"cards":[{"front":"$a ' + B + 'neq b$","back":"x"}]}';

  assert.equal(parseCardsJson(raw)[0].front, '$a ' + B + 'neq b$');
});

test('obnovi pogoste LaTeX ukaze, ki se spremenijo v tabulator ali prelom vrstice', () => {
  const commands = ['not', 'nu', 'to', 'tan', 'tanh'];
  const raw =
    '{"cards":[' +
    commands
      .map((command) => `{"front":"$a ${B}${command} b$","back":"x"}`)
      .join(',') +
    ']}';

  assert.deepEqual(
    parseCardsJson(raw).map((card) => card.front),
    commands.map((command) => `$a ${B}${command} b$`)
  );
});
