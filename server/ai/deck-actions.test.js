import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeckActionRetryInput,
  createDeckActionStreamParser,
  MAX_PROPOSED_CARDS,
  validateDeckAction,
} from './deck-actions.js';
import { buildAiInput } from '../api/validation.js';
import { readNdjsonStream } from '../../src/features/study/shared/lib/ndjson.js';

test('streams normal text while extracting an action across chunk boundaries', () => {
  const parser = createDeckActionStreamParser();
  const chunks = [
    'Predlagam nov komplet.\n<deck_',
    'action>{"type":"create_deck","name":"Biologija","cards":[',
    '{"type":"oneway","front":"Kaj je celica?","back":"Osnovna enota življenja."}',
    ']}</deck_action>',
  ];
  let visible = '';
  let started = false;
  for (const chunk of chunks) {
    const result = parser.push(chunk);
    visible += result.text;
    started ||= result.started;
  }
  const result = parser.finish();

  assert.equal(visible + result.text, 'Predlagam nov komplet.\n');
  assert.equal(result.raw, chunks.join(''));
  assert.equal(started, true);
  assert.deepEqual(result.action, {
    type: 'create_deck',
    name: 'Biologija',
    cards: [
      {
        type: 'oneway',
        front: 'Kaj je celica?',
        back: 'Osnovna enota življenja.',
      },
    ],
  });
  assert.equal(result.error, null);
});

test('exposes a valid deck action as soon as the closing tag arrives', () => {
  const parser = createDeckActionStreamParser();
  const chunks = [
    'Pripravljam predlog kartic.',
    '<deck_action>{"type":"add_cards","cards":[',
  ];
  let immediate = null;
  for (const chunk of chunks) {
    const result = parser.push(chunk);
    if (result.action) immediate = result.action;
  }
  const closing = parser.push(
    '{"type":"oneway","front":"Vprašanje","back":"Odgovor"}]}</deck_action>'
  );

  if (closing.action) immediate = closing.action;
  assert.deepEqual(immediate, {
    type: 'add_cards',
    cards: [{ type: 'oneway', front: 'Vprašanje', back: 'Odgovor' }],
  });
});

test('preserves ordinary tutor text when no action block is returned', () => {
  const parser = createDeckActionStreamParser();
  const first = parser.push('Razložim ti fotosintezo.');
  const final = parser.finish();

  assert.equal(first.text + final.text, 'Razložim ti fotosintezo.');
  assert.equal(final.raw, 'Razložim ti fotosintezo.');
  assert.equal(final.action, null);
  assert.equal(final.error, null);
});

test('rejects invalid cloze cards and proposals that exceed the card limit', () => {
  assert.throws(
    () =>
      validateDeckAction({
        type: 'add_cards',
        cards: [{ type: 'cloze', front: 'Voda je pomembna.', back: 'sonce' }],
      }),
    /natanko enkrat/
  );
  assert.throws(
    () =>
      validateDeckAction({
        type: 'add_cards',
        cards: Array.from({ length: MAX_PROPOSED_CARDS + 1 }, () => ({
          type: 'oneway',
          front: 'Vprašanje',
          back: 'Odgovor',
        })),
      }),
    /od 1 do/
  );
});

test('normalizes cloze markers in tutor proposals', () => {
  const action = validateDeckAction({
    type: 'add_cards',
    cards: [
      { type: 'cloze', front: 'Jaz {{c1::delam}} (delati) vsak dan.', back: 'delam' },
      { type: 'cloze', front: 'Jaz {{_____}} (delati) včeraj.', back: 'sem delal' },
    ],
  });

  assert.deepEqual(action.cards, [
    { type: 'cloze', front: 'Jaz delam (delati) vsak dan.', back: 'delam' },
    { type: 'cloze', front: 'Jaz sem delal (delati) včeraj.', back: 'sem delal' },
  ]);
});

test('keeps the short intro that follows the action block visible', () => {
  const parser = createDeckActionStreamParser();
  const chunks = [
    '<deck_action>{"type":"add_cards","cards":[{"type":"oneway","front":"Vprašanje","back":"Odgovor"}]}</deck_action>',
    'Pripravil sem predlog kartic. Preglej ga in potrdi, kar želiš dodati.',
  ];
  let visible = '';
  for (const chunk of chunks) visible += parser.push(chunk).text;
  const final = parser.finish();
  visible += final.text;

  assert.equal(
    visible,
    'Pripravil sem predlog kartic. Preglej ga in potrdi, kar želiš dodati.'
  );
  assert.equal(final.action.type, 'add_cards');
  assert.equal(final.error, null);
});

