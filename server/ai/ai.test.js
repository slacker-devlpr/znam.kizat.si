import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCardsJson } from './ai.js';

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