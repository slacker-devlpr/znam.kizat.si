import assert from 'node:assert/strict';
import test from 'node:test';
import { isTopmostModal, trackModalFocusVisibility } from './useModalFocus.js';

test('only the last modal in document order is topmost', () => {
  const first = {};
  const second = {};
  const previousDocument = globalThis.document;

  globalThis.document = {
    querySelectorAll: () => [first, second],
  };

  try {
    assert.equal(isTopmostModal(first), false);
    assert.equal(isTopmostModal(second), true);
  } finally {
    if (previousDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = previousDocument;
    }
  }
});

test('modal focus outlines follow Tab and pointer input', () => {
  const doc = new EventTarget();
  const attributes = new Set();
  doc.documentElement = {
    setAttribute: (name) => attributes.add(name),
    removeAttribute: (name) => attributes.delete(name),
  };
  const stop = trackModalFocusVisibility(doc);
  const keydown = (key, modifiers = {}) => {
    const event = new Event('keydown');
    Object.assign(event, { key, ...modifiers });
    doc.dispatchEvent(event);
  };

  try {
    assert.equal(attributes.has('data-keyboard-navigation'), false);
    keydown('Tab', { ctrlKey: true });
    assert.equal(attributes.has('data-keyboard-navigation'), false);
    keydown('Tab', { shiftKey: true });
    assert.equal(attributes.has('data-keyboard-navigation'), true);
    doc.dispatchEvent(new Event('pointerdown'));
    assert.equal(attributes.has('data-keyboard-navigation'), false);
    keydown('Tab');
    assert.equal(attributes.has('data-keyboard-navigation'), true);
  } finally {
    stop();
  }

  assert.equal(attributes.has('data-keyboard-navigation'), false);
  keydown('Tab');
  assert.equal(attributes.has('data-keyboard-navigation'), false);
});
