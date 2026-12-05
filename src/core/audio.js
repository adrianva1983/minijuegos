// Efectos de sonido sintetizados con Web Audio (sin ficheros) + vibración.
const KEY = 'mj:muted';

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isMuted(store = defaultStore()) {
  try {
    return store?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted, store = defaultStore()) {
  try {
    store?.setItem(KEY, muted ? '1' : '0');
  } catch {
    /* sin almacenamiento: solo dura esta sesión */
  }
  memMuted = muted;
  for (const cb of listeners) cb(muted);
}

let memMuted = null;
const listeners = new Set();
export const onMuteChange = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const muted = () => (memMuted ?? (memMuted = isMuted()));

let ctx = null;
let master = null;
function audio() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);
  return ctx;
}

/** Contexto de audio y salida general (para la música). null si no hay Web Audio. */
export function audioOut() {
  const a = audio();
  return a ? { ctx: a, out: master } : null;
}
export const mutedNow = () => muted();

/** Call from a user gesture so browsers allow sound. */
export function unlockAudio() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume();
}
if (typeof window !== 'undefined') {
  const unlock = () => unlockAudio();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

function tone({ freq = 440, to = freq, dur = 0.1, type = 'sine', vol = 0.5, delay = 0, attack = 0.005 }) {
  const a = audio();
  if (!a || a.state !== 'running') return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.2, vol = 0.4, freq = 1200, delay = 0 }) {
  const a = audio();
  if (!a || a.state !== 'running') return;
  const t0 = a.currentTime + delay;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const SOUNDS = {
  eat: () => tone({ freq: 520 + Math.random() * 300, to: 900 + Math.random() * 300, dur: 0.06, type: 'sine', vol: 0.18 }),
  boost: () => tone({ freq: 180, to: 120, dur: 0.12, type: 'sawtooth', vol: 0.05 }),
  kill: () => { tone({ freq: 400, to: 800, dur: 0.12, type: 'square', vol: 0.15 }); tone({ freq: 800, to: 1200, dur: 0.15, type: 'square', vol: 0.12, delay: 0.1 }); },
  die: () => { noise({ dur: 0.35, vol: 0.5, freq: 900 }); tone({ freq: 300, to: 60, dur: 0.5, type: 'sawtooth', vol: 0.25 }); },
  bounce: () => tone({ freq: 330, to: 300, dur: 0.05, type: 'square', vol: 0.12 }),
  wall: () => tone({ freq: 220, to: 200, dur: 0.04, type: 'square', vol: 0.08 }),
  brick: () => tone({ freq: 600 + Math.random() * 200, to: 400, dur: 0.08, type: 'triangle', vol: 0.25 }),
  metal: () => tone({ freq: 1400, to: 1300, dur: 0.12, type: 'square', vol: 0.08 }),
  explode: () => { noise({ dur: 0.4, vol: 0.6, freq: 700 }); tone({ freq: 120, to: 40, dur: 0.4, type: 'sine', vol: 0.5 }); },
  powerup: () => [0, 0.07, 0.14].forEach((d, i) => tone({ freq: 500 * (1 + i * 0.25), dur: 0.08, type: 'square', vol: 0.12, delay: d })),
  lifeLost: () => tone({ freq: 400, to: 100, dur: 0.45, type: 'triangle', vol: 0.35 }),
  jump: () => tone({ freq: 300, to: 620, dur: 0.12, type: 'square', vol: 0.1 }),
  doubleJump: () => tone({ freq: 500, to: 950, dur: 0.12, type: 'square', vol: 0.1 }),
  land: () => noise({ dur: 0.06, vol: 0.15, freq: 500 }),
  coin: () => { tone({ freq: 990, dur: 0.06, type: 'square', vol: 0.1 }); tone({ freq: 1320, dur: 0.12, type: 'square', vol: 0.1, delay: 0.06 }); },
  crash: () => { noise({ dur: 0.3, vol: 0.5, freq: 1500 }); tone({ freq: 200, to: 50, dur: 0.35, type: 'sawtooth', vol: 0.2 }); },
  flip: () => tone({ freq: 700, to: 500, dur: 0.05, type: 'triangle', vol: 0.15 }),
  match: () => { tone({ freq: 660, dur: 0.08, type: 'sine', vol: 0.25 }); tone({ freq: 990, dur: 0.14, type: 'sine', vol: 0.25, delay: 0.08 }); },
  miss: () => tone({ freq: 240, to: 180, dur: 0.15, type: 'triangle', vol: 0.2 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.16, type: 'square', vol: 0.12, delay: i * 0.11 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.25, delay: i * 0.16 })),
  // Karts
  count: () => tone({ freq: 440, dur: 0.18, type: 'square', vol: 0.15 }),
  go: () => tone({ freq: 880, dur: 0.45, type: 'square', vol: 0.15 }),
  item: () => [0, 0.05, 0.1, 0.15].forEach((d, i) => tone({ freq: 600 + i * 150, dur: 0.05, type: 'square', vol: 0.08, delay: d })),
  miniTurbo: () => tone({ freq: 300, to: 900, dur: 0.25, type: 'sawtooth', vol: 0.08 }),
  spin: () => { tone({ freq: 700, to: 150, dur: 0.6, type: 'triangle', vol: 0.25 }); noise({ dur: 0.25, vol: 0.2, freq: 2000 }); },
  rocket: () => noise({ dur: 0.35, vol: 0.25, freq: 3000 }),
  bump: () => noise({ dur: 0.08, vol: 0.2, freq: 800 }),
  pad: () => { tone({ freq: 400, to: 1400, dur: 0.3, type: 'sawtooth', vol: 0.08 }); noise({ dur: 0.25, vol: 0.12, freq: 4000 }); },
  mud: () => noise({ dur: 0.3, vol: 0.3, freq: 400 }),
  rumble: () => noise({ dur: 0.12, vol: 0.14, freq: 260 }),
  roll: () => tone({ freq: 900 + Math.random() * 400, dur: 0.03, type: 'square', vol: 0.05 }),
  lap: () => { tone({ freq: 784, dur: 0.1, type: 'square', vol: 0.12 }); tone({ freq: 1047, dur: 0.18, type: 'square', vol: 0.12, delay: 0.1 }); },
};

