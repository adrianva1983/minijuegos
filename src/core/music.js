// Música de fondo sintetizada con Web Audio (sin ficheros): un bucle de 8 compases por tema,
// compuesto al vuelo a partir de una escala, una progresión de acordes y una semilla.
import { makeRng } from './math.js';
import { audioOut, mutedNow } from './audio.js';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  arabic: [0, 1, 4, 5, 7, 8, 10],
};

/**
 * Canción de cada tema. root: nota MIDI de la tónica; prog: grados de la escala de los 4 acordes;
 * lead: forma de onda de la melodía; drums: 'rock' (bombo, caja y charles) o 'soft' (sin caja).
 */
export const SONGS = {
  meadow: { bpm: 132, root: 60, scale: 'major', prog: [0, 3, 4, 0], lead: 'square', drums: 'rock', seed: 11 },
  desert: { bpm: 116, root: 57, scale: 'arabic', prog: [0, 1, 0, 6], lead: 'triangle', drums: 'soft', seed: 23 },
  neon: { bpm: 142, root: 57, scale: 'minor', prog: [0, 5, 2, 6], lead: 'sawtooth', drums: 'rock', seed: 37 },
  snow: { bpm: 112, root: 64, scale: 'major', prog: [0, 5, 3, 4], lead: 'triangle', drums: 'soft', seed: 41 },
  beach: { bpm: 124, root: 62, scale: 'major', prog: [0, 4, 5, 3], lead: 'triangle', drums: 'rock', seed: 53 },
  volcano: { bpm: 150, root: 52, scale: 'minor', prog: [0, 0, 5, 6], lead: 'sawtooth', drums: 'rock', seed: 67 },
  jungle: { bpm: 128, root: 58, scale: 'dorian', prog: [0, 3, 0, 4], lead: 'square', drums: 'rock', seed: 71 },
  night: { bpm: 104, root: 55, scale: 'minor', prog: [0, 5, 3, 4], lead: 'triangle', drums: 'soft', seed: 83 },
  sky: { bpm: 120, root: 65, scale: 'major', prog: [0, 3, 5, 4], lead: 'sine', drums: 'soft', seed: 97 },
};

// Ritmos de la melodía (1 = nota) en un compás de 16 semicorcheas.
const RHYTHMS = [
  [1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0],
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0],
  [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
  [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
];
export const BAR = 16;
export const BARS = 8;

/** Compone el bucle de un tema: arrays de BAR*BARS pasos con notas MIDI (o null) y la batería. */
export function songPattern(kind) {
  const def = SONGS[kind] ?? SONGS.meadow;
  const sc = SCALES[def.scale];
  const rng = makeRng(def.seed);
  const n = sc.length;
  const midi = (deg, oct = 0) => def.root + 12 * (oct + Math.floor(deg / n)) + sc[((deg % n) + n) % n];
  let deg = 4;
  const makeBar = (chord, end = false) => {
    const r = RHYTHMS[Math.floor(rng() * RHYTHMS.length)];
    const last = r.lastIndexOf(1);
    return r.map((on, i) => {
      if (!on) return null;
      if (end && i === last) deg = chord + (chord + n <= 11 ? n : 0); // acaba en la raíz del acorde
      else if (i % 4 === 0) {
        // En los tiempos fuertes, la nota del acorde más cercana a la anterior
        const tones = [chord - n + 4, chord, chord + 2, chord + 4, chord + n];
        deg = tones.reduce((a, b) => (Math.abs(b - deg) < Math.abs(a - deg) ? b : a));
      } else deg += rng() < 0.5 ? 1 : -1;
      deg = Math.max(-2, Math.min(11, deg));
      return midi(deg);
    });
  };
  const chords = [...def.prog, ...def.prog];
  const a = def.prog.map((c) => makeBar(c));
  const b = makeBar(def.prog[3], true);
  const leadBars = [a[0], a[1], a[2], a[3], a[0], a[1], a[2], b];
  const lead = leadBars.flat();
  const bass = [], drum = [];
  chords.forEach((c) => {
    for (let i = 0; i < BAR; i++) {
      bass.push(i === 0 || i === 6 ? midi(c, -2) : i === 8 ? midi(c + 4, -2) : i === 12 || i === 14 ? midi(c, -1) : null);
      const kick = i === 0 || i === 8 || (def.drums === 'rock' && i === 10);
      const snare = def.drums === 'rock' && (i === 4 || i === 12);
      drum.push(kick ? 'k' : snare ? 's' : i % 2 === 0 ? 'h' : null);
    }
  });
  return { kind: SONGS[kind] ? kind : 'meadow', bpm: def.bpm, wave: def.lead, steps: lead.length, lead, bass, drum };
}

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

let noiseBuf = null;
function noiseBuffer(ctx) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function note(ctx, out, type, freq, t0, dur, vol) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function hit(ctx, out, kind, t0) {
  if (kind === 'k') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(140, t0);
    osc.frequency.exponentialRampToValueAtTime(40, t0 + 0.12);
    g.gain.setValueAtTime(0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.17);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = kind === 'h' ? 'highpass' : 'bandpass';
  f.frequency.value = kind === 'h' ? 7000 : 1800;
  const g = ctx.createGain();
  const dur = kind === 'h' ? 0.04 : 0.12;
  g.gain.setValueAtTime(kind === 'h' ? 0.08 : 0.22, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 0.5, dur + 0.02);
}

/**
 * Reproductor: play(kind) empieza (o sigue) la canción del tema; stop() la corta.
 * Respeta el silencio global: mientras está silenciado no programa notas.
 */
export function createMusic() {
  let timer = null, song = null, step = 0, next = 0, bus = null;
  const VOL = 0.5;
  function schedule() {
    const o = audioOut();
    if (!o || o.ctx.state !== 'running' || !song) return;
    const { ctx } = o;
    if (!bus) {
      bus = ctx.createGain();
      bus.gain.value = VOL;
      bus.connect(o.out);
    }
    const dur = 60 / song.bpm / 4;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05; // tras un parón, no recupera notas atrasadas
    while (next < ctx.currentTime + 0.25) {
      if (!mutedNow()) {
        const l = song.lead[step], b = song.bass[step], d = song.drum[step];
        if (l) note(ctx, bus, song.wave, hz(l), next, dur * 1.8, song.wave === 'sawtooth' || song.wave === 'square' ? 0.05 : 0.09);
        if (b) note(ctx, bus, 'triangle', hz(b), next, dur * 1.6, 0.16);
        if (d) hit(ctx, bus, d, next);
      }
      step = (step + 1) % song.steps;
      next += dur;
    }
  }
  return {
    play(kind) {
      if (!song || song.kind !== (SONGS[kind] ? kind : 'meadow')) {
        song = songPattern(kind);
        step = 0;
      }
      if (timer) return;
      const o = audioOut();
      if (bus && o) bus.gain.setTargetAtTime(VOL, o.ctx.currentTime, 0.05);
      else if (o) {
        bus = o.ctx.createGain();
        bus.gain.value = VOL;
        bus.connect(o.out);
      }
      next = 0;
      timer = setInterval(schedule, 60);
      schedule();
    },
    stop() {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
      const o = audioOut();
      if (bus && o) bus.gain.setTargetAtTime(0, o.ctx.currentTime, 0.04); // corta lo ya programado
    },
    get playing() { return !!timer; },
  };
}
