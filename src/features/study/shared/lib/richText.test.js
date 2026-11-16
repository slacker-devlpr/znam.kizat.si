import assert from 'node:assert/strict';
import test from 'node:test';
import { buildClozeMarkdown, CLOZE_TOKEN } from './richText.js';

const placeholder = `\`${CLOZE_TOKEN}\``;

test('skrije in razkrije navaden odgovor z oznako, varno za Markdown', () => {
  assert.deepEqual(buildClozeMarkdown('Jaz delam vsak dan.', 'delam'), {
    text: `Jaz ${placeholder} vsak dan.`,
    answer: 'delam',
  });
});

test('ohrani Markdown in LaTeX okoli odgovora', () => {
  assert.equal(
    buildClozeMarkdown('**Pomembno**: $x^2$ je kvadrat.', 'kvadrat').text,
    `**Pomembno**: $x^2$ je ${placeholder}.`
  );
});

test('skrije cel matematični izraz, kadar je odgovor znotraj njega', () => {
  const result = buildClozeMarkdown('Enačba $x = \\pm 2$ velja.', '\\pm 2');
  assert.equal(result.text, `Enačba ${placeholder} velja.`);
  assert.equal(result.answer, '\\pm 2');
});

test('ob razkritju poudari matematični odgovor z boxed', () => {
  const result = buildClozeMarkdown('Enačba $x = \\pm 2$ velja.', '\\pm 2', true);
  assert.equal(result.text, 'Enačba $x = \\boxed{\\pm 2}$ velja.');
});

test('ob razkritju ovije odgovor z oklepaji, kadar je odgovor cel izraz', () => {
  const result = buildClozeMarkdown('Vrednost $\\pi$ je približna.', '$\\pi$', true);
  assert.equal(result.text, 'Vrednost $\\boxed{\\pi}$ je približna.');
});

test('ne pretrga kodnega odseka', () => {
  assert.equal(
    buildClozeMarkdown('Ukaz `npm test` teče.', 'npm test').text,
    `Ukaz ${placeholder} teče.`
  );
  assert.equal(
    buildClozeMarkdown('Ukaz `npm test` teče.', 'npm test', true).text,
    'Ukaz `npm test` teče.'
  );
});