test('adds the persisted proposal decision to the next tutor input', () => {
  const accepted = buildAiInput([
    {
      role: 'assistant',
      text: 'Pripravil sem kartice.',
      deckAction: {
        type: 'create_deck',
        name: 'Biologija',
        cards: [{ front: 'Kaj je celica?', back: 'Osnovna enota življenja.' }],
      },
      deckActionDecision: 'accepted',
      deckActionApplied: true,
    },
  ]);
  const rejected = buildAiInput([
    {
      role: 'assistant',
      text: 'Pripravil sem kartice.',
      deckAction: { type: 'add_cards', cards: [{ front: 'Vprašanje', back: 'Odgovor' }] },
      deckActionDecision: 'rejected',
      deckActionApplied: false,
    },
  ]);

  assert.deepEqual(accepted.map((message) => message.role), ['assistant', 'user']);
  assert.match(accepted[1].text, /Sprejel sem Tutorjev predlog/);
  assert.deepEqual(rejected.map((message) => message.role), ['assistant', 'user']);
  assert.match(rejected[1].text, /Zavrnil sem Tutorjev predlog/);
});

test('builds a retry input that passes the deck action error back to the model', () => {
  const input = buildDeckActionRetryInput(
    [{ role: 'user', text: 'Naredi mi kartice za biologijo.', image: null }],
    'Tukaj je predlog:\n<deck_action>{"type":"add_cards","cards":[]}</deck_action>',
    'Predlog mora vsebovati od 1 do 30 kartic.'
  );

  assert.deepEqual(input.map((message) => message.role), ['user', 'assistant', 'user']);
  assert.match(input[1].text, /<deck_action>/);
  assert.match(input[1].text, /"cards":\[\]/);
  assert.match(input[2].text, /Predlog mora vsebovati od 1 do 30 kartic\./);
  assert.match(input[2].text, /<deck_action>/);
});

test('reads deck action status and proposal events from the tutor stream', async () => {
  const body = [
    { type: 'deck_action_start' },
    {
      type: 'deck_action',
      action: {
        type: 'add_cards',
        cards: [{ type: 'oneway', front: 'Vprašanje', back: 'Odgovor' }],
      },
    },
    { type: 'done', tokens: 12, assistantMessageId: 'message-1' },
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
  const result = await readNdjsonStream(response, () => {}, (event) => events.push(event));

  assert.deepEqual(events.map((event) => event.type), ['deck_action_start', 'deck_action']);
  assert.deepEqual(result, {
    tokens: 12,
    deckAction: {
      type: 'add_cards',
      cards: [{ type: 'oneway', front: 'Vprašanje', back: 'Odgovor' }],
    },
    assistantMessageId: 'message-1',
  });
});

test('signals a retry and exposes out-of-tokens stream errors', async () => {
  const retryBody =
    [
      { type: 'retry' },
      { type: 'tokens', tokens: 0 },
      { type: 'deck_action_start' },
      { type: 'text', delta: 'Nov predlog.' },
      { type: 'done' },
    ]
      .map((event) => JSON.stringify(event))
      .join('\n') + '\n';
  const retryResponse = {
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(retryBody));
        controller.close();
      },
    }),
  };
  const retryEvents = [];
  await readNdjsonStream(retryResponse, () => {}, (event) => retryEvents.push(event));
  assert.deepEqual(
    retryEvents.map((event) => event.type),
    ['retry', 'tokens', 'deck_action_start']
  );

  const errorBody =
    [
      {
        type: 'error',
        message: 'Zmanjkalo ti je kreditov za ustvarjanje flashcardov.',
        code: 'out_of_tokens',
        tokens: 0,
      },
    ]
      .map((event) => JSON.stringify(event))
      .join('\n') + '\n';
  const errorResponse = {
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(errorBody));
        controller.close();
      },
    }),
  };
  const errorEvents = [];
  await assert.rejects(
    () => readNdjsonStream(errorResponse, () => {}, (event) => errorEvents.push(event)),
    (err) => err.code === 'out_of_tokens' && /kreditov/.test(err.message)
  );
  assert.deepEqual(errorEvents, [{ type: 'tokens', tokens: 0 }]);
});
