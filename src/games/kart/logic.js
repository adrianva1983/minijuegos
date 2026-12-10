// Reglas de «Derrape Total»: pista, física de los karts, vueltas, objetos y clasificación. Sin dibujo.
import { TRACKS_3D } from './tracks.js';
import { clamp, angleDiff, makeRng } from '../../core/math.js';
import { groundAt, rampLift } from './track-geo.js';

export const LAPS = 3;
export const MAX_SPEED = 300; // unidades/s en asfalto
export const OFFROAD_SPEED = 100; // fuera del asfalto
export const BOOST_MUL = 1.45;
export const KART_R = 11;
export const CUP_POINTS = [15, 12, 10, 8, 6, 4];

const ACCEL = 170;
const BRAKE = 420;
const COAST = 60;
const OVERSPEED_DECAY = 320;
const OFFROAD_DECAY = 700; // al salirse de la pista se frena de golpe
const TURN = 2.3; // rad/s a velocidad plena
const DRIFT_TURN = 1.2;
const DRIFT_MIN = 0.7; // s de derrape para un miniturbo
const DRIFT_BIG = 1.4; // s para el turbo largo
const SPACING = 10; // separación de la línea central muestreada
const BANK_K = 25; // peralte por unidad de curvatura
export const BANK_MAX = 0.18; // rad
const SPIN_TIME = 1.0;
const ROCKET_SPEED = 520;
export const ITEM_ROLL = 0.25; // s desde que coges un objeto hasta que se puede usar (evita gastarlo sin querer)
export const ITEM_KINDS = ['turbo', 'rocket', 'oil'];
// Objetos especiales: la cuarta caja de cada fila (no en online). Más copias = sale más.
export const EXTRA_ITEMS = ['shield', 'triple', 'magnet', 'storm'];
const EXTRA_POOL = ['shield', 'shield', 'triple', 'triple', 'magnet', 'magnet', 'storm'];
export const SHIELD_TIME = 8; // s que dura el escudo si nada lo rompe
export const MAGNET_TIME = 7; // s del imán
export const MAGNET_R = 140; // alcance del imán para las monedas
const TRIPLE_GAP = 0.5; // s entre turbo y turbo del triple
export const PAD_BOOST = 0.9;
export const BLOCK_R = 16; // radio de un obstáculo sólido
export const MUD_R = 34; // radio de una zona de barro
export const MUD_SPEED = 135;
// Pistas a varios niveles (solo las que llevan layers: true): puentes, saltos, muros y cuestas.
export const LEVEL_GAP = 30; // dos cosas con más diferencia de altura están en niveles distintos
const GRAVITY = 700;
const JUMP_K = 0.6; // velocidad vertical al saltar, por unidad de velocidad
const SLOPE_K = 1.5; // cuánto cambia la velocidad punta con la pendiente
const WALL_IN = 4; // el muro deja al kart a esta distancia del borde

/** ¿Están a la misma altura (mismo nivel de la pista)? */
export const sameLevel = (a, b) => Math.abs((a.z ?? 0) - (b.z ?? 0)) < LEVEL_GAP;
// Si a algo le falta la altura (p. ej. un objeto que llega por la red), cuenta como del mismo nivel.
const near3 = (a, b) => a.z === undefined || b.z === undefined || sameLevel(a, b);

/**
 * Niveles de dificultad (solo cambian a los pilotos de la máquina):
 * skill: su velocidad respecto a la máxima; top: tope de velocidad de sus karts (×MAX_SPEED; el tuyo es 1,
 * pero tú ganas turbos derrapando); corner: cuánto frenan como mucho en las curvas; seekPads: van a por las placas de turbo;
 * catchUp / slowLead: «goma» cuando van detrás o delante del jugador;
 * itemDelay: segundos que tardan en usar un objeto; scoreMul: multiplica los puntos de la copa (ranking).
 */
