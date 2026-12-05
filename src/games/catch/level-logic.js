// Cesta Loca, modo Mundos: niveles con objetivo, frutas con comportamiento propio, poderes,
// oleadas, misiones y jefes. Solo reglas (sin dibujo) y deterministas: cada nivel tiene su semilla.
// El modo infinito sigue en logic.js, sin cambios.
import { makeRng, clamp } from '../../core/math.js';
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
const BOSS_Y = 78;
const REACH = BASKET_SPEED * 0.8; // lo que la cesta recorre seguro por segundo (teclado, con margen)

/** Crea el estado de un nivel a partir de su definición (ver levels.js). */
export function createLevel(def) {
  const g = {
    def,
    rng: makeRng(def.seed ?? 1),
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
    else e = SPECIAL_EMOJI[type] ?? NORMAL_FRUITS[Math.floor(g.rng() * NORMAL_FRUITS.length)];
  }
  const speed = vy ?? g.def.speed * (0.9 + g.rng() * 0.2);
  return {
    kind, type, power, emoji: e, fromBoss,
    x: baseX, baseX, y: y ?? -r, r,
    vx: type === 'coconut' && !vx ? (g.rng() < 0.5 ? -COCONUT_VX : COCONUT_VX) : vx,
    vy: type === 'melon' ? speed * MELON_SPEED : speed,
    age: 0,
    phase: g.rng() * Math.PI * 2,
    spin: (g.rng() - 0.5) * 4,
    noPenalty: type === 'half',
  };
}

/** Acerca la fruta a la anterior si la cesta no podría llegar a las dos. */
function reachable(g, it) {
  if (it.kind !== 'fruit' && it.kind !== 'star') return it;
  const tArr = g.time + (BASKET_Y + it.r - it.y) / it.vy;
  const dx = REACH * Math.max(0, tArr - g.lastFruit.t);
  const zig = it.type === 'grape' ? ZIG_AMP : 0;
  const lo = Math.max(it.r + zig, g.lastFruit.x - dx);
  const hi = Math.min(W - it.r - zig, g.lastFruit.x + dx);
  if (lo <= hi) {
    it.x = clamp(it.x, lo, hi);
    it.baseX = clamp(it.baseX, lo, hi);
  }
  g.lastFruit = { x: it.x, t: tArr };
  return it;
}

function pickWeighted(rng, weights) {
  const entries = Object.entries(weights ?? {}).filter(([, w]) => w > 0);
  const total = entries.reduce((n, [, w]) => n + w, 0);
  let r = rng() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries.length ? entries[entries.length - 1][0] : null;
}

/** Caída normal: fruta (de los tipos del nivel), bomba, estrella, corazón o poder. */
function spawn(g) {
  const d = g.def;
  const x = ITEM_R + g.rng() * (W - ITEM_R * 2);
  const r = g.rng();
  const powers = d.powers ?? [];
  if (g.boss) {
    // En los jefes solo caen ayudas: lo demás lo lanza el jefe
    if (g.lives < LIVES && r < 0.3) g.items.push(makeItem(g, 'heart', 'normal', x));
    else if (powers.length) g.items.push(makeItem(g, 'power', 'normal', x, { power: powers[Math.floor(g.rng() * powers.length)] }));
    return;
  }
  if (r < d.bomb) {
    g.items.push(makeItem(g, 'bomb', d.zigBombs && g.rng() < 0.5 ? 'zig' : 'normal', x));
  } else if (r < d.bomb + 0.03) {
    g.items.push(reachable(g, makeItem(g, 'star', 'normal', x)));
  } else if (r < d.bomb + 0.04 && g.lives < LIVES) {
    g.items.push(makeItem(g, 'heart', 'normal', x));
  } else if (powers.length && r < d.bomb + 0.04 + (d.powerRate ?? 0.05)) {
    g.items.push(makeItem(g, 'power', 'normal', x, { power: powers[Math.floor(g.rng() * powers.length)] }));
  } else {
    g.items.push(reachable(g, makeItem(g, 'fruit', pickWeighted(g.rng, d.kinds) ?? 'normal', x)));
  }
}

const schedule = (g, delay, item) => g.queue.push({ at: g.time + delay, item });

