import assert from 'node:assert/strict';
import test from 'node:test';
import { attachSheetDrag } from './sheetDrag.js';

class TestElement {
  constructor(parentElement = null) {
    this.parentElement = parentElement;
    this.scrollHeight = 0;
    this.clientHeight = 0;
    this.scrollTop = 0;
  }
  closest() { return this.control ? this : null; }
}

const previousElement = globalThis.Element;
const previousWindow = globalThis.window;
globalThis.Element = TestElement;
globalThis.window = { getComputedStyle: () => ({ overflowY: 'auto' }) };
test.after(() => {
  if (previousElement === undefined) delete globalThis.Element;
  else globalThis.Element = previousElement;
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
});

function setup(t, { enabled = true, scrollTop = 0, control = false } = {}) {
  const listeners = new Map();
  const sheet = new TestElement();
  sheet.addEventListener = (name, handler) => listeners.set(name, handler);
  sheet.removeEventListener = (name) => listeners.delete(name);
  const scroller = new TestElement(sheet);
  Object.assign(scroller, { scrollHeight: 600, clientHeight: 200, scrollTop });
  const target = new TestElement(scroller);
  target.control = control;
  const calls = [];
  const cleanup = attachSheetDrag(sheet, {
    canStart: () => enabled,
    onStart: () => calls.push('start'),
    onMove: (offset) => calls.push(['move', offset]),
    onFinish: (offset, close) => calls.push(['finish', offset, close]),
  });
  t.after(cleanup);

  const send = (name, x, y, { touches = 1, cancelable = true } = {}) => {
    const touch = { identifier: 1, clientX: x, clientY: y };
    const event = {
      target,
      touches: touches ? [touch] : [],
      changedTouches: [touch],
      cancelable,
      preventDefault() { this.prevented = true; },
    };
    listeners.get(name)(event);
    return event;
  };
  return { calls, send, scroller };
}

test('a downward drag from sheet content closes and suppresses the click', (t) => {
  const { calls, send } = setup(t);
  send('touchstart', 10, 10);
  assert.equal(send('touchmove', 12, 110).prevented, true);
  assert.equal(send('touchend', 12, 110, { touches: 0 }).prevented, true);
  assert.deepEqual(calls, ['start', ['move', 100], ['finish', 100, true]]);
});

test('scrolling up, horizontally, or from a scrolled container stays native', (t) => {
  for (const [options, x, y] of [
    [{ scrollTop: 50 }, 10, 110],
    [{}, 10, -90],
    [{}, 110, 30],
  ]) {
    const { calls, send } = setup(t, options);
    send('touchstart', 10, 10);
    assert.equal(send('touchmove', x, y).prevented, undefined);
    send('touchend', x, y, { touches: 0 });
    assert.deepEqual(calls, []);
  }
});

test('cancelled gestures settle without closing', (t) => {
  const { calls, send } = setup(t);
  send('touchstart', 0, 0);
  send('touchmove', 0, 100);
  send('touchcancel', 0, 100, { touches: 0 });
  assert.deepEqual(calls, ['start', ['move', 100], ['finish', 100, false]]);
});

test('a short drag settles without closing', (t) => {
  const { calls, send } = setup(t);
  send('touchstart', 0, 0);
  send('touchmove', 0, 10);
  send('touchend', 0, 10, { touches: 0 });
  assert.deepEqual(calls, ['start', ['move', 10], ['finish', 10, false]]);
});

test('disabled sheets and editable controls do not start a drag', (t) => {
  for (const options of [{ enabled: false }, { control: true }]) {
    const { calls, send } = setup(t, options);
    send('touchstart', 0, 0);
    send('touchmove', 0, 100);
    send('touchend', 0, 100, { touches: 0 });
    assert.deepEqual(calls, []);
  }
});