export const DIFFICULTIES = {
  easy: { name: 'Fácil', emoji: '🟢', skill: [0.88, 0.97], top: 1.04, corner: 0.42, catchUp: 1.06, slowLead: 0.94, itemDelay: [1, 4], scoreMul: 0.6 },
  normal: { name: 'Normal', emoji: '🟡', skill: [1.04, 1.1], top: 1.16, corner: 0.3, seekPads: true, catchUp: 1.12, slowLead: 1, itemDelay: [0.3, 1.2], scoreMul: 1 },
  hard: { name: 'Difícil', emoji: '🔴', skill: [1.17, 1.25], top: 1.33, corner: 0.14, seekPads: true, catchUp: 1.27, slowLead: 1.07, itemDelay: [0.1, 0.5], scoreMul: 2 },
};
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES);

export const KART_COLORS = ['#ffcf3f', '#ff5c7a', '#4cd964', '#5cb8ff', '#b18cff', '#ff9f43'];
export const KART_NAMES = ['Tú', 'Bólido', 'Turbina', 'Petardo', 'Gominola', 'Tornillo'];
export const COLOR_NAMES = ['Amarillo', 'Rojo', 'Verde', 'Azul', 'Morado', 'Naranja'];

/**
 * Tipos de kart para el jugador: cada uno gana en algo y pierde en otra cosa (top: velocidad punta,
 * accel: aceleración, turn: giro). price: monedas que hay que juntar para desbloquearlo.
 */
export const KART_TYPES = {
  classic: { name: 'Equilibrado', emoji: '🏎️', top: 1, accel: 1, turn: 1, price: 0 },
  light: { name: 'Pluma', emoji: '🪶', top: 0.97, accel: 1.25, turn: 1.12, price: 100 },
  heavy: { name: 'Bala', emoji: '🚀', top: 1.05, accel: 0.82, turn: 0.9, price: 250 },
};

const catmull = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]), h: f(p0[2] ?? 0, p1[2] ?? 0, p2[2] ?? 0, p3[2] ?? 0) };
};

/** Convierte los puntos de control en una línea central cerrada muestreada a distancia constante. */
export function buildTrack(def) {
  const P = def.points, m = P.length, SUB = 40;
  const dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = P[(i - 1 + m) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
    for (let s = 0; s < SUB; s++) dense.push(catmull(p0, p1, p2, p3, s / SUB));
  }
  const layers = !!def.layers;
  const cum = [0];
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length];
    // Con varios niveles la longitud se mide en 3D (cuestas incluidas).
    cum.push(cum[i] + (layers ? Math.hypot(b.x - a.x, b.y - a.y, b.h - a.h) : Math.hypot(b.x - a.x, b.y - a.y)));
  }
  const length = cum[dense.length];
  const n = Math.round(length / SPACING);
  const spacing = length / n;
  const pts = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * spacing;
    while (cum[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, h: a.h + (b.h - a.h) * f });
  }
  const dirs = pts.map((_, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  });
  const ang = dirs.map((d) => Math.atan2(d.y, d.x));
  const curv = ang.map((_, i) => angleDiff(ang[(i + 1) % n], ang[(i - 1 + n) % n]) / (2 * spacing));
  // Peralte (solo para el dibujo): curvatura suavizada; el interior de la curva queda más bajo.
  const BANK_W = 8;
  const bank = curv.map((_, i) => {
    let sum = 0;
    for (let k = -BANK_W; k <= BANK_W; k++) sum += curv[(i + k + n) % n];
    return clamp((sum / (2 * BANK_W + 1)) * BANK_K, -BANK_MAX, BANK_MAX);
  });
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const pad = 400;
  // Muros (tramos [desde, hasta] en fracciones de vuelta; puede pasar por la meta) y rampas.
  const wall = new Uint8Array(n);
  for (const [from, to] of def.walls ?? []) {
    const a = Math.floor(n * from);
    let b = Math.ceil(n * to);
    if (b < a) b += n;
    for (let k = a; k <= b; k++) wall[k % n] = 1;
  }
  const jumps = (def.jumps ?? []).map((fr) => Math.floor(n * fr) % n);
  const slope = pts.map((_, i) => (pts[(i + 1) % n].h - pts[(i - 1 + n) % n].h) / (2 * spacing));
  return {
    name: def.name, theme: def.theme, halfWidth: def.halfWidth, padDefs: def.pads ?? [], hazardDefs: def.hazards ?? [], pts, dirs, ang, curv, bank, n, spacing, length,
    layers, wall, jumps, slope,
    bounds: { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad },
  };
}

