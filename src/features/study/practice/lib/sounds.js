let audioContext;
let audioUnavailable = false;

const SOUND_CUES = {
  click: [{ frequency: 1050, endFrequency: 760, duration: 0.035, volume: 0.018 }],
  flip: [{ frequency: 480, endFrequency: 690, duration: 0.09, volume: 0.022, type: 'triangle' }],
  next: [
    { frequency: 620, duration: 0.07, volume: 0.016 },
    { frequency: 830, delay: 0.045, duration: 0.09, volume: 0.012 },
  ],
};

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
      console.warn('Practice sounds are unavailable.', error);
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

export function playPracticeSound(name) {
  const context = getAudioContext();
  const cues = SOUND_CUES[name];
  if (!context || !cues) return;

  const play = () => cues.forEach((cue) => playTone(context, cue));
  if (context.state === 'suspended') {
    context.resume().then(play).catch((error) => {
      console.warn('Could not start practice sounds.', error);
    });
  } else {
    play();
  }
}
