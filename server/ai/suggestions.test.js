import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeckActionStreamParser } from './deck-actions.js';
import { createSuggestionsStreamParser, parseSuggestionsJson } from './suggestions.js';
import { readNdjsonStream } from '../../src/features/study/shared/lib/ndjson.js';
import { sendMessage } from '../../src/features/study/tutor/lib/tutor.js';

// Prežene besedilo skozi oba parserja (predlogi → predlog kartic) po en znak,
// kar posnema poljubno razdeljen pretočni odgovor modela.
function streamThroughBoth(text) {
  const actionParser = createDeckActionStreamParser();
  const suggestionsParser = createSuggestionsStreamParser();
  let visible = '';
  for (const char of text) {
    visible += actionParser.push(suggestionsParser.push(char).text).text;
  }

  const suggestionResult = suggestionsParser.finish();
  visible += actionParser.push(suggestionResult.text).text;
  const actionResult = actionParser.finish();
  visible += actionResult.text;

  return {
    visible,
    action: actionResult.action,
    error: actionResult.error,
    suggestions: suggestionResult.suggestions,
  };
}

test('sends the tutor suggestion preference with a message', async (t) => {
  let request;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    request = JSON.parse(init.body);
    return new Response('{"type":"done","tokens":9}\n');
  });
  await sendMessage('chat', { text: 'Vprašanje', suggestionsEnabled: false }, () => {});
  assert.equal(request.suggestionsEnabled, false);
});

test('sends a regeneration target with the tutor request', async (t) => {
  let request;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    request = JSON.parse(init.body);
    return new Response('{"type":"done","tokens":9}\n');
  });
  await sendMessage('chat', { regenerateMessageId: 'answer' }, () => {});
  assert.equal(request.regenerateMessageId, 'answer');
});

test('parses two suggested replies from the block JSON and removes duplicates', () => {
  const parsed = parseSuggestionsJson(
    [
      '```json',
      '{"suggestions":["  Pojasni mi korake.  ","\\"Navedi primer.\\"","pojasni mi KORAKE.","Kaj sledi?"]}',
      '```',
    ].join('\n')
  );

  assert.deepEqual(parsed, ['Pojasni mi korake.', 'Navedi primer.']);
});

test('accepts a bare array and skips empty or non-string entries', () => {
  const parsed = parseSuggestionsJson('["Kaj je fotosinteza?", "", 42, "  Kje poteka?  "]');

  assert.deepEqual(parsed, ['Kaj je fotosinteza?', 'Kje poteka?']);
});

test('returns no suggestions for invalid block content', () => {
  assert.deepEqual(parseSuggestionsJson('Predlagam, da vprašaš, kaj sledi.'), []);
  assert.deepEqual(parseSuggestionsJson('{"suggestions":"ena"}'), []);
  assert.deepEqual(parseSuggestionsJson(null), []);
  assert.deepEqual(parseSuggestionsJson(''), []);
});

test('limits the number and length of suggestions', () => {
  const parsed = parseSuggestionsJson(
    JSON.stringify({ suggestions: ['a'.repeat(200), 'Drugo vprašanje.', 'Tretje vprašanje.'] })
  );

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].length, 80);
});

test('removes the suggestions block from the visible text across chunk boundaries', () => {
  const parser = createSuggestionsStreamParser();
  const chunks = [
    'Fotosinteza poteka v kloroplastih.\n\n<sugg',
    'estions>{"suggestions":["Pojasni mi še korake.","Navedi primer."]}',
    '</suggestions>',
  ];
  let visible = '';
  for (const chunk of chunks) visible += parser.push(chunk).text;
  const final = parser.finish();

  assert.equal(visible + final.text, 'Fotosinteza poteka v kloroplastih.\n\n');
  assert.deepEqual(final.suggestions, ['Pojasni mi še korake.', 'Navedi primer.']);
});

test('keeps text that follows the block and preserves ordinary angle brackets', () => {
  const withTrailing = createSuggestionsStreamParser();
  const first = withTrailing.push(
    'Razlaga.\n<suggestions>{"suggestions":["A?","B?"]}</suggestions>\n\nLep pozdrav.'
  );
  const trailing = withTrailing.finish();
  assert.equal(first.text + trailing.text, 'Razlaga.\n\n\nLep pozdrav.');
  assert.deepEqual(trailing.suggestions, ['A?', 'B?']);

  const plain = createSuggestionsStreamParser();
  const plainText =
    plain.push('Če velja x < 5, ').text +
    plain.push('je rezultat <s, kar pomeni manjše.').text +
    plain.finish().text;
  assert.equal(plainText, 'Če velja x < 5, je rezultat <s, kar pomeni manjše.');
});

