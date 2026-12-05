// Contrarreloj: graba tu mejor carrera en un circuito y la reproduce como un kart fantasma.
// Sin dibujo ni almacenamiento: solo datos, para poder probarlo.
import { angleDiff } from '../../core/math.js';

export const GHOST_STEP = 0.1; // s entre muestras (10 por segundo)
const PER = 4; // x, y, ángulo, giro (la altura va aparte, en h: las grabaciones de antes no la tienen)

/** Graba la posición de un kart cada GHOST_STEP segundos desde la salida. */
export function createRecorder(step = GHOST_STEP) {
  const f = [], h = [];
  let next = 0;
  return {
    /** Llamar en cada paso con el tiempo de carrera (race.time). */
    add(time, k) {
      while (time >= next) {
        f.push(Math.round(k.x), Math.round(k.y), Math.round(k.angle * 100) / 100, Math.round((k.driftDir || k.steer || 0) * 10) / 10);
        h.push(Math.round(k.z ?? 0));
        next += step;
      }
    },
    /** La carrera grabada: { time, laps, step, f, h }. */
    finish(time, lapTimes) {
      return { time, laps: lapTimes.map((v) => Math.round(v * 1000) / 1000), step, f: f.slice(), h: h.slice() };
    },
  };
}

/**
 * Dónde está el fantasma en ese momento: { x, y, z, angle, steer, done } (interpolado entre muestras; z es null
 * en las grabaciones sin altura),
 * o null si no hay grabación. Al acabar su carrera se queda en la última muestra con done = true.
 */
export function sampleGhost(g, time) {
  const n = g?.f ? Math.floor(g.f.length / PER) : 0;
  if (!n) return null;
  const pos = Math.max(0, time / g.step);
  const i = Math.min(Math.floor(pos), n - 1);
  const j = Math.min(i + 1, n - 1);
  const u = i === j ? 0 : pos - i;
  const a = i * PER, b = j * PER, f = g.f;
  return {
    x: f[a] + (f[b] - f[a]) * u,
    y: f[a + 1] + (f[b + 1] - f[a + 1]) * u,
    angle: f[a + 2] + angleDiff(f[b + 2], f[a + 2]) * u,
    steer: f[a + 3] + (f[b + 3] - f[a + 3]) * u,
    z: g.h ? g.h[i] + (g.h[j] - g.h[i]) * u : null,
    done: time >= g.time,
  };
}

/** Diferencia con el fantasma al acabar la vuelta n (1, 2…): < 0 si vas por delante. null si no hay dato. */
export function lapGap(g, lap, time) {
  if (!g?.laps || lap < 1 || lap > g.laps.length) return null;
  const ghostAt = g.laps.slice(0, lap).reduce((s, v) => s + v, 0);
  return time - ghostAt;
}

/** «−1,2» / «+0,8»: diferencia con el fantasma, en segundos con una décima. */
export const gapText = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1).replace('.', ',')}`;

/** Comprueba que una grabación leída del almacenamiento tiene buena pinta. */
export const validGhost = (g) =>
  !!g && typeof g.time === 'number' && g.time > 0 && typeof g.step === 'number' && g.step > 0 &&
  Array.isArray(g.f) && g.f.length >= PER && g.f.length % PER === 0 && g.f.every(Number.isFinite) &&
  Array.isArray(g.laps) &&
  (g.h === undefined || (Array.isArray(g.h) && g.h.length === g.f.length / PER && g.h.every(Number.isFinite)));

/**
 * Repetición: dónde iba el kart grabado en ese momento y cómo iba su cronómetro
 * ({ x, y, z, angle, steer, done, lapTimes, lapStart }), para dibujarlo como si corriera.
 */
export function replayFrame(g, time) {
  const s = sampleGhost(g, time);
  if (!s) return null;
  const lapTimes = [];
  let lapStart = 0;
  for (const v of g.laps ?? []) {
    if (lapStart + v > time) break;
    lapTimes.push(v);
    lapStart += v;
  }
  return { ...s, lapTimes, lapStart };
}

/**
 * Tabla de récords: una línea por circuito con la mejor vuelta y la mejor carrera de contrarreloj.
 * laps: { [circuito]: segundos }; races: { [circuito]: segundos }; clock: formato del tiempo.
 */
export function recordLines(names, laps, races, clock) {
  return names.map((n) => {
    const l = laps?.[n], r = races?.[n];
    return `${n}: ${l ? `vuelta ${clock(l)}` : 'vuelta —'} · ${r ? `carrera ${clock(r)}` : 'carrera —'}`;
  });
}
