// audio-synth.js — every sound is synthesized with WebAudio: soft
// footsteps, the brass key chime, the gate grinding open, a powder
// charge thump, the compass pulse, a sentry alarm sting and the
// finish arpeggio. No audio files, nothing loaded. M toggles mute.

export function createAudio() {
  return { ctx: null, muted: false };
}

function ensureContext(audio) {
  if (!audio.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
  }
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

function tone(audio, freq, durMs, type, gainPeak, slideTo) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + durMs / 1000);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durMs / 1000 + 0.02);
}

function noiseBurst(audio, durMs, gainPeak, lowpassHz) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const frames = Math.floor(ctx.sampleRate * durMs / 1000);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = lowpassHz;
  const gain = ctx.createGain();
  gain.gain.value = gainPeak;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

export const playStep = (a) => noiseBurst(a, 55, 0.05, 700);
export const playBump = (a) => tone(a, 92, 110, 'sine', 0.12, 58);
export const playKey = (a) => { tone(a, 1318, 160, 'triangle', 0.14); setTimeout(() => tone(a, 1760, 220, 'triangle', 0.14), 90); };
export const playShard = (a) => tone(a, 1568, 180, 'sine', 0.11, 2093);
export const playFlask = (a) => tone(a, 523, 200, 'sine', 0.1, 784);
export const playGate = (a) => { noiseBurst(a, 520, 0.16, 320); tone(a, 196, 520, 'sawtooth', 0.05, 130); };
export const playCharge = (a) => { noiseBurst(a, 420, 0.3, 240); tone(a, 65, 420, 'sine', 0.22, 38); };
export const playChalk = (a) => noiseBurst(a, 90, 0.06, 2600);
export const playPulse = (a) => tone(a, 880, 340, 'sine', 0.09, 1320);
export const playCaught = (a) => { tone(a, 392, 240, 'square', 0.08, 233); setTimeout(() => tone(a, 311, 300, 'square', 0.08, 185), 160); };
export const playFinish = (a) => {
  [523, 659, 784, 1047].forEach((f, i) =>
    setTimeout(() => tone(a, f, 420, 'triangle', 0.15), i * 140));
};

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}