/**
 * Punto de la línea central más cercano: { i, dist, lateral } (lateral > 0 a la derecha del sentido de marcha).
 * Con z (pistas a varios niveles), la diferencia de altura también cuenta: en un cruce gana el nivel del kart.
 */
export function nearest(track, x, y, hint = null, range = 30, z = null) {
  const { pts, n } = track;
  let best = -1, bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % n) + n) % n;
      const dx = pts[i].x - x, dy = pts[i].y - y;
      let d = dx * dx + dy * dy;
      if (z !== null) {
        const dh = (pts[i].h - z) * 3;
        d += dh * dh;
      }
      if (d < bestD) { bestD = d; best = i; }
    }
  };
  if (hint !== null && hint !== undefined) scan(hint - range, hint + range);
  if (best < 0 || bestD > (track.halfWidth * 3) ** 2) { bestD = Infinity; scan(0, n - 1); }
  const p = pts[best], d = track.dirs[best];
  const dist = z === null ? Math.sqrt(bestD) : Math.hypot(p.x - x, p.y - y);
  return { i: best, dist, lateral: d.x * (y - p.y) - d.y * (x - p.x) };
}

export const pointAt = (track, i, lateral) => {
  const p = track.pts[((i % track.n) + track.n) % track.n], d = track.dirs[((i % track.n) + track.n) % track.n];
  return { x: p.x - d.y * lateral, y: p.y + d.x * lateral };
};

/**
 * Crea una carrera. playerId: el kart que maneja este dispositivo. names: nombre de cada kart (6).
 * Con la misma semilla, todos los dispositivos de una partida online obtienen la misma pista, cajas y monedas.
 */
/**
 * Nueva carrera. trial: contrarreloj (un solo kart, el tuyo, sin cajas de objetos).
 * items: 'all' (con objetos especiales) o 'classic' (solo turbo, aceite y cohete; online).
 * look: color (0-5) del kart del jugador; el rival que lo llevaba se queda con el suyo.
 * kartType: tipo de kart del jugador (KART_TYPES).
 */
