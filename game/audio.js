// ASTRAEA SURVEY — sound. Every sound is a WebAudio oscillator blip
// generated in code: no audio files, no network, nothing to load.

let ctx = null;
let master = null;
let thrustNodes = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

/** One short tone. */
export function blip(freq, dur = 0.09, type = 'sine', vol = 1, slideTo = null) {
  if (!ctx || !master) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  } catch {
    // Audio is decoration; a failure must never break the game.
  }
}

export const sfx = {
  click() { blip(660, 0.05, 'square', 0.4); },
  scanStart() { blip(520, 0.12, 'sine', 0.8, 980); },
  scanTick() { blip(880, 0.04, 'sine', 0.35); },
  scanDone() { blip(740, 0.1, 'sine', 0.8); setTimeout(() => blip(1108, 0.16, 'sine', 0.8), 90); },
  harvest() { blip(392, 0.12, 'triangle', 0.9); setTimeout(() => blip(523, 0.14, 'triangle', 0.9), 110); setTimeout(() => blip(659, 0.2, 'triangle', 0.9), 230); },
  arrive() { blip(587, 0.1, 'sine', 0.7); setTimeout(() => blip(880, 0.18, 'sine', 0.7), 100); },
  warn() { blip(220, 0.18, 'sawtooth', 0.6, 160); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.28, 'triangle', 0.9), i * 140));
  },
  fail() {
    [330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sawtooth', 0.5), i * 170));
  },
};

/** A low engine hum while thrusting; call every frame with the state. */
export function setThrustHum(on) {
  if (!ctx || !master) return;
  try {
    if (on && !thrustNodes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.08);
      osc.connect(g);
      g.connect(master);
      osc.start();
      thrustNodes = { osc, g };
    } else if (!on && thrustNodes) {
      const { osc, g } = thrustNodes;
      g.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.1);
      setTimeout(() => { try { osc.stop(); } catch { /* already stopped */ } }, 150);
      thrustNodes = null;
    }
  } catch {
    thrustNodes = null;
  }
}
