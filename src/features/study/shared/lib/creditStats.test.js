import assert from 'node:assert/strict';
import test from 'node:test';
import { creditStats, creditWord } from './creditStats.js';

const limits = {
  capacity: 40,
  daily: 6,
  tutorCost: 1,
  conversionCost: 2,
};

test('credit stats cap the next refill at the remaining capacity', () => {
  assert.deepEqual(creditStats({ ...limits, remaining: 39 }), {
    balance: 39,
    capacity: 40,
    percentage: 98,
    empty: false,
    full: false,
    tutorMessages: 39,
    documentConversions: 19,
    nextAddition: 1,
  });
});

test('credit stats handle empty, full, and out-of-range balances', () => {
  assert.equal(creditStats({ ...limits, remaining: 0 }).nextAddition, 6);
  assert.equal(creditStats({ ...limits, remaining: 0 }).empty, true);
  assert.equal(creditStats({ ...limits, remaining: 100 }).balance, 40);
  assert.equal(creditStats({ ...limits, remaining: 100 }).nextAddition, 0);
  assert.equal(creditStats({ ...limits, remaining: 100 }).full, true);
});

test('credit wording follows the displayed refill count', () => {
  assert.equal(creditWord(1), 'kredit');
  assert.equal(creditWord(2), 'kredita');
  assert.equal(creditWord(3), 'kredite');
  assert.equal(creditWord(6), 'kreditov');
});