export function createRace({ def = null, trackIndex = 0, seed = 1, laps = LAPS, playerId = 0, names = KART_NAMES, difficulty = 'normal', trial = false, items = 'all', look = null, kartType = 'classic' } = {}) {
  if (trial) names = [names[playerId] ?? KART_NAMES[0]], playerId = 0;
  const level = DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
  const track = buildTrack(def ?? TRACKS_3D[trackIndex % TRACKS_3D.length]);
  const rng = makeRng(seed);
  const hw = track.halfWidth;
  // Parrilla: 2 columnas detrás de la meta. El jugador sale en 5.º lugar.
  const slotOf = [4, 0, 1, 2, 3, 5];
  const karts = names.map((name, id) => {
    const slot = slotOf[id];
    // En contrarreloj sales solo, por el centro y un poco antes del arco para verlo venir.
    const idx = trial ? track.n - 9 : track.n - 3 - Math.floor(slot / 2) * 4 - (slot % 2) * 2;
    const lat = trial ? 0 : (slot % 2 ? -1 : 1) * hw * 0.4;
    const p = pointAt(track, idx, lat);
    // Siempre se sacan los dos números al azar, sea quien sea el jugador: así el resto de la carrera
    // (cajas, monedas) sale igual en todos los dispositivos.
    const skill = level.skill[0] + rng() * (level.skill[1] - level.skill[0]), lane = (rng() - 0.5) * 0.9;
    return {
      id, name, color: KART_COLORS[id], look: id, isPlayer: id === playerId,
      x: p.x, y: p.y, angle: track.ang[idx], speed: 0,
      idx, lateral: lat, z: track.layers ? groundAt(track, idx, lat) : 0, vz: 0, air: false, lapsDone: -1, half: true, progress: -track.n + idx,
      finished: false, finishTime: 0, place: 0, lapTimes: [], lapStart: 0,
      offroad: false, steer: 0, item: null, itemRoll: 0, boost: 0, drift: 0, driftDir: 0, spin: 0, coins: 0, padCd: 0, crashCd: 0, inMud: false,
      shield: 0, magnet: 0, charges: 0,
      skill: id === playerId ? 1 : skill, top: id === playerId ? 1 : level.top, lane, itemAt: null,
    };
  });
  // Garaje: color y tipo de kart del jugador (no gastan números al azar: la carrera sale igual).
  const me = karts[playerId];
  if (me && look !== null && look !== me.look && KART_COLORS[look]) {
    const other = karts.find((q) => q.look === look);
    if (other) Object.assign(other, { look: me.look, color: me.color });
    Object.assign(me, { look, color: KART_COLORS[look] });
  }
  const type = KART_TYPES[kartType] ?? KART_TYPES.classic;
  if (me) Object.assign(me, { kartType: KART_TYPES[kartType] ? kartType : 'classic', top: type.top, accel: type.accel, turn: type.turn });

  const boxes = [];
  // Cada caja enseña el objeto que da. En cada fila están los tres de siempre y una cuarta caja
  // con un objeto especial (u otro de los tres, en online); así eliges carril.
  for (const f of [0.22, 0.55, 0.8]) {
    const pick = rng();
    const fourth = items === 'classic' ? ITEM_KINDS[Math.floor(pick * ITEM_KINDS.length)] : EXTRA_POOL[Math.floor(pick * EXTRA_POOL.length)];
    const row = [...ITEM_KINDS, fourth];
    for (let i = row.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [row[i], row[j]] = [row[j], row[i]];
    }
    [-0.55, -0.18, 0.18, 0.55].forEach((l, i) => {
      boxes.push({ ...pointAt(track, Math.floor(track.n * f), l * hw), z: track.pts[Math.floor(track.n * f)].h, item: row[i], active: true, timer: 0 });
    });
  }
  const coins = [];
  for (const f of [0.1, 0.35, 0.45, 0.68, 0.9]) {
    const lane = [-0.4, 0, 0.4][Math.floor(rng() * 3)] * hw;
    for (let c = 0; c < 5; c++) coins.push({ ...pointAt(track, Math.floor(track.n * f) + c * 4, lane), z: track.pts[(Math.floor(track.n * f) + c * 4) % track.n].h, active: true, timer: 0 });
  }
  const pads = track.padDefs.map(([f, l]) => {
    const idx = Math.floor(track.n * f);
    return { ...pointAt(track, idx, l * hw), z: track.pts[idx].h, idx, lat: l * hw, angle: track.ang[idx] };
  });
  const hazards = track.hazardDefs.map(([f, l, kind]) => ({ ...pointAt(track, Math.floor(track.n * f), l * hw), z: track.pts[Math.floor(track.n * f)].h, kind, r: kind === 'mud' ? MUD_R : BLOCK_R }));
  return {
    track, laps, difficulty: level, trial, karts, boxes: trial ? [] : boxes, coins, pads, hazards, oils: [], rockets: [], rng,
    // Karts que mueve otro dispositivo (online): aquí no se simulan, solo se dibujan y se esquivan.
    remote: new Set(),
    phase: 'countdown', countdown: 3, time: 0, finishedCount: 0, events: [],
  };
}

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
}

/**
 * Tiempo total de la carrera de un kart. Si aún no ha llegado, se calcula a su ritmo medio
 * lo que le falta: { time, estimated }.
 */
export function raceTime(race, k) {
  if (k.finished) return { time: k.finishTime, estimated: false };
  const total = race.laps * race.track.n;
  const done = Math.max(1, k.progress);
  const pace = done / Math.max(race.time, 1e-3);
  return { time: race.time + Math.max(0, total - k.progress) / pace, estimated: true };
}

export const raceScore = (place, coins) => CUP_POINTS[place - 1] * 100 + coins * 10;

/** 83.46 -> «1:23,4» */
export const lapClock = (sec) => {
  const tenths = Math.floor(Math.max(0, sec) * 10);
  const m = Math.floor(tenths / 600), rest = tenths - m * 600;
  return `${m}:${String(Math.floor(rest / 10)).padStart(2, '0')},${rest % 10}`;
};

/** Hace trompear a un kart. Si lleva escudo, se rompe el escudo y no le pasa nada (devuelve false). */
function spinOut(race, k) {
  if (k.shield > 0) {
    k.shield = 0;
    race.events.push({ type: 'shield', id: k.id, x: k.x, y: k.y });
    return false;
  }
  k.spin = SPIN_TIME;
  k.drift = 0;
  k.driftDir = 0;
  k.boost = 0;
  race.events.push({ type: 'spin', id: k.id, x: k.x, y: k.y });
  return true;
}

