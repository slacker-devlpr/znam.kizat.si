import assert from 'node:assert/strict';
import test from 'node:test';
import { isTopmostModal, trackFocusInput } from './useModalFocus.js';

test('modal focus indicators follow keyboard and pointer input', () => {
  const doc = new EventTarget();
  const attributes = new Set();
  doc.documentElement = {
    setAttribute: (name) => attributes.add(name),
    removeAttribute: (name) => attributes.delete(name),
  };
  const stop = trackFocusInput(doc);
  const key = (name, options = {}) => {
    const event = new Event('keydown');
    Object.assign(event, { key: name, ...options });
    doc.dispatchEvent(event);
  };

  try {
    assert.equal(attributes.has('data-keyboard-focus'), false);
    key('Tab');
    assert.equal(attributes.has('data-keyboard-focus'), true);
    doc.dispatchEvent(new Event('pointerdown'));
    assert.equal(attributes.has('data-keyboard-focus'), false);
    key('Shift');
    assert.equal(attributes.has('data-keyboard-focus'), false);
    key('ArrowDown');
    assert.equal(attributes.has('data-keyboard-focus'), true);
    doc.dispatchEvent(new Event('touchstart'));
    assert.equal(attributes.has('data-keyboard-focus'), false);
    key('Tab');
    doc.dispatchEvent(new Event('mousedown'));
    assert.equal(attributes.has('data-keyboard-focus'), false);
  } finally {
    stop();
  }

  key('Tab');
  assert.equal(attributes.has('data-keyboard-focus'), false);
});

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
