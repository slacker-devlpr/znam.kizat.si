let audioContext;
let audioUnavailable = false;
let soundsEnabled;
let lastSliderSound = -Infinity;
const SOUNDS_ENABLED_KEY = 'znam_sounds_enabled';

const SLIDER_CUE = [{ frequency: 523, endFrequency: 440, duration: 0.045, volume: 0.009 }];

const SOUND_CUES = {
  click: [
    { frequency: 440, endFrequency: 330, duration: 0.065, volume: 0.014, type: 'triangle' },
  ],
  navigate: [
    { frequency: 440, endFrequency: 494, duration: 0.11, volume: 0.014 },
    { frequency: 659, delay: 0.035, duration: 0.12, volume: 0.008 },
  ],
  select: [
    { frequency: 494, endFrequency: 523, duration: 0.09, volume: 0.014 },
  ],
  slider: SLIDER_CUE,
  count: SLIDER_CUE,
  flip: [
    { frequency: 330, endFrequency: 494, duration: 0.12, volume: 0.012, type: 'triangle' },
    { frequency: 659, delay: 0.045, duration: 0.12, volume: 0.007 },
  ],
  send: [
    { frequency: 440, endFrequency: 659, duration: 0.12, volume: 0.012 },
    { frequency: 784, delay: 0.05, duration: 0.1, volume: 0.006 },
  ],
  know: [
    { frequency: 523, duration: 0.13, volume: 0.013 },
    { frequency: 659, delay: 0.045, duration: 0.16, volume: 0.011 },
  ],
  kinda: [
    { frequency: 440, duration: 0.12, volume: 0.013 },
    { frequency: 523, delay: 0.045, duration: 0.13, volume: 0.009 },
  ],
  dont: [
    { frequency: 392, duration: 0.13, volume: 0.012 },
    { frequency: 440, delay: 0.045, duration: 0.14, volume: 0.008 },
  ],
  success: [
    { frequency: 523, duration: 0.22, volume: 0.012 },
    { frequency: 659, delay: 0.09, duration: 0.24, volume: 0.011 },
    { frequency: 784, delay: 0.18, duration: 0.34, volume: 0.009 },
  ],
  complete: [
    { frequency: 440, duration: 0.18, volume: 0.011 },
    { frequency: 523, delay: 0.08, duration: 0.24, volume: 0.009 },
  ],
};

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

export function playUiSound(name) {
  if (!readUiSoundsEnabled()) return;

  const cues = SOUND_CUES[name];
  if (!cues) return;
  const context = getAudioContext();
  if (!context) return;

  const play = () => {
    if (!readUiSoundsEnabled() || context.state !== 'running') return;
    if (name === 'slider') {
      if (context.currentTime - lastSliderSound < 0.075) return;
      lastSliderSound = context.currentTime;
    }
    cues.forEach((cue) => playTone(context, cue));
  };
  if (context.state === 'suspended') {
    context.resume().then(play).catch((error) => {
      console.warn('Could not start interface sounds.', error);
    });
  } else {
    play();
  }
}