test('drops an unterminated suggestions block instead of leaking it', () => {
  const parser = createSuggestionsStreamParser();
  let visible = parser.push('Razlaga.\n<suggestions>{"suggestions":["A?","B?"]}').text;
  const final = parser.finish();
  visible += final.text;

  assert.equal(visible, 'Razlaga.\n');
  assert.deepEqual(final.suggestions, []);
});

test('streams a plain reply and keeps the suggestions block hidden', () => {
  const result = streamThroughBoth(
    'Fotosinteza poteka v kloroplastih.\n\n<suggestions>{"suggestions":["Pojasni mi še korake.","Navedi primer."]}</suggestions>'
  );

  assert.equal(result.visible, 'Fotosinteza poteka v kloroplastih.\n\n');
  assert.deepEqual(result.suggestions, ['Pojasni mi še korake.', 'Navedi primer.']);
  assert.equal(result.action, null);
  assert.equal(result.error, null);
});

test('separates a card proposal from suggestions in the same reply', () => {
  const result = streamThroughBoth(
    'Pripravil sem predlog.\n<deck_action>{"type":"add_cards","cards":[{"type":"oneway","front":"Vprašanje","back":"Odgovor"}]}</deck_action>\n<suggestions>{"suggestions":["Pojasni mi še korake.","Navedi primer."]}</suggestions>'
  );

  assert.equal(result.visible.trim(), 'Pripravil sem predlog.');
  assert.equal(result.action.type, 'add_cards');
  assert.deepEqual(result.suggestions, ['Pojasni mi še korake.', 'Navedi primer.']);
  assert.equal(result.error, null);
});

test('extracts trailing fenced question arrays without leaking them during streaming', () => {
  for (const language of ['', 'json']) {
    const result = streamThroughBoth(
      `Razlaga.\n\n\`\`\`${language}\n["Kakšna je bila volilna udeležba?", "Kdo je novi podžupan?"]\n\`\`\``
    );
    assert.equal(result.visible, 'Razlaga.\n\n');
    assert.deepEqual(result.suggestions, ['Kakšna je bila volilna udeležba?', 'Kdo je novi podžupan?']);
  }
});

test('extracts untagged and indented question arrays and longer JSON fences', () => {
  const questions = '["Kaj točno dela KIZAT?", "Kje lahko izvem več o KIZAT?"]';
  for (const suffix of [
    questions,
    `    ${questions}`,
    `\t${questions}`,
    `\`\`\`\`json\n${questions}\n\`\`\`\``,
    '```json\n{"suggestions":["Primer?","Še več?"]}\n```',
  ]) {
    const result = streamThroughBoth(`Razlaga.\n\n${suffix}`);
    assert.equal(result.visible, 'Razlaga.\n\n');
    assert.deepEqual(result.suggestions, suffix.includes('"suggestions"')
      ? ['Primer?', 'Še več?']
      : ['Kaj točno dela KIZAT?', 'Kje lahko izvem več o KIZAT?']);
  }
});

test('extracts suggestion output in alternate Markdown fences and untagged JSON objects', () => {
  const questions = '["Kdaj je Rok Potočnik postal direktor?", "Kdo je lastnik podjetja KATIZ?"]';
  for (const suffix of [
    `~~~json\n${questions}\n~~~`,
    `\`\`\`suggestions\n${questions}\n\`\`\``,
    `\`\`\`text\n${questions}\n\`\`\``,
    `{"suggestions":${questions}}`,
    `{\n  "suggestions": ${questions}\n}`,
  ]) {
    const result = streamThroughBoth(`Razlaga.\n\n${suffix}`);
    assert.equal(result.visible, 'Razlaga.\n\n', suffix);
    assert.deepEqual(result.suggestions, [
      'Kdaj je Rok Potočnik postal direktor?', 'Kdo je lastnik podjetja KATIZ?',
    ], suffix);
  }
});

test('accepts a suggested instruction alongside a question in a trailing array', () => {
  const result = streamThroughBoth('Razlaga.\n\n["Pojasni mi še primer.", "Kako to deluje?"]');
  assert.equal(result.visible, 'Razlaga.\n\n');
  assert.deepEqual(result.suggestions, ['Pojasni mi še primer.', 'Kako to deluje?']);
});