function useItem(race, k) {
  const item = k.item;
  k.item = null;
  let obj = null; // la mancha o el cohete que aparece (online se envía a los demás)
  if (item === 'turbo' || item === 'triple') {
    k.boost = Math.max(k.boost, 1.5);
    k.speed = Math.max(k.speed, MAX_SPEED * 1.1);
    if (item === 'triple' && --k.charges > 0) {
      k.item = 'triple'; // le quedan turbos
      k.itemRoll = TRIPLE_GAP;
    }
  } else if (item === 'shield') {
    k.shield = SHIELD_TIME;
  } else if (item === 'magnet') {
    k.magnet = MAGNET_TIME;
  } else if (item === 'storm') {
    // Rayo para todos los que van por delante (el escudo lo para).
    const order = standings(race);
    for (const q of order.slice(0, order.indexOf(k))) {
      if (!q.finished && q.spin === 0 && !race.remote.has(q.id)) spinOut(race, q);
    }
  } else if (item === 'oil') {
    obj = { x: k.x - Math.cos(k.angle) * 25, y: k.y - Math.sin(k.angle) * 25, z: k.z, ttl: 20, owner: k.id, grace: 1 };
    race.oils.push(obj);
  } else if (item === 'rocket') {
    const order = standings(race);
    const target = order[order.indexOf(k) - 1];
    obj = {
      x: k.x + Math.cos(k.angle) * 20, y: k.y + Math.sin(k.angle) * 20, z: k.z, angle: k.angle,
      idx: k.idx, owner: k.id, target: target && !target.finished ? target.id : null, ttl: 5,
    };
    race.rockets.push(obj);
  }
  race.events.push({ type: 'useItem', id: k.id, item, obj });
}

/** ¿Hay un kart justo delante, a rebufo? (para el imán) */
function draftTarget(race, k) {
  const c = Math.cos(k.angle), s = Math.sin(k.angle);
  return race.karts.some((q) => {
    if (q === k || (race.track.layers && !sameLevel(q, k))) return false;
    const dx = q.x - k.x, dy = q.y - k.y;
    const ahead = dx * c + dy * s;
    return ahead > 20 && ahead < 220 && Math.abs(-dx * s + dy * c) < 40;
  });
}

