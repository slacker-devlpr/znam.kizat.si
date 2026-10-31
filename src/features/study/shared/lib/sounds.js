let audioContext;
let audioUnavailable = false;
let soundsEnabled;
let noiseBuffer;
const SOUNDS_ENABLED_KEY = 'znam_sounds_enabled';

const SOUND_CUES = {
  click: [
    { frequency: 180, endFrequency: 82, duration: 0.11, volume: 0.024, type: 'triangle' },
    { frequency: 680, endFrequency: 260, duration: 0.035, volume: 0.007, type: 'triangle' },
  ],
  // Air moving instead of a pitched thump, so dragging the slider sounds like
  // one soft swish rather than a row of separate clicks.
  slider: [
    {
      noise: true,
      frequency: 620,
      endFrequency: 2800,
      q: 0.7,
      duration: 0.22,
      volume: 0.05,
    },
  ],
  flip: [{ frequency: 340, endFrequency: 210, duration: 0.075, volume: 0.014, type: 'triangle' }],
  next: [
    { frequency: 620, duration: 0.07, volume: 0.016 },
    { frequency: 830, delay: 0.045, duration: 0.09, volume: 0.012 },
  ],
  success: [
    { frequency: 520, delay: 0.56, duration: 0.11, volume: 0.014 },
    { frequency: 660, delay: 0.67, duration: 0.12, volume: 0.012 },
    { frequency: 790, delay: 0.78, duration: 0.16, volume: 0.01 },
  ],
};

// Range inputs emit a change per step, so limit the swish to a steady stream
// while the thumb is being dragged instead of stacking a burst per step.
const SOUND_MIN_INTERVAL = { slider: 120 };
const lastPlayedAt = {};

export function readUiSoundsEnabled() {
  if (soundsEnabled !== undefined) return soundsEnabled;

  try {
    soundsEnabled = localStorage.getItem(SOUNDS_ENABLED_KEY) !== 'false';
  } catch {
    soundsEnabled = true;
  }
  return soundsEnabled;
}

export function setUiSoundsEnabled(enabled) {
  soundsEnabled = enabled;
  try {
    localStorage.setItem(SOUNDS_ENABLED_KEY, String(enabled));
  } catch {
    // Keep the setting for this session if storage is unavailable.
  }
}

function getAudioContext() {
  if (audioUnavailable || typeof window === 'undefined') return null;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    audioUnavailable = true;
    return null;
  }

  if (!audioContext) {
    try {
      audioContext = new AudioContextConstructor();
    } catch (error) {
      audioUnavailable = true;
      console.warn('Interface sounds are unavailable.', error);
      return null;
    }
  }

  return audioContext;
}

function playTone(context, cue) {
  const startAt = context.currentTime + (cue.delay || 0);
  const endAt = startAt + cue.duration;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = cue.type || 'sine';
  oscillator.frequency.setValueAtTime(cue.frequency, startAt);
  if (cue.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(cue.endFrequency, endAt);
  }

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(cue.volume, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, endAt);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(endAt);
}

function getNoiseBuffer(context) {
  if (noiseBuffer) return noiseBuffer;

  const length = Math.floor(context.sampleRate);
  noiseBuffer = context.createBuffer(1, length, context.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

// Broad band-passed noise sweeping upwards reads as air moving ("swish").
// A random buffer offset keeps repeated swishes from sounding identical.
function playSwish(context, cue) {
  const startAt = context.currentTime + (cue.delay || 0);
  const endAt = startAt + cue.duration;
  const buffer = getNoiseBuffer(context);
  const offset = Math.random() * Math.max(0, buffer.duration - cue.duration - 0.01);

  const source = context.createBufferSource();
  source.buffer = buffer;

  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(cue.q || 0.7, startAt);
  filter.frequency.setValueAtTime(cue.frequency, startAt);
  filter.frequency.exponentialRampToValueAtTime(cue.endFrequency, endAt);

  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(cue.volume, startAt + cue.duration * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  source.start(startAt, offset);
  source.stop(endAt);
}

export function playUiSound(name) {
  if (!readUiSoundsEnabled()) return;

  const minInterval = SOUND_MIN_INTERVAL[name];
  if (minInterval) {
    const now = performance.now();
    const last = lastPlayedAt[name];
    if (last !== undefined && now - last < minInterval) return;
    lastPlayedAt[name] = now;
  }

  const context = getAudioContext();
  const cues = SOUND_CUES[name];
  if (!context || !cues) return;

  const play = () =>
    cues.forEach((cue) => (cue.noise ? playSwish(context, cue) : playTone(context, cue)));
  if (context.state === 'suspended') {
    context.resume().then(play).catch((error) => {
      console.warn('Could not start interface sounds.', error);
    });
  } else {
    play();
  }
}
