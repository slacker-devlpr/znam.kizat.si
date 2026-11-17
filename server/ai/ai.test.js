import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCardsJson, buildCardsRetryInput } from './ai.js';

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