function drive(race, k, inp, dt) {
  const { track } = race;
  k.shield = Math.max(0, k.shield - dt);
  k.magnet = Math.max(0, k.magnet - dt);
  if (k.spin > 0) {
    k.steer = 0;
    k.spin = Math.max(0, k.spin - dt);
    k.speed *= Math.pow(0.12, dt);
  } else if (k.air) {
    // En el aire: ni se gira ni se derrapa ni se acelera; solo se pueden usar objetos.
    k.itemRoll = Math.max(0, k.itemRoll - dt);
    if (inp.useItem && k.item && k.itemRoll === 0) useItem(race, k);
  } else {
    const onRoad = Math.abs(k.lateral) <= track.halfWidth + 6;
    k.offroad = !onRoad;
    const max = MAX_SPEED * (k.top ?? 1);
    // Imán: te arrastra hacia el kart de delante (rebufo): algo más de punta.
    const pull = k.magnet > 0 && onRoad && draftTarget(race, k) ? 1.1 : 1;
    let top = !onRoad ? OFFROAD_SPEED : k.inMud ? MUD_SPEED : max * pull;
    if (k.boost > 0) {
      top = onRoad && !k.inMud ? Math.max(max, MAX_SPEED * BOOST_MUL) : top * 1.6;
      k.boost = Math.max(0, k.boost - dt);
    }
    if (track.layers) {
      // Cuesta arriba se va más lento; cuesta abajo, algo más rápido.
      const up = track.slope[k.idx] * Math.cos(angleDiff(k.angle, track.ang[k.idx]));
      top *= clamp(1 - SLOPE_K * up, 0.75, 1.15);
    }
    const throttle = clamp(inp.throttle ?? 0, -1, 1);
    if (throttle > 0) k.speed += ACCEL * (k.accel ?? 1) * throttle * (k.boost > 0 ? 2 : onRoad ? 1 : 0.6) * dt;
    else if (throttle < 0) k.speed -= BRAKE * -throttle * dt;
    else k.speed -= COAST * dt;
    if (k.speed > top) k.speed = Math.max(top, k.speed - (onRoad ? OVERSPEED_DECAY : OFFROAD_DECAY) * dt);
    k.speed = Math.max(0, k.speed);

    // Derrape: girar a tope a buena velocidad carga chispas; al soltar, miniturbo.
    const steer = clamp(inp.steer ?? 0, -1, 1);
    k.steer = steer; // para el dibujo: postura del kart y cabeza del piloto
    const dir = Math.sign(steer);
    // Con el botón de derrape (inp.drift) basta un giro suave; sin él hay que girar a tope.
    const wantDrift = Math.abs(steer) > (inp.drift ? 0.2 : 0.7);
    if (wantDrift && k.speed > MAX_SPEED * 0.6 && (k.driftDir === 0 || dir === k.driftDir)) {
      k.driftDir = dir;
      k.drift += dt;
    } else if (k.driftDir !== 0) {
      if (k.drift >= DRIFT_MIN) {
        const big = k.drift >= DRIFT_BIG;
        k.boost = Math.max(k.boost, big ? 1.1 : 0.6);
        race.events.push({ type: 'miniTurbo', id: k.id, big });
      }
      k.drift = 0;
      k.driftDir = 0;
    }
    const grip = clamp(k.speed / 90, 0, 1);
    k.angle += steer * TURN * (k.turn ?? 1) * grip * (k.driftDir ? DRIFT_TURN : 1) * dt;
    k.itemRoll = Math.max(0, k.itemRoll - dt);
    if (inp.useItem && k.item && k.itemRoll === 0) useItem(race, k);
  }
  k.x += Math.cos(k.angle) * k.speed * dt;
  k.y += Math.sin(k.angle) * k.speed * dt;
  const b = track.bounds;
  k.x = clamp(k.x, b.minX, b.maxX);
  k.y = clamp(k.y, b.minY, b.maxY);
}

function updateProgress(race, k, dt) {
  const { track } = race;
  const N = track.n;
  const near = nearest(track, k.x, k.y, k.idx, 30, track.layers ? k.z : null);
  const prev = k.idx;
  k.idx = near.i;
  k.lateral = near.lateral;
  if (track.layers) layerPhysics(race, k, prev, dt);
  if (prev > N * 0.75 && k.idx < N * 0.25) {
    if (k.half) {
      k.lapsDone++;
      k.half = false;
      if (k.lapsDone >= 1 && !k.finished) {
        // Tiempo de la vuelta: la primera cuenta desde la salida.
        const time = race.time - k.lapStart;
        k.lapTimes.push(time);
        k.lapStart = race.time;
        race.events.push({ type: 'lap', id: k.id, lap: k.lapsDone, time });
      }
      if (k.lapsDone >= race.laps && !k.finished) {
        k.finished = true;
        k.finishTime = race.time;
        k.place = ++race.finishedCount;
        race.events.push({ type: 'finish', id: k.id, place: k.place });
      }
    }
  } else if (prev < N * 0.25 && k.idx > N * 0.75) {
    k.lapsDone--;
    k.half = true;
  }
  if (k.idx > N * 0.35 && k.idx < N * 0.65) k.half = true;
  k.progress = k.lapsDone * N + k.idx;
}

/** Muros, altura, saltos y aterrizajes (solo en pistas con layers). */
function layerPhysics(race, k, prev, dt) {
  const { track } = race;
  const N = track.n, hw = track.halfWidth;
  if (track.wall[k.idx] && Math.abs(k.lateral) > hw - WALL_IN) {
    // Muro: el kart se queda dentro, pierde un poco de velocidad y se endereza.
    const to = Math.sign(k.lateral) * (hw - WALL_IN), d = track.dirs[k.idx], move = to - k.lateral;
    k.x += -d.y * move;
    k.y += d.x * move;
    k.lateral = to;
    k.speed *= 0.985;
    const a = track.ang[k.idx], fwd = Math.cos(angleDiff(k.angle, a)) >= 0 ? a : a + Math.PI;
    k.angle += angleDiff(fwd, k.angle) * 0.25;
  }
  const ground = groundAt(track, k.idx, clamp(k.lateral, -hw - 8, hw + 8));
  if (k.air) {
    k.vz -= GRAVITY * dt;
    k.z += k.vz * dt;
    if (k.z <= ground) {
      k.z = ground;
      k.vz = 0;
      k.air = false;
      race.events.push({ type: 'land', id: k.id, x: k.x, y: k.y });
    }
    return;
  }
  // En una rampa, el suelo sube hasta la punta (y desde ahí salta).
  k.z = ground + rampLift(track, k.idx, k.lateral);
  const step = (k.idx - prev + N) % N;
  if (step === 0 || step > N / 2 || Math.abs(k.lateral) > hw || k.speed < 60) return;
  for (const j of track.jumps) {
    const at = (j - prev + N) % N;
    if (at > 0 && at <= step) {
      k.air = true;
      k.vz = k.speed * JUMP_K;
      race.events.push({ type: 'jump', id: k.id, x: k.x, y: k.y });
      return;
    }
  }
}

