// Cesta Loca, modo Mundos: niveles con objetivo, frutas con comportamiento propio, poderes,
// oleadas, misiones y jefes. Solo reglas (sin dibujo) y deterministas: cada nivel tiene su semilla.
// El modo infinito sigue en logic.js, sin cambios.
import { clamp } from '../../core/math.js';
import { W, H, BASKET_Y, BASKET_W, LIVES, ITEM_R, BASKET_SPEED, fruitPoints } from './logic.js';

export const NORMAL_FRUITS = ['🍎', '🍌', '🍓', '🍊', '🍐', '🍑', '🥝'];
export const SPECIAL_EMOJI = { grape: '🍇', coconut: '🥥', melon: '🍉', lemon: '🍋', half: '🍋' };
export const POWER_EMOJI = { wide: '↔️', magnet: '🧲', slow: '🐢', shield: '🛡️' };
export const POWER_TIME = { wide: 8, magnet: 8, slow: 6 };

const ZIG_AMP = 60; // px a cada lado de las uvas (y de las bombas en zigzag)
const ZIG_FREQ = 3; // rad/s
const COCONUT_VX = 120;
const HALF_VX = 90;
const HALF_R = 14;
const MELON_SPEED = 1.5;
const MELON_EXTRA = 20;
const STAR_POINTS = 50;
const LIFE_POINTS = 100;
const WIDE = 1.6;
const MAGNET_R = 140;
const MAGNET_PULL = 240; // px/s hacia la cesta
const SLOW = 0.55;
const SPLIT_Y = H * 0.45;
const ANGRY_AT = 0.35; // el jefe se enfada con un 35 % de vida
const ANGRY_RATE = 1.4;
const BOSS_Y = 100;
const REACH = BASKET_SPEED * 0.8; // lo que la cesta recorre seguro por segundo (teclado, con margen)
const CLASH_T = 0.2; // una bomba y una fruta no llegan a la vez...
const CLASH_X = BASKET_W / 2 + 8; // ...tan cerca que no se pueda coger una sin la otra
const GUARD_DT = 0.28; // s que se adelanta la bomba guardiana a su fruta
const GAP = (BASKET_W * WIDE) / 2 + ITEM_R / 2 + 14; // medio hueco de la cortina, también con la cesta ancha

/** Crea el estado de un nivel a partir de su definición (ver levels.js). */
export function createLevel(def) {
  const g = {
    def,
    rs: (def.seed ?? 1) >>> 0, // estado del azar (mulberry32), copiable para simular por delante
    time: 0,
    spawnIn: 0.8,
    waveIn: def.waves?.cada ?? Infinity,
    queue: [], // objetos programados: { at, item }
    basket: { x: W / 2, vx: 0 },
    items: [],
    lives: LIVES,
    score: 0,
    combo: 0,
    best: 0,
    powers: { wide: 0, magnet: 0, slow: 0, shield: false },
    stats: { fruits: 0, stars: 0, bombs: 0, missed: 0, powers: 0, hits: 0, byEmoji: {} },
    lastFruit: { x: W / 2, t: 0 }, // para no soltar dos frutas imposibles de coger
    fruitLands: [], // llegadas recientes de frutas y de bombas sueltas: { x, t }
    bombLands: [],
    status: 'run',
    events: [],
    boss: null,
  };
  if (def.boss) {
    g.boss = { kind: def.boss.kind, x: W / 2, y: BOSS_Y, hp: def.boss.hp, max: def.boss.hp, angry: false, throwIn: 1.2, dir: 1 };
  }
  return g;
}

export const basketWidth = (g) => BASKET_W * (g.powers.wide > 0 ? WIDE : 1);

