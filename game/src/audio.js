// Original synthesized sound: every effect is a small WebAudio recipe, no audio files.
// Sound starts on the player's first click, and the mute button silences the lot.

let ctx = null;
let master = null;
let muted = false;

/** Create the audio context on first use; returns false where WebAudio is unavailable. */
export function initAudio() {
  if (ctx) return true;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return false;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return true;
}

/** Silence or restore all sound; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

/** One enveloped oscillator note. */
function tone(freq, seconds, type, gain, slideTo) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  env.gain.setValueAtTime(gain, now);
  env.gain.exponentialRampToValueAtTime(0.0008, now + seconds);
  osc.connect(env);
  env.connect(master);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

/** A short filtered noise burst, for thocks, splashes and rustles. */
function noise(seconds, gain, filterFreq) {
  if (!ctx || muted) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const env = ctx.createGain();
  env.gain.value = gain;
  source.connect(filter);
  filter.connect(env);
  env.connect(master);
  source.start();
}

/** The soft thock of gathering wood, stone or plants. */
export function sfxGather() { noise(0.09, 0.35, 900); tone(180, 0.07, 'triangle', 0.12, 120); }

/** The two-note chime of a finished craft or build. */
export function sfxCraft() { tone(660, 0.12, 'triangle', 0.16); setTimeout(() => tone(880, 0.16, 'triangle', 0.14), 70); }

/** The whoosh of an axe swing. */
export function sfxSwing() { noise(0.12, 0.16, 2400); }

/** A dull thud when a swing lands. */
export function sfxHit() { tone(140, 0.1, 'square', 0.12, 80); noise(0.06, 0.2, 700); }

/** The player's hurt grunt. */
export function sfxHurt() { tone(220, 0.14, 'sawtooth', 0.1, 140); }

/** A quick munch when eating. */
export function sfxEat() { noise(0.07, 0.25, 1200); setTimeout(() => noise(0.07, 0.2, 1000), 90); }

/** A splash at the pond. */
export function sfxDrink() { noise(0.22, 0.2, 1600); tone(420, 0.18, 'sine', 0.07, 300); }

/** An angry buzz when bees or wasps sting. */
export function sfxSting() { tone(190, 0.16, 'sawtooth', 0.09, 260); }

/** A low growl for the bear. */
export function sfxBear() { tone(82, 0.5, 'sawtooth', 0.14, 64); tone(58, 0.5, 'square', 0.07, 50); }

/** A rising howl for the wolf pack. */
export function sfxWolf() { tone(392, 0.7, 'sine', 0.1, 587); setTimeout(() => tone(440, 0.5, 'sine', 0.06, 523), 180); }

/** A little arpeggio when the season wheel turns at dawn. */
export function sfxSeason() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.22, 'triangle', 0.12), i * 90));
}

/** A warm major chord for victory. */
export function sfxWin() {
  [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => tone(freq, 0.5, 'triangle', 0.13), i * 110));
}

/** A falling pair for defeat. */
export function sfxLose() { tone(330, 0.3, 'triangle', 0.13, 262); setTimeout(() => tone(220, 0.45, 'triangle', 0.12, 165), 200); }