/** Oleadas: picos de tensión entre las caídas normales. Devuelve cuánto duran. */
function wave(g, type) {
  const fast = g.def.speed * 1.05;
  if (type === 'lluvia') {
    let x = g.lastFruit.x;
    for (let k = 0; k < 5; k++) {
      x = clamp(x + (g.rng() - 0.5) * 140, ITEM_R, W - ITEM_R);
      schedule(g, k * 0.22, makeItem(g, 'fruit', 'normal', x, { vy: fast }));
    }
    return 1.2;
  }
  if (type === 'cortina') {
    curtain(g, 70 + g.rng() * (W - 140), fast, false);
    return 1.4;
  }
  // ráfaga: fruta, bomba y fruta por la misma columna
  const x = clamp(g.lastFruit.x + (g.rng() - 0.5) * 160, ITEM_R, W - ITEM_R);
  schedule(g, 0, makeItem(g, 'fruit', 'normal', x, { vy: fast }));
  schedule(g, 0.24, makeItem(g, 'bomb', 'normal', x, { vy: fast }));
  schedule(g, 0.48, makeItem(g, 'fruit', 'normal', x, { vy: fast }));
  return 1.2;
}

/** Fila de bombas de lado a lado con un hueco en gapX, y una fruta en el hueco. */
function curtain(g, gapX, vy, fromBoss) {
  const gap = BASKET_W / 2 + ITEM_R + 6;
  gapX = clamp(gapX, ITEM_R, W - ITEM_R);
  for (let x = ITEM_R; x <= W - ITEM_R; x += 40) {
    if (Math.abs(x - gapX) >= gap) schedule(g, 0, makeItem(g, 'bomb', 'normal', x, { vy, fromBoss }));
  }
  schedule(g, 0, makeItem(g, 'fruit', 'normal', gapX, { vy, fromBoss }));
}

// ---------- Jefes ----------

function bossThrow(g) {
  const b = g.boss;
  const vy = g.def.speed * (b.angry ? 1.15 : 1);
  const pattern = g.def.boss.patterns[Math.floor(g.rng() * g.def.boss.patterns.length)];
  const y = b.y + 20;
  const opt = (extra) => ({ vy, fromBoss: true, y, ...extra });
  g.events.push({ type: 'bossThrow', pattern, x: b.x, y: b.y });
  switch (pattern) {
    case 'abanico': // fruta en el centro y bombas que se abren a los lados
      schedule(g, 0, makeItem(g, 'fruit', 'normal', b.x, opt()));
      for (const vx of [-140, -70, 70, 140]) schedule(g, 0, makeItem(g, 'bomb', 'normal', b.x, opt({ vx })));
      return 1.6;
    case 'rafaga':
      for (let k = 0; k < 3; k++) schedule(g, k * 0.2, makeItem(g, 'fruit', 'normal', b.x, opt()));
      return 1.2;
    case 'cortina':
      curtain(g, b.x, vy, true);
      for (const q of g.queue) if (q.item.fromBoss) q.item.y = y;
      return 1.8;
    case 'espiral': {
      const dir = b.x < W / 2 ? 1 : -1;
      for (let k = 0; k < 6; k++) schedule(g, k * 0.2, makeItem(g, 'fruit', 'normal', b.x + dir * k * 45, opt()));
      return 1.6;
    }
    default: // lluvia: un objeto suelto
      schedule(g, 0, makeItem(g, g.rng() < 0.3 ? 'bomb' : 'fruit', 'normal', b.x, opt()));
      return 0.55;
  }
}

function stepBoss(g, dt) {
  const b = g.boss;
  b.x = W / 2 + Math.sin(g.time * (b.angry ? 1.1 : 0.7)) * (W / 2 - 60);
  b.throwIn -= dt * (b.angry ? ANGRY_RATE : 1);
  if (b.throwIn <= 0) b.throwIn = (g.def.boss.every ?? 0.8) + bossThrow(g) * 0.4;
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
    const pause = wave(g, pickWeighted(g.rng, g.def.waves.tipos));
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
      if (it.x < it.r) { it.x = it.r; it.vx = Math.abs(it.vx); }
      if (it.x > W - it.r) { it.x = W - it.r; it.vx = -Math.abs(it.vx); }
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
