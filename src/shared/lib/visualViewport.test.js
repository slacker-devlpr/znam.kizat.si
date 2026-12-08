import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isTextInput,
  isVirtualKeyboardOpen,
  textInputVisibilityOffset,
} from './visualViewport.js';

test('recognizes text-entry controls but not action and range inputs', () => {
  const matches = (selector) => selector.includes('textarea');
  assert.equal(isTextInput({ matches }), true);
  assert.equal(isTextInput({ matches: () => false }), false);
});

test('detects a meaningful visual viewport reduction while a field is focused', () => {
  assert.equal(isVirtualKeyboardOpen(true, 420, 760), true);
  assert.equal(isVirtualKeyboardOpen(true, 735, 760), false);
  assert.equal(isVirtualKeyboardOpen(false, 420, 760), false);
});

test('calculates the scroll needed to keep a focused field above the keyboard', () => {
  const viewport = { height: 420, offsetTop: 100 };

  assert.equal(
    textInputVisibilityOffset({ top: 450, bottom: 498, height: 48 }, viewport),
    0
  );
  assert.equal(
    textInputVisibilityOffset({ top: 470, bottom: 530, height: 60 }, viewport),
    26
  );
  assert.equal(
    textInputVisibilityOffset({ top: 80, bottom: 140, height: 60 }, viewport),
    -36
  );
  assert.equal(
    textInputVisibilityOffset({ top: 300, bottom: 800, height: 500 }, viewport),
    184
  );
});
