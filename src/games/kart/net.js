// Piezas de la carrera online que no dependen de Firebase: códigos de sala, paquetes de estado
// de cada kart e interpolación de los karts de los demás. Con tests en tests/kart-net.test.js.
import { angleDiff } from '../../core/math.js';
import { KART_NAMES, nearest } from './logic.js';
import { groundAt } from './track-geo.js';

export const MAX_PLAYERS = 6;
export const SEND_EVERY = 0.1; // s entre envíos del estado de cada kart (10 por segundo)
export const INTERP_DELAY = 0.15; // s: los karts de los demás se dibujan un poco «en el pasado», entre dos paquetes
const MAX_AHEAD = 0.25; // s que se adivina como mucho si falta un paquete
const BUF_LEN = 8;
// Versión del protocolo de las salas: 2 añade la altura y el punto de la pista de cada kart (pistas a varios niveles).
export const PROTO = 2;

/** null si se puede entrar en la sala; 'update' si es de una versión más nueva; 'old-room' si de una más vieja. */
export function roomVersionError(meta) {
  const p = meta?.proto ?? 1;
  return p === PROTO ? null : p > PROTO ? 'update' : 'old-room';
}

// Sin vocales: así no salen palabras feas.
export const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_RE = /^[A-Z]{4}$/;

export function makeCode(rng = Math.random) {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)];
  return c;
}

export const normalizeCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * Estado de un kart en un array corto: [t, x, y, ángulo, velocidad, giro, derrape, dirDerrape, turbo, trompo, fuera,
 * vueltas, progreso, tiempoMeta, monedas, carrera, altura, punto de la pista].
 */
export function packKart(k, race, raceNo) {
  return [
    r3(race.time), r1(k.x), r1(k.y), r3(k.angle), Math.round(k.speed), r3(k.steer ?? 0),
    r3(k.drift), k.driftDir, r3(k.boost), r3(k.spin), k.offroad ? 1 : 0,
    k.lapsDone, k.progress, k.finished ? r3(k.finishTime) : -1, k.coins, raceNo, r1(k.z ?? 0), k.idx,
  ];
}

export function unpackKart(a) {
  if (!Array.isArray(a) || a.length < 16 || !a.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  return {
    t: a[0], x: a[1], y: a[2], angle: a[3], speed: a[4], steer: a[5], drift: a[6], driftDir: a[7],
    boost: a[8], spin: a[9], offroad: a[10] === 1, lapsDone: a[11], progress: a[12], finishTime: a[13], coins: a[14], race: a[15],
    // Los paquetes de antes no llevan altura ni punto de la pista.
    z: a.length >= 18 ? a[16] : null, idx: a.length >= 18 && Number.isInteger(a[17]) && a[17] >= 0 ? a[17] : null,
  };
}

/** Guarda un paquete en orden de tiempo (los que llegan tarde se descartan). */
export function pushSnapshot(buf, snap) {
  if (buf.length && snap.t <= buf[buf.length - 1].t) return;
  buf.push(snap);
  if (buf.length > BUF_LEN) buf.splice(0, buf.length - BUF_LEN);
}

const lerp = (a, b, f) => a + (b - a) * f;

/** Estado de un kart remoto en el instante t (del reloj de la carrera). */
export function sampleBuffer(buf, t) {
  if (!buf.length) return null;
  if (t <= buf[0].t) return buf[0];
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / (b.t - a.t || 1);
      return {
        ...b,
        x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), angle: a.angle + angleDiff(b.angle, a.angle) * f,
        speed: lerp(a.speed, b.speed, f), steer: lerp(a.steer, b.steer, f), drift: lerp(a.drift, b.drift, f),
        boost: lerp(a.boost, b.boost, f), spin: lerp(a.spin, b.spin, f),
        z: a.z == null || b.z == null ? b.z : lerp(a.z, b.z, f),
      };
    }
  }
  // Falta el siguiente paquete: se sigue en línea recta un ratito.
  const last = buf[buf.length - 1];
  const dt = Math.min(t - last.t, MAX_AHEAD);
  return {
    ...last,
    x: last.x + Math.cos(last.angle) * last.speed * dt,
    y: last.y + Math.sin(last.angle) * last.speed * dt,
    spin: Math.max(0, last.spin - dt),
  };
}

/** Copia el estado recibido en el kart remoto. */
export function applySnapshot(race, k, s) {
  k.x = s.x;
  k.y = s.y;
  k.angle = s.angle;
  k.speed = s.speed;
  k.steer = s.steer;
  k.drift = s.drift;
  k.driftDir = s.driftDir;
  k.boost = s.boost;
  k.spin = s.spin;
  k.offroad = s.offroad;
  k.lapsDone = s.lapsDone;
  k.progress = s.progress;
  k.coins = s.coins;
  const t = race.track;
  if (t.layers) {
    // En los cruces, el punto de la pista y la altura del paquete dicen en qué nivel va.
    const hint = s.idx != null && s.idx < t.n ? s.idx : k.idx;
    const near = nearest(t, k.x, k.y, hint, 30, s.z ?? k.z);
    k.idx = near.i;
    k.lateral = near.lateral;
    k.z = s.z ?? groundAt(t, near.i, near.lateral);
  } else {
    const near = nearest(t, k.x, k.y, k.idx);
    k.idx = near.i;
    k.lateral = near.lateral;
  }
  if (s.finishTime >= 0 && !k.finished) {
    k.finished = true;
    k.finishTime = s.finishTime;
    k.place = ++race.finishedCount;
  }
}

/** Primer hueco libre (1..5; el 0 es del anfitrión) o -1 si la sala está llena. */
export function freeSlot(slots) {
  for (let n = 1; n < MAX_PLAYERS; n++) if (!slots?.[n]) return n;
  return -1;
}

/** Nombre de cada kart: el de la persona que lo lleva o, si está libre, el del piloto de la máquina. */
export function raceNames(players) {
  const names = [...KART_NAMES];
  for (const p of Object.values(players ?? {})) {
    const slot = Number(p.slot);
    if (slot >= 0 && slot < MAX_PLAYERS) names[slot] = p.name;
  }
  return names;
}