function collideKarts(race) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= KART_R * 2) continue;
      if (race.track.layers && !sameLevel(a, b)) continue; // uno pasa por encima del otro
      if (d < 1e-6) { dx = 1; dy = 0; d = 1e-6; }
      const ra = race.remote.has(a.id), rb = race.remote.has(b.id);
      if (ra && rb) continue;
      const nx = dx / d, ny = dy / d, push = (KART_R * 2 - d) / 2 + 0.01;
      const pa = ra ? 0 : rb ? push * 2 : push, pb = rb ? 0 : ra ? push * 2 : push;
      a.x -= nx * pa; a.y -= ny * pa;
      b.x += nx * pb; b.y += ny * pb;
      if (!ra) a.speed *= 0.97;
      if (!rb) b.speed *= 0.97;
      race.events.push({ type: 'bump', a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
}

function hazardsAndPads(race, dt) {
  const { n, layers } = race.track;
  // En pistas con niveles: solo lo que está a tu altura, y nada mientras vuelas.
  const touches = (k, o) => !layers || (!k.air && near3(k, o));
  for (const k of race.karts) {
    if (race.remote.has(k.id)) continue;
    k.padCd = Math.max(0, k.padCd - dt);
    k.crashCd = Math.max(0, k.crashCd - dt);
    for (const p of race.pads) {
      let di = Math.abs(k.idx - p.idx);
      di = Math.min(di, n - di);
      if (di <= 2 && Math.abs(k.lateral - p.lat) < 24 && k.spin === 0 && touches(k, p)) {
        k.boost = Math.max(k.boost, PAD_BOOST);
        k.speed = Math.max(k.speed, MAX_SPEED * 1.05);
        if (k.padCd === 0) race.events.push({ type: 'pad', id: k.id, x: p.x, y: p.y });
        k.padCd = 0.5;
      }
    }
    const wasMud = k.inMud;
    k.inMud = false;
    for (const h of race.hazards) {
      if (!touches(k, h)) continue;
      const dx = k.x - h.x, dy = k.y - h.y;
      const d = Math.hypot(dx, dy);
      if (h.kind === 'mud') {
        if (d < h.r) k.inMud = true;
      } else if (d < KART_R + h.r) {
        // Choque contra un obstáculo: lo saca fuera y pierde casi toda la velocidad.
        const nx = d > 1e-6 ? dx / d : -Math.cos(k.angle), ny = d > 1e-6 ? dy / d : -Math.sin(k.angle);
        k.x = h.x + nx * (KART_R + h.r + 0.5);
        k.y = h.y + ny * (KART_R + h.r + 0.5);
        k.speed *= 0.35;
        k.drift = 0;
        k.driftDir = 0;
        k.boost = 0;
        if (k.crashCd === 0) race.events.push({ type: 'crash', id: k.id, x: h.x, y: h.y });
        k.crashCd = 0.4;
      }
    }
    if (k.inMud && !wasMud) race.events.push({ type: 'mud', id: k.id, x: k.x, y: k.y });
  }
}

/** Avanza la carrera dt segundos. inputs: { [idKart]: { steer: -1..1, throttle: -1..1, useItem } }. */
/** ¿Va el kart en sentido contrario? (mirando hacia atrás en la pista y avanzando; no si gira sin control, vuela o ya acabó). */
export function isWrongWay(k, track) {
  if (k.finished || k.air || k.spin > 0 || k.speed < 60) return false;
  return Math.abs(angleDiff(k.angle, track.ang[k.idx])) > 2.2;
}

export function stepRace(race, inputs, dt) {
  race.events = [];
  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after > 0) race.events.push({ type: 'count', value: after });
    if (race.countdown <= 0) {
      race.phase = 'race';
      race.events.push({ type: 'go' });
    }
    return;
  }
  race.time += dt;
  const local = race.karts.filter((k) => !race.remote.has(k.id));
  for (const k of local) drive(race, k, inputs[k.id] ?? {}, dt);
  collideKarts(race);

  hazardsAndPads(race, dt);

  // Cajas, monedas y manchas solo las «toca» quien simula el kart (la víctima decide).
  const layers = race.track.layers;
  const level = (k, o) => !layers || (!k.air && near3(k, o));
  const reach = (o, r) => local.find((k) => (k.x - o.x) ** 2 + (k.y - o.y) ** 2 < (KART_R + r) ** 2 && level(k, o));
  for (const box of race.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
      continue;
    }
    const k = reach(box, 12);
    if (k) {
      box.active = false;
      box.timer = 3;
      if (!k.item) {
        k.item = box.item;
        k.itemRoll = ITEM_ROLL;
        k.charges = box.item === 'triple' ? 3 : 0;
        race.events.push({ type: 'item', id: k.id, item: k.item, x: box.x, y: box.y });
      }
    }
  }
  for (const c of race.coins) {
    if (!c.active) {
      c.timer -= dt;
      if (c.timer <= 0) c.active = true;
      continue;
    }
    // Con el imán, las monedas de alrededor también vienen a ti.
    const k = reach(c, 8) ?? local.find((q) => q.magnet > 0 && (q.x - c.x) ** 2 + (q.y - c.y) ** 2 < MAGNET_R ** 2 && level(q, c));
    if (k) {
      c.active = false;
      c.timer = 6;
      k.coins++;
      race.events.push({ type: 'coin', id: k.id, x: c.x, y: c.y });
    }
  }
  race.oils = race.oils.filter((o) => {
    o.ttl -= dt;
    o.grace = Math.max(0, o.grace - dt);
    if (o.ttl <= 0) return false;
    const k = local.find((q) => (q.x - o.x) ** 2 + (q.y - o.y) ** 2 < (KART_R + 10) ** 2 && q.spin === 0 && !(q.id === o.owner && o.grace > 0) && level(q, o));
    if (k) {
      spinOut(race, k);
      race.events.push({ type: 'oilHit', id: k.id, oil: o });
      return false;
    }
    return true;
  });
  race.rockets = race.rockets.filter((r) => {
    r.ttl -= dt;
    if (r.ttl <= 0) return false;
    const target = race.karts.find((k) => k.id === r.target);
    if (layers) {
      // El cohete va pegado a la pista, en su nivel.
      r.idx = nearest(race.track, r.x, r.y, r.idx ?? null, 30, r.z ?? null).i;
      r.z = race.track.pts[r.idx].h;
    }
    let aim;
    if (target) aim = { x: target.x, y: target.y };
    else {
      if (!layers) r.idx = nearest(race.track, r.x, r.y, r.idx).i;
      aim = race.track.pts[(r.idx + 8) % race.track.n];
    }
    const want = Math.atan2(aim.y - r.y, aim.x - r.x);
    r.angle += clamp(angleDiff(want, r.angle), -6 * dt, 6 * dt);
    r.x += Math.cos(r.angle) * ROCKET_SPEED * dt;
    r.y += Math.sin(r.angle) * ROCKET_SPEED * dt;
    const hit = race.karts.find((k) => k.id !== r.owner && (k.x - r.x) ** 2 + (k.y - r.y) ** 2 < (KART_R + 8) ** 2 && (!layers || near3(k, r)));
    if (hit) {
      // A un kart remoto lo hace girar su propio dispositivo; aquí solo explota.
      if (hit.spin === 0 && !race.remote.has(hit.id)) spinOut(race, hit);
      race.events.push({ type: 'boom', x: r.x, y: r.y });
      return false;
    }
    return true;
  });
  for (const k of local) updateProgress(race, k, dt);
}
