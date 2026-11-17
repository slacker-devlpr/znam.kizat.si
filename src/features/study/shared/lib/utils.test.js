import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fixMathDelimiters,
  getHorizontalSwipeDirection,
  isInsideHorizontalScroller,
} from './utils.js';

function node({ parent = null, scrollWidth = 0, clientWidth = 0 } = {}) {
  return { nodeType: 1, parentElement: parent, scrollWidth, clientWidth };
}

function overflowX(value) {
  return () => ({ overflowX: value });
}

test('detects a swipe that starts inside a horizontally scrolled table', () => {
  const wrap = node({ scrollWidth: 960, clientWidth: 360 });
  const table = node({ parent: wrap });
  const cell = node({ parent: table });

  assert.equal(isInsideHorizontalScroller(cell, overflowX('auto'), null), true);
});

test('ignores scrollers that fit in the viewport', () => {
  const wrap = node({ scrollWidth: 360, clientWidth: 360 });
  const cell = node({ parent: wrap });

  assert.equal(isInsideHorizontalScroller(cell, overflowX('auto'), null), false);
});

test('ignores regular content and non-scrollable overflow', () => {
  const wrap = node({ scrollWidth: 960, clientWidth: 360 });
  const cell = node({ parent: wrap });

  assert.equal(isInsideHorizontalScroller(cell, overflowX('visible'), null), false);
  assert.equal(isInsideHorizontalScroller(cell, overflowX('hidden'), null), false);
  assert.equal(isInsideHorizontalScroller(null, overflowX('auto'), null), false);
});

test('detects horizontal swipes only', () => {
  assert.equal(getHorizontalSwipeDirection({ x: 0, y: 0 }, { x: 80, y: 6 }), 'right');
  assert.equal(getHorizontalSwipeDirection({ x: 80, y: 0 }, { x: 0, y: 6 }), 'left');
  assert.equal(getHorizontalSwipeDirection({ x: 0, y: 0 }, { x: 80, y: 90 }), null);
  assert.equal(getHorizontalSwipeDirection({ x: 0, y: 0 }, { x: 40, y: 0 }), null);
});

test('converts legacy math delimiters outside inline and fenced code', () => {
  const source = [
    'Inline \\(x\\) and display \\[y\\].',
    '`\\(inline code\\)`.',
    '```js',
    'const formula = "\\[x\\]";',
    '```',
    '~~~',
    '\\(fenced code\\)',
    '~~~',
  ].join('\n');

  assert.equal(
    fixMathDelimiters(source),
    [
      'Inline $x$ and display $$y$$.',
      '`\\(inline code\\)`.',
      '```js',
      'const formula = "\\[x\\]";',
      '```',
      '~~~',
      '\\(fenced code\\)',
      '~~~',
    ].join('\n')
  );
});
