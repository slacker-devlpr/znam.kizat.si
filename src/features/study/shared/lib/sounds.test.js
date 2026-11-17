import assert from 'node:assert/strict';
import test from 'node:test';
import { playUiSound, readUiSoundsEnabled, setUiSoundsEnabled } from './sounds.js';

test('sound cues respect the setting, throttle the slider, and do not play after muting', async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const starts = [];
  const frequencies = [];
  const stops = [];
  let resume;
  let context;
  class AudioContext {
    constructor() {
      context = this;
      this.state = 'running';
      this.currentTime = 1;
      this.destination = {};
    }

    createOscillator() {
      return {
        frequency: {
          setValueAtTime: (value) => frequencies.push(value),
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        start: (time) => starts.push(time),
        stop: (time) => stops.push(time),
      };
    }

    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }

    resume() {
      return new Promise((resolve) => { resume = resolve; });
    }
  }
  globalThis.window = { AudioContext };

  try {
    assert.equal(readUiSoundsEnabled(), true);
    playUiSound('unknown');
    assert.equal(context, undefined);
    playUiSound('flip');
    assert.equal(starts.length, 2);
    playUiSound('slider');
    playUiSound('slider');
    assert.equal(starts.length, 3);
    context.currentTime += 0.08;
    playUiSound('slider');
    assert.equal(starts.length, 4);
    playUiSound('count');
    playUiSound('count');
    assert.equal(starts.length, 6);
    assert.equal(frequencies[3], frequencies[4]);
    assert.equal(frequencies[4], frequencies[5]);

    context.state = 'suspended';
    playUiSound('success');
    setUiSoundsEnabled(false);
    assert.equal(values.get('znam_sounds_enabled'), 'false');
    context.state = 'running';
    resume();
    await Promise.resolve();
    assert.equal(starts.length, 6);
    playUiSound('click');
    assert.equal(starts.length, 6);
    setUiSoundsEnabled(true);
    playUiSound('know');
    assert.equal(starts.length, 8);

    const signatures = new Map();
    for (const name of ['click', 'navigate', 'select', 'flip', 'send', 'know', 'kinda', 'dont', 'success', 'complete']) {
      const start = frequencies.length;
      playUiSound(name);
      signatures.set(name, JSON.stringify({
        frequencies: frequencies.slice(start),
        starts: starts.slice(start),
        stops: stops.slice(start),
      }));
      assert.ok(frequencies.length > start, `${name} should play`);
    }
    assert.equal(new Set(signatures.values()).size, signatures.size);
    assert.ok(stops.every((stop, index) => stop > starts[index]));
  } finally {
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});
