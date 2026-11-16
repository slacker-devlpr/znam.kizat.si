import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCloze } from './cloze.js';

test('removes Anki markers around the answer and keeps the hint', () => {
  assert.deepEqual(normalizeCloze('Jaz {{c1::delam}} (delati) vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
  assert.deepEqual(normalizeCloze('Jaz {{c1::delam::delati}} vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
  assert.deepEqual(normalizeCloze('Jaz {{c1::sem delal::preteklik}} včeraj.', 'sem delal'), {
    front: 'Jaz sem delal (preteklik) včeraj.',
    back: 'sem delal',
  });
});

test('keeps the hint outside the hidden answer', () => {
  assert.deepEqual(normalizeCloze('Jaz {{delam::delati}} vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
  assert.equal(normalizeCloze('Jaz {{_____}} (delati) vsak dan.', 'delam').back, 'delam');
});

test('unwraps plain double-brace markers', () => {
  assert.deepEqual(normalizeCloze('Jaz {{delam}} (delati) vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
});

test('fills an empty blank with the answer', () => {
  assert.deepEqual(normalizeCloze('Jaz {{_____}} (delati) vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
  assert.deepEqual(normalizeCloze('Jaz ___ (delati) včeraj.', 'sem delal'), {
    front: 'Jaz sem delal (delati) včeraj.',
    back: 'sem delal',
  });
  assert.deepEqual(normalizeCloze('Jaz [ … ] (delati) včeraj.', 'sem delal'), {
    front: 'Jaz sem delal (delati) včeraj.',
    back: 'sem delal',
  });
});

test('keeps already valid cloze sentences unchanged', () => {
  assert.deepEqual(normalizeCloze('Jaz delam (delati) vsak dan.', 'delam'), {
    front: 'Jaz delam (delati) vsak dan.',
    back: 'delam',
  });
});

test('leaves cards without the answer or a blank untouched', () => {
  assert.deepEqual(normalizeCloze('Voda je pomembna.', 'sonce'), {
    front: 'Voda je pomembna.',
    back: 'sonce',
  });
  assert.deepEqual(normalizeCloze('', 'sonce'), { front: '', back: 'sonce' });
});

test('uskladi LaTeX odgovor z drugačnimi presledki in zunanjimi dolarskimi oklepaji', () => {
  assert.deepEqual(normalizeCloze('Vrednost $ \\frac{1}{2} $ je polovica.', '$\\frac{1}{2}$'), {
    front: 'Vrednost $ \\frac{1}{2} $ je polovica.',
    back: '$ \\frac{1}{2} $',
  });

  const formula = String.raw`\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`;
  const result = normalizeCloze(
    `Rešitvi enačbe sta $x = ${formula}$.`,
    `$${formula}$`
  );
  assert.equal(result.front, `Rešitvi enačbe sta $x = ${formula}$.`);
  assert.equal(result.back, formula);
});
