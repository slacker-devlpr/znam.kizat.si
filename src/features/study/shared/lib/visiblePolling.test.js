import assert from 'node:assert/strict';
import test from 'node:test';
import { startVisiblePolling } from './visiblePolling.js';

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      const current = listeners.get(type) || new Set();
      current.add(listener);
      listeners.set(type, current);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type) {
      for (const listener of listeners.get(type) || []) listener();
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
  };
}

function makePollingEnvironment(initialVisibility = 'visible') {
  const documentRef = Object.assign(createEventTarget(), {
    visibilityState: initialVisibility,
  });
  let tick;
  let cleared = false;

  return {
    documentRef,
    get tick() {
      return tick;
    },
    get cleared() {
      return cleared;
    },
    start(callback, options = {}) {
      return startVisiblePolling(callback, {
        ...options,
        documentRef,
        setIntervalFn(fn, delay) {
          assert.equal(delay, options.intervalMs);
          tick = fn;
          return 1;
        },
        clearIntervalFn(timer) {
          assert.equal(timer, 1);
          cleared = true;
        },
      });
    },
  };
}

test('refreshes immediately and on return to a visible tab, but not while hidden', async () => {
  const environment = makePollingEnvironment();
  let calls = 0;
  const stop = environment.start(() => {
    calls += 1;
  }, { intervalMs: 1000 });
  await Promise.resolve();
  assert.equal(calls, 1);

  environment.documentRef.visibilityState = 'hidden';
  environment.tick();
  await Promise.resolve();
  assert.equal(calls, 1);

  environment.documentRef.visibilityState = 'visible';
  environment.documentRef.dispatch('visibilitychange');
  await Promise.resolve();
  assert.equal(calls, 2);

  stop();
  assert.equal(environment.cleared, true);
  assert.equal(environment.documentRef.listenerCount('visibilitychange'), 0);
});

test('does not refresh on start when the document is hidden', async () => {
  const environment = makePollingEnvironment('hidden');
  let calls = 0;
  const stop = environment.start(() => {
    calls += 1;
  }, { intervalMs: 1000 });
  await Promise.resolve();
  assert.equal(calls, 0);

  environment.documentRef.visibilityState = 'visible';
  environment.documentRef.dispatch('visibilitychange');
  await Promise.resolve();
  assert.equal(calls, 1);
  stop();
});

test('serializes refreshes when a new refresh is requested during an in-flight call', async () => {
  const environment = makePollingEnvironment();
  let finishFirst;
  let calls = 0;
  let inFlight = 0;
  let maxInFlight = 0;
  const stop = environment.start(() => {
    calls += 1;
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    if (calls === 1) {
      return new Promise((resolve) => {
        finishFirst = () => {
          inFlight -= 1;
          resolve();
        };
      });
    }
    inFlight -= 1;
  }, { intervalMs: 1000 });

  environment.tick();
  assert.equal(calls, 1);
  finishFirst();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(calls, 2);
  assert.equal(maxInFlight, 1);
  stop();
});
