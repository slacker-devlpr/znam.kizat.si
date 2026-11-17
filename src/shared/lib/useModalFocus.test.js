import assert from 'node:assert/strict';
import test from 'node:test';
import { isTopmostModal } from './useModalFocus.js';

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