/** Motor continuo cuyo tono sube con la velocidad. set(0..1, turbo); stop() al salir. */
export function createEngine() {
  let osc = null, osc2 = null, gain = null, filter = null;
  const ensure = (a) => {
    if (osc) return;
    osc = a.createOscillator();
    osc2 = a.createOscillator();
    osc.type = 'sawtooth';
    osc2.type = 'square';
    filter = a.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    gain = a.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(master);
    osc.start();
    osc2.start();
  };
  return {
    set(speed01, boosting = false) {
      const a = ctx;
      if (!a || a.state !== 'running') return;
      ensure(a);
      const now = a.currentTime;
      const on = !muted();
      osc.frequency.setTargetAtTime(48 + speed01 * 95 + (boosting ? 30 : 0), now, 0.06);
      osc2.frequency.setTargetAtTime((48 + speed01 * 95) * 0.5, now, 0.06);
      gain.gain.setTargetAtTime(on ? 0.05 + speed01 * 0.05 : 0, now, 0.08);
    },
    stop() {
      if (!osc) return;
      const now = ctx.currentTime;
      gain.gain.setTargetAtTime(0, now, 0.05);
      osc.stop(now + 0.3);
      osc2.stop(now + 0.3);
      osc = null;
    },
  };
}

const lastPlayed = new Map();
/** Plays a named effect; the same effect at most every `minGap` seconds. */
export function sfx(name, minGap = 0.04) {
  if (muted()) return;
  const now = globalThis.performance?.now() ?? 0;
  if (now - (lastPlayed.get(name) ?? -1e9) < minGap * 1000) return;
  lastPlayed.set(name, now);
  try {
    SOUNDS[name]?.();
  } catch {
    /* audio no disponible */
  }
}

export function vibrate(pattern) {
  if (muted()) return;
  // Chrome bloquea (y avisa en consola) si aún no ha habido un toque real.
  const ua = globalThis.navigator?.userActivation;
  if (ua && !ua.hasBeenActive) return;
  try {
    globalThis.navigator?.vibrate?.(pattern);
  } catch {
    /* sin vibración */
  }
}
