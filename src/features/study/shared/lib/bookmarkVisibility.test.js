import test from 'node:test';
import assert from 'node:assert/strict';
import { hasMeaningfulScroll } from './bookmarkVisibility.js';

test('bookmark stays hidden for pages and scrollers without real overflow', () => {
  assert.equal(
    hasMeaningfulScroll(
      { scrollHeight: 844, clientHeight: 844, scrollTop: 40 },
    ),
    false,
  );
  assert.equal(
    hasMeaningfulScroll(
      { scrollHeight: 850, clientHeight: 844, scrollTop: 6 },
    ),
    false,
  );
});

test('bookmark appears only after a genuinely overflowing scroller moves', () => {
  const metrics = { scrollHeight: 1200, clientHeight: 844, scrollTop: 40 };
  assert.equal(hasMeaningfulScroll(metrics), true);
  assert.equal(hasMeaningfulScroll(metrics, 8), false);
  assert.equal(hasMeaningfulScroll(metrics, 9), true);
});