test('handles brackets and escaped quotes inside untagged suggestions', () => {
  const suggestions = ['Kaj pomeni "}"?', 'Kako deluje [x]?'];
  for (const payload of [JSON.stringify(suggestions), JSON.stringify({ suggestions })]) {
    const result = streamThroughBoth(`Razlaga.\n\n${payload}`);
    assert.equal(result.visible, 'Razlaga.\n\n');
    assert.deepEqual(result.suggestions, suggestions);
  }
});

test('preserves ordinary code examples and fenced arrays followed by more text', () => {
  for (const input of [
    'Primer:\n```json\n["a", "b"]\n```',
    'Primer:\n```json\n["A?", "B?"]\n```\n\nNadaljevanje.',
    '```json\n["A?", "B?"]\n```',
    'Razlaga:\n```graph\n{"series":[]}\n```',
    'Primer:\n    ["A?", "B?"]\nNadaljevanje.',
    'Primer:\n```js\n["A?", "B?"]\n```',
    'Primer:\n~~~javascript\n["A?", "B?"]\n~~~',
    'Primer:\n~~~~javascript\n~~~\n["A?", "B?"]\n~~~~',
    'Primer:\n```c++\n["A?", "B?"]\n```',
    'Primer:\n{"other": ["A?", "B?"]}',
  ]) {
    const result = streamThroughBoth(input);
    assert.equal(result.visible, input);
    assert.deepEqual(result.suggestions, []);
  }
});

test('streams markdown links and text following a question array', () => {
  const linkParser = createSuggestionsStreamParser();
  assert.equal(linkParser.push('Razlaga.\n[Vir](https://example.org)').text, 'Razlaga.\n[Vir](https://example.org)');

  const arrayParser = createSuggestionsStreamParser();
  assert.equal(arrayParser.push('Razlaga.\n["A?", "B?"]\nNadaljevanje.').text, 'Razlaga.\n["A?", "B?"]\nNadaljevanje.');
  assert.deepEqual(arrayParser.finish().suggestions, []);
});

test('extracts a suggestions tag wrapped in a fence', () => {
  const result = streamThroughBoth(
    'Razlaga.\n```json\n<suggestions>{"suggestions":["Primer?","Še več?"]}</suggestions>\n```'
  );
  assert.equal(result.visible, 'Razlaga.\n');
  assert.deepEqual(result.suggestions, ['Primer?', 'Še več?']);
});

test('extracts fenced JSON inside suggestion tags', () => {
  for (const fence of ['~~~', '````']) {
    const result = streamThroughBoth(
      `Razlaga.\n<suggestions>\n${fence}json\n["Primer?", "Še več?"]\n${fence}\n</suggestions>`
    );
    assert.equal(result.visible, 'Razlaga.\n');
    assert.deepEqual(result.suggestions, ['Primer?', 'Še več?']);
  }
});

test('closes oversized suggestions blocks without swallowing following text', () => {
  const result = streamThroughBoth(
    `Razlaga.<suggestions>${'x'.repeat(5000)}</suggestions> Naprej.`
  );
  assert.equal(result.visible, 'Razlaga. Naprej.');
  assert.deepEqual(result.suggestions, []);
});

test('reports incomplete or malformed streams and reads a final line without a newline', async () => {
  const deltas = [];
  const result = await readNdjsonStream(
    new Response('{"type":"text","delta":"č"}\n{"type":"done","tokens":4}'),
    (_field, delta) => deltas.push(delta)
  );
  assert.deepEqual(deltas, ['č']);
  assert.equal(result.tokens, 4);
  await assert.rejects(() => readNdjsonStream(new Response('{"type":"text","delta":"del"}\n'), () => {}), /prekinjen/);
  await assert.rejects(() => readNdjsonStream(new Response('not json\n'), () => {}), /prebrati/);
});

test('forwards suggested replies from the tutor stream', async () => {
  const body =
    [
      { type: 'suggestions', suggestions: ['Pojasni mi še korake.', 'Navedi primer.'] },
      { type: 'done', tokens: 5, assistantMessageId: 'message-1' },
    ]
      .map((event) => JSON.stringify(event))
      .join('\n') + '\n';
  const response = {
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    }),
  };
  const events = [];
  const result = await readNdjsonStream(
    response,
    () => {},
    (event) => events.push(event)
  );

  assert.deepEqual(events, [
    { type: 'suggestions', suggestions: ['Pojasni mi še korake.', 'Navedi primer.'] },
  ]);
  assert.equal(result.tokens, 5);
  assert.equal(result.assistantMessageId, 'message-1');
});