/** Número al azar en [0, 1) con el estado guardado en la partida (mulberry32). */
export function rand(g) {
  g.rs = (g.rs + 0x6d2b79f5) >>> 0;
  let t = g.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- Creación de objetos ----------

function makeItem(g, kind, type, x, { vy, vx = 0, fromBoss = false, power, emoji, y } = {}) {
  const r = type === 'half' ? HALF_R : ITEM_R;
  const zig = type === 'grape' || type === 'zig';
  const baseX = zig ? clamp(x, r + ZIG_AMP, W - r - ZIG_AMP) : clamp(x, r, W - r);
  let e = emoji;
  if (!e) {
    if (kind === 'bomb') e = '💣';
    else if (kind === 'star') e = '⭐';
    else if (kind === 'heart') e = '❤️';
    else if (kind === 'power') e = POWER_EMOJI[power];
    else e = SPECIAL_EMOJI[type] ?? NORMAL_FRUITS[Math.floor(rand(g) * NORMAL_FRUITS.length)];
  }
  const speed = vy ?? g.def.speed * (0.9 + rand(g) * 0.2);
  return {
    kind, type, power, emoji: e, fromBoss,
    x: baseX, baseX, y: y ?? -r, r,
    vx: type === 'coconut' && !vx ? (rand(g) < 0.5 ? -COCONUT_VX : COCONUT_VX) : vx,
    vy: type === 'melon' ? speed * MELON_SPEED : speed,
    age: 0,
    phase: rand(g) * Math.PI * 2,
    spin: (rand(g) - 0.5) * 4,
    noPenalty: type === 'half',
  };
}

/** Dónde y cuándo llega el objeto a la altura de la cesta (sin imán ni cámara lenta). */
function landing(g, it, delay) {
  const T = (BASKET_Y + it.r - it.y) / it.vy;
  let x = it.x;
  if (it.type === 'grape' || it.type === 'zig') x = it.baseX + Math.sin(T * ZIG_FREQ + it.phase) * ZIG_AMP;
  else if (it.vx) {
    const lo = it.r, span = W - 2 * it.r;
    const bounce = it.type === 'coconut' || it.type === 'half';
    if (bounce) {
      let u = (((it.x - lo + it.vx * T) % (2 * span)) + 2 * span) % (2 * span); // ida y vuelta entre paredes
      x = lo + (u > span ? 2 * span - u : u);
    } else x = clamp(it.x + it.vx * T, it.r, W - it.r);
  }
  return { x, t: g.time + delay + T };
}

const recent = (list, now) => list.filter((l) => l.t > now - 0.5);
const clash = (list, l) => list.some((o) => Math.abs(o.t - l.t) < CLASH_T && Math.abs(o.x - l.x) < CLASH_X);

/** Mueve el objeto de lado (en su salida) hasta que su llegada cumpla ok(). Devuelve la llegada. */
function shiftUntil(g, it, delay, ok, prefer) {
  const x0 = it.x, b0 = it.baseX;
  const zig = it.type === 'grape' || it.type === 'zig' ? ZIG_AMP : 0;
  let best = null;
  for (const s of [0, 20, -20, 40, -40, 60, -60, 90, -90, 120, -120, 160, -160, 200, -200, 260, -260, 320, -320]) {
    it.baseX = clamp(b0 + s, it.r + zig, W - it.r - zig);
    it.x = zig ? it.baseX : clamp(x0 + s, it.r, W - it.r);
    const l = landing(g, it, delay);
    if (ok(l)) return l;
    const cost = prefer(l);
    if (!best || cost < best.cost) best = { cost, s, l };
  }
  it.baseX = clamp(b0 + best.s, it.r + zig, W - it.r - zig);
  it.x = zig ? it.baseX : clamp(x0 + best.s, it.r, W - it.r);
  return best.l;
}

/**
 * Coloca una fruta para que la cesta pueda llegar desde la anterior y no caiga pegada a una bomba
 * (delay: segundos que tarda en salir). Todas las frutas pasan por aquí, las del jefe también.
 */
function placeFruit(g, it, delay = 0) {
  const T = g.time + delay + (BASKET_Y + it.r - it.y) / it.vy;
  const dx = REACH * Math.max(0, T - g.lastFruit.t);
  const lo = g.lastFruit.x - dx, hi = g.lastFruit.x + dx;
  g.bombLands = recent(g.bombLands, g.time);
  const l = shiftUntil(g, it, delay,
    (l) => l.x >= lo && l.x <= hi && !clash(g.bombLands, l),
    (l) => Math.max(0, lo - l.x, l.x - hi));
  g.lastFruit = { x: l.x, t: l.t };
  g.fruitLands = recent(g.fruitLands, g.time);
  g.fruitLands.push(l);
  return it;
}

/** Coloca una bomba suelta para que no caiga pegada a una fruta. */
function placeBomb(g, it, delay = 0) {
  g.fruitLands = recent(g.fruitLands, g.time);
  const l = shiftUntil(g, it, delay, (l) => !clash(g.fruitLands, l), () => 0);
  g.bombLands = recent(g.bombLands, g.time);
  g.bombLands.push(l);
  return it;
}


function pickWeighted(g, weights) {
  const entries = Object.entries(weights ?? {}).filter(([, w]) => w > 0);
  const total = entries.reduce((n, [, w]) => n + w, 0);
  let r = rand(g) * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries.length ? entries[entries.length - 1][0] : null;
}

/** Caída normal: fruta (de los tipos del nivel), bomba, estrella, corazón o poder. */
function spawn(g) {
  const d = g.def;
  const x = ITEM_R + rand(g) * (W - ITEM_R * 2);
  const r = rand(g);
  const powers = d.powers ?? [];
  if (g.boss) {
    // En los jefes solo caen ayudas: lo demás lo lanza el jefe
    if (g.lives < LIVES && r < 0.3) g.items.push(makeItem(g, 'heart', 'normal', x));
    else if (powers.length) g.items.push(makeItem(g, 'power', 'normal', x, { power: powers[Math.floor(rand(g) * powers.length)] }));
    return;
  }
  if (r < d.bomb) {
    g.items.push(placeBomb(g, makeItem(g, 'bomb', d.zigBombs && rand(g) < 0.5 ? 'zig' : 'normal', x)));
  } else if (r < d.bomb + 0.03) {
    g.items.push(placeFruit(g, makeItem(g, 'star', 'normal', x)));
  } else if (r < d.bomb + 0.04 && g.lives < LIVES) {
    g.items.push(makeItem(g, 'heart', 'normal', x));
  } else if (powers.length && r < d.bomb + 0.04 + (d.powerRate ?? 0.05)) {
    g.items.push(makeItem(g, 'power', 'normal', x, { power: powers[Math.floor(rand(g) * powers.length)] }));
  } else {
    const it = placeFruit(g, makeItem(g, 'fruit', pickWeighted(g, d.kinds) ?? 'normal', x));
    g.items.push(it);
    if (it.type === 'normal' && rand(g) < (d.guard ?? 0)) guard(g, it, 0);
  }
}

const schedule = (g, delay, item) => g.queue.push({ at: g.time + delay, item });

/**
 * Bomba guardiana: cae en el mismo sitio que la fruta un poco antes (GUARD_DT). Quien espera
 * debajo de la fruta sin mirar se la come; hay que esperar a un lado y entrar cuando pase.
 */
function guard(g, fruit, delay) {
  const T = (BASKET_Y + fruit.r - fruit.y) / fruit.vy - GUARD_DT;
  if (T < 0.5) return;
  const it = makeItem(g, 'bomb', 'normal', fruit.x, { vy: (BASKET_Y + ITEM_R - fruit.y) / T, fromBoss: fruit.fromBoss, y: fruit.y });
  const l = landing(g, it, delay);
  // No puede caer pegada a otra fruta que llegue a la vez (la suya llega GUARD_DT después)
  g.fruitLands = recent(g.fruitLands, g.time);
  if (clash(g.fruitLands, l)) return;
  g.bombLands = recent(g.bombLands, g.time);
  g.bombLands.push(l);
  schedule(g, delay, it);
}

/** Programa una fruta (que se pueda alcanzar) y devuelve dónde ha quedado. */
function fruitAt(g, delay, x, opt, guarded = false) {
  const it = placeFruit(g, makeItem(g, 'fruit', 'normal', x, opt), delay);
  schedule(g, delay, it);
  if (guarded) guard(g, it, delay);
  return it.x;
}

/**
 * Programa una bomba de un patrón (cortina, ráfaga, abanico). Se salta si cayera a la vez y pegada
 * a una fruta que ya va a llegar; si no, se apunta para que las frutas de después la eviten.
 */
function bombAt(g, delay, x, opt) {
  const it = makeItem(g, 'bomb', 'normal', x, opt);
  const l = landing(g, it, delay);
  g.fruitLands = recent(g.fruitLands, g.time);
  if (clash(g.fruitLands, l)) return;
  g.bombLands = recent(g.bombLands, g.time);
  g.bombLands.push(l);
  schedule(g, delay, it);
}

/** Oleadas: picos de tensión entre las caídas normales. Devuelve cuánto duran. */
function wave(g, type) {
  const vy = g.def.speed * 1.05;
  if (type === 'lluvia') {
    let x = g.lastFruit.x;
    for (let k = 0; k < 5; k++) x = fruitAt(g, k * 0.22, x + (rand(g) - 0.5) * 140, { vy });
    return 1.2;
  }
  if (type === 'cortina') {
    curtain(g, 70 + rand(g) * (W - 140), { vy });
    return 1.4;
  }
  // ráfaga: fruta, bomba y fruta por la misma columna
  const x = fruitAt(g, 0, clamp(g.lastFruit.x + (rand(g) - 0.5) * 160, 70, W - 70), { vy });
  bombAt(g, 0.24, x, { vy });
  fruitAt(g, 0.48, x, { vy });
  return 1.2;
}

/** Fila de bombas de lado a lado con un hueco, y una fruta en el hueco. */
function curtain(g, gapX, opt) {
  const fx = fruitAt(g, 0, gapX, opt);
  for (let x = ITEM_R; x <= W - ITEM_R; x += 40) {
    if (Math.abs(x - fx) >= GAP) bombAt(g, 0, x, opt);
  }
}

// ---------- Jefes ----------

/** El jefe lanza un patrón. Devuelve cuánto dura, para no empezar otro encima. */
function bossThrow(g) {
  const b = g.boss;
  const vy = g.def.speed * (b.angry ? 1.15 : 1);
  const pattern = g.def.boss.patterns[Math.floor(rand(g) * g.def.boss.patterns.length)];
  const opt = { vy, fromBoss: true, y: b.y + 20 };
  g.events.push({ type: 'bossThrow', pattern, x: b.x, y: b.y });
  switch (pattern) {
    case 'abanico': { // fruta en el centro y bombas que se abren a los lados (lejos de las paredes)
      const x = fruitAt(g, 0, clamp(b.x, W * 0.35, W * 0.65), opt);
      for (const vx of [-200, -110, 110, 200]) bombAt(g, 0, x, { ...opt, vx });
      return 0.6;
    }
    case 'rafaga': {
      let x = b.x;
      for (let k = 0; k < 3; k++) x = fruitAt(g, k * 0.2, x, opt);
      return 0.6;
    }
    case 'cortina':
      curtain(g, b.x, opt);
      return 0.8;
    case 'espiral': {
      const dir = b.x < W / 2 ? 1 : -1;
      let x = b.x;
      for (let k = 0; k < 6; k++) x = fruitAt(g, k * 0.2, x + (k ? dir * 45 : 0), opt);
      return 1.2;
    }
    default: // lluvia: un objeto suelto
      if (rand(g) < 0.3) schedule(g, 0, placeBomb(g, makeItem(g, 'bomb', 'normal', b.x, opt)));
      else fruitAt(g, 0, b.x, opt, rand(g) < (g.def.boss.guard ?? 0));
      return 0;
  }
}

function stepBoss(g, dt) {
  const b = g.boss;
  b.x = W / 2 + Math.sin(g.time * (b.angry ? 1.1 : 0.7)) * (W / 2 - 60);
  b.throwIn -= dt * (b.angry ? ANGRY_RATE : 1);
  if (b.throwIn <= 0) b.throwIn = (g.def.boss.every ?? 0.8) + bossThrow(g);
}

// ---------- Paso ----------

function loseLife(g, why, x) {
  g.lives--;
  g.combo = 0;
  g.stats.hits++;
  g.events.push({ type: why, x, y: why === 'miss' ? H - 10 : BASKET_Y });
}

function catchItem(g, it, defeated) {
  const at = { x: it.x, y: BASKET_Y };
  if (it.kind === 'bomb') {
    if (defeated) return;
    g.stats.bombs++;
    if (g.powers.shield) {
      g.powers.shield = false;
      g.events.push({ type: 'shieldBreak', ...at });
    } else loseLife(g, 'bomb', it.x);
    return;
  }
  if (it.kind === 'heart') {
    g.lives = Math.min(LIVES, g.lives + 1);
    g.events.push({ type: 'heart', ...at });
    return;
  }
  if (it.kind === 'power') {
    if (it.power === 'shield') g.powers.shield = true;
    else g.powers[it.power] = POWER_TIME[it.power];
    g.stats.powers++;
    g.events.push({ type: 'power', power: it.power, ...at });
    return;
  }
  g.combo++;
  g.best = Math.max(g.best, g.combo);
  if (it.kind === 'star') {
    g.stats.stars++;
    g.score += STAR_POINTS;
    g.events.push({ type: 'star', pts: STAR_POINTS, combo: g.combo, ...at });
    return;
  }
  const pts = fruitPoints(g.combo) + (it.type === 'melon' ? MELON_EXTRA : 0);
  g.score += pts;
  g.stats.fruits++;
  g.stats.byEmoji[it.emoji] = (g.stats.byEmoji[it.emoji] ?? 0) + 1;
  g.events.push({ type: 'catch', pts, combo: g.combo, ...at });
  if (it.fromBoss && g.boss && g.boss.hp > 0) {
    g.boss.hp--;
    g.events.push({ type: 'bossHit', x: g.boss.x, y: g.boss.y });
    if (!g.boss.angry && g.boss.hp <= g.boss.max * ANGRY_AT) {
      g.boss.angry = true;
      g.events.push({ type: 'bossAngry', x: g.boss.x, y: g.boss.y });
    }
  }
}

/**
 * Avanza el nivel dt segundos. ctl: { targetX } (dedo o ratón) o { dir } (-1, 0, 1).
 * Deja los sucesos del paso en g.events.
 */
export function stepLevel(g, dt, ctl = {}) {
  g.events = [];
  if (g.status !== 'run') return;
  dt = Math.min(dt, 1 / 30); // una pestaña en segundo plano no debe atravesar la cesta
  const pw = g.powers;
  pw.wide = Math.max(0, pw.wide - dt);
  pw.magnet = Math.max(0, pw.magnet - dt);
  pw.slow = Math.max(0, pw.slow - dt);
  const tdt = dt * (pw.slow > 0 ? SLOW : 1); // el tiempo de lo que cae
  g.time += tdt;

  // Cesta
  const b = g.basket;
  const half = basketWidth(g) / 2;
  const prevX = b.x;
  if (Number.isFinite(ctl.targetX)) b.x += clamp(ctl.targetX - b.x, -BASKET_SPEED * 1.6 * dt, BASKET_SPEED * 1.6 * dt);
  else if (ctl.dir) b.x += ctl.dir * BASKET_SPEED * dt;
  b.x = clamp(b.x, half, W - half);
  b.vx = dt > 0 ? (b.x - prevX) / dt : 0;

  // Caídas normales, oleadas y jefe
  g.spawnIn -= tdt;
  if (g.spawnIn <= 0) {
    spawn(g);
    g.spawnIn += g.def.every;
  }
  g.waveIn -= tdt;
  if (g.waveIn <= 0) {
    const pause = wave(g, pickWeighted(g, g.def.waves.tipos));
    g.waveIn += g.def.waves.cada + pause;
    g.spawnIn = Math.max(g.spawnIn, pause);
  }
  if (g.boss) stepBoss(g, tdt);
  if (g.queue.length) {
    g.queue.sort((a, c) => a.at - c.at);
    while (g.queue.length && g.queue[0].at <= g.time) g.items.push(g.queue.shift().item);
  }

  // Movimiento y recogida
  let defeated = false;
  const added = [];
  for (const it of g.items) {
    if (it.done) continue;
    const prevY = it.y;
    it.age += tdt;
    it.y += it.vy * tdt;
    if (it.type === 'grape' || it.type === 'zig') {
      it.x = it.baseX + Math.sin(it.age * ZIG_FREQ + it.phase) * ZIG_AMP;
    } else if (it.vx) {
      it.x += it.vx * tdt;
      // Cocos y mitades de limón rebotan; lo demás (el abanico del jefe) sigue recto al tocar la pared
      const bounce = it.type === 'coconut' || it.type === 'half';
      if (it.x < it.r) { it.x = it.r; it.vx = bounce ? Math.abs(it.vx) : 0; }
      if (it.x > W - it.r) { it.x = W - it.r; it.vx = bounce ? -Math.abs(it.vx) : 0; }
      it.baseX = it.x;
    }
    // Imán: las frutas cercanas se desvían hacia la cesta
    if (pw.magnet > 0 && (it.kind === 'fruit' || it.kind === 'star') && Math.hypot(it.x - b.x, it.y - BASKET_Y) < MAGNET_R) {
      const dx = clamp(b.x - it.x, -MAGNET_PULL * tdt, MAGNET_PULL * tdt);
      it.baseX = clamp(it.baseX + dx, it.r, W - it.r);
      if (it.type !== 'grape') it.x = it.baseX;
      else it.x += dx;
    }
    it.x = clamp(it.x, it.r, W - it.r); // nada se sale por los lados
    // El limón se parte en dos a media altura
    if (it.type === 'lemon' && it.y >= SPLIT_Y) {
      it.done = true;
      for (const vx of [-HALF_VX, HALF_VX]) {
        added.push(makeItem(g, 'fruit', 'half', it.x, { vy: it.vy, vx, fromBoss: it.fromBoss, emoji: '🍋', y: it.y }));
      }
      g.events.push({ type: 'split', x: it.x, y: it.y });
      continue;
    }
    const inside = prevY + it.r <= BASKET_Y + 4 && it.y + it.r >= BASKET_Y && Math.abs(it.x - b.x) < half + it.r * 0.5;
    if (inside) {
      it.done = true;
      catchItem(g, it, defeated);
      if (g.boss && g.boss.hp <= 0) defeated = true;
    } else if (it.y - it.r > H) {
      it.done = true;
      if (it.kind === 'fruit' && !it.noPenalty && !defeated) {
        g.stats.missed++;
        loseLife(g, 'miss', it.x);
      }
    }
  }
  g.items = g.items.filter((it) => !it.done).concat(added);

  if (g.lives <= 0) {
    g.status = 'lost';
    g.events.push({ type: 'lost' });
  } else if (defeated || (!g.boss && g.stats.fruits >= g.def.target)) {
    g.status = 'won';
    g.events.push({ type: 'won' });
  }
}

// ---------- Misión, estrellas y puntos ----------

export function missionProgress(g) {
  const m = g.def.mission;
  const st = g.stats;
  switch (m.type) {
    case 'combo':
      return { value: Math.min(g.best, m.n), target: m.n, done: g.best >= m.n };
    case 'nobomb':
      return { value: st.bombs, target: 0, done: st.bombs === 0 };
    case 'stars':
      return { value: Math.min(st.stars, m.n), target: m.n, done: st.stars >= m.n };
    case 'fruit': {
      const v = st.byEmoji[m.emoji] ?? 0;
      return { value: Math.min(v, m.n), target: m.n, done: v >= m.n };
    }
    case 'nomiss':
      return { value: st.missed, target: 0, done: st.missed === 0 };
    case 'powers':
      return { value: Math.min(st.powers, m.n), target: m.n, done: st.powers >= m.n };
    default:
      return { value: 0, target: 0, done: false };
  }
}

export function missionText(g) {
  const m = g.def.mission;
  const { value, target, done } = missionProgress(g);
  switch (m.type) {
    case 'combo':
      return `Racha de ${target} (${value}/${target})`;
    case 'nobomb':
      return `Ninguna bomba ${done ? '✓' : '✗'}`;
    case 'stars':
      return `Coge ${value}/${target} ⭐`;
    case 'fruit':
      return `Coge ${value}/${target} ${m.emoji}`;
    case 'nomiss':
      return `No dejes caer ninguna ${done ? '✓' : '✗'}`;
    case 'powers':
      return `Usa ${value}/${target} poderes`;
    default:
      return '';
  }
}

/** 0 si no se superó; si no, 1 + misión + acabar con todas las vidas. */
export function levelStars(g) {
  if (g.status !== 'won') return 0;
  return 1 + (missionProgress(g).done ? 1 : 0) + (g.lives >= LIVES ? 1 : 0);
}

export const levelPoints = (g) => g.score + Math.max(0, g.lives) * LIFE_POINTS;
