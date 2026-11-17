import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDeckText } from './exportDeck.js';

test('exports every card in order, preserving multiline text and formatting', () => {
  const deck = {
    name: 'Živali',
    cards: [
      { front: 'Kaj je **mitoza**?\nPojasni.', back: 'Delitev celice: $2n$.' },
      { front: 'Mitoza ustvari dve celici.', back: 'dve celici', type: 'cloze' },
    ],
  };

  assert.equal(formatDeckText(deck), [
    'Živali',
    '',
    '1.',
    'Sprednja stran:',
    'Kaj je **mitoza**?',
    'Pojasni.',
    '',
    'Zadnja stran:',
    'Delitev celice: $2n$.',
    '',
    '2.',
    'Sprednja stran:',
    'Mitoza ustvari dve celici.',
    '',
    'Zadnja stran:',
    'dve celici',
    '',
  ].join('\n'));
});

test('exports an empty deck', () => {
  assert.equal(formatDeckText({ name: 'Prazen komplet', cards: [] }), 'Prazen komplet\n');
});
