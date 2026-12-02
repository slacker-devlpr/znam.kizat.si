import assert from 'node:assert/strict';
import test from 'node:test';
import { getSpeechText, splitSpeechText } from './speech.js';

const text = (value) => ({ nodeType: 3, nodeValue: value });
const element = (tagName, children = [], { classes = [], hidden = false, skip = false } = {}) => ({
  nodeType: 1,
  tagName,
  childNodes: children,
  classList: { contains: (name) => classes.includes(name) },
  getAttribute: (name) => {
    if (name === 'aria-hidden') return hidden ? 'true' : null;
    if (name === 'data-speech-skip') return skip ? 'true' : null;
    return null;
  },
});

test('skips elements marked as not meant to be read aloud', () => {
  const root = element('div', [
    element('p', [text('Graf')]),
    element('div', [element('table', [text('1 2 3')])], { skip: true }),
    element('p', [text('Konec')]),
  ]);
  assert.equal(getSpeechText(root), 'Graf Konec');
});

test('reads rendered text once, including math without KaTeX duplicate or raw annotation', () => {
  const root = element('div', [
    element('p', [text('Razlaga '), element('strong', [text('snovi')])]),
    element('p', [
      text('Izraz '),
      element('span', [
        element('span', [
          element('math', [
            element('semantics', [
              element('mfrac', [element('mi', [text('a')]), element('mn', [text('2')])]),
              element('annotation', [text('\\frac{a}{2}')]),
            ]),
          ]),
        ]),
        element('span', [text('duplicate')], { classes: ['katex-html'] }),
      ]),
      text('.'),
    ]),
    element('p', [element('a', [text('Vir')])]),
    element('svg', [text('graphic')]),
  ]);
  assert.equal(getSpeechText(root), 'Razlaga snovi Izraz a deljeno z 2 . Vir');
});

test('splits long speech at word boundaries without losing text', () => {
  const input = `${'primer '.repeat(60)}${'x'.repeat(250)}`.trim();
  const chunks = splitSpeechText(input);
  assert.ok(chunks.every((chunk) => chunk.length <= 200));
  assert.equal(chunks.join(' ').replace(/x +x/g, 'xx'), input);
  assert.deepEqual(splitSpeechText('  '), []);
});

test('does not split a Unicode character at a hard chunk boundary', () => {
  const input = `${'a'.repeat(199)}😀${'b'.repeat(10)}`;
  const chunks = splitSpeechText(input);
  assert.equal(chunks.join(''), input);
  assert.equal(chunks[0].length, 199);
  assert.ok(chunks[1].startsWith('😀'));
});
