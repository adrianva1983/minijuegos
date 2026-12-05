// Lógica del modo Etapas del Corredor (sin dibujo, con tests en tests/runner-stages.test.js).
// El robot corre solo a la velocidad de la etapa; se salta con un botón (doble salto).
// Las colisiones dependen del lado por el que llegas: desde arriba aplastas o aterrizas,
// desde abajo das un cabezazo, de lado te haces daño.
import { W, H, GROUND, GRAVITY, JUMP_V } from './logic.js';
import { circleRect } from '../../core/math.js';

export const HEARTS = 3;
export const INVULN = 1.5;
export const MAGNET_TIME = 8;
export const PLAYER_X = 80; // posición fija del robot en la pantalla
export const SIZES = { crate: 32, capsule: 32, plat: 14, spikes: 14, drone: [34, 22], roller: [30, 26] };

const COIN_R = 9;
const COIN_POINTS = 10;
const STOMP_POINTS = 25;
const CRATE_POINTS = 10;
const HEART_POINTS = 50;
const FULL_ENERGY_BONUS = 50;
const HIT_MARGIN = 4;
const ROLLER_SPEED = 125;
const MAGNET_RANGE = 170;
const MAGNET_SPEED = 600;
const HEAD_BOUNCE = 120;

/** Crea el estado de una etapa a partir de su descripción (ver stages.js). */
export function createStage(layout) {
  const pits = [];
  const solids = [];
  const enemies = [];
  const coins = [];
  let phase = 0;
  for (const it of layout.items) {
    switch (it.t) {
      case 'pit':
        pits.push({ x: it.x, w: it.w });
        break;
      case 'plat':
        solids.push({ kind: 'plat', x: it.x, y: it.y, w: it.w, h: SIZES.plat, alive: true });
        break;
      case 'crate':
        solids.push({ kind: 'crate', x: it.x, y: it.y, w: SIZES.crate, h: SIZES.crate, alive: true });
        break;
      case 'capsule':
        solids.push({ kind: 'capsule', x: it.x, y: it.y, w: SIZES.capsule, h: SIZES.capsule, alive: true, used: false, reward: it.reward });
        break;
      case 'drone': {
        const [w, h] = SIZES.drone;
        const y = it.y ?? GROUND - 74;
        enemies.push({ kind: 'drone', x: it.x, y, baseY: y, w, h, alive: true, phase: phase++ });
        break;
      }
      case 'roller': {
        const [w, h] = SIZES.roller;
        enemies.push({ kind: 'roller', x: it.x, y: GROUND - h, w, h, alive: true, vx: 0, phase: phase++ });
        break;
      }
      case 'spikes':
        enemies.push({ kind: 'spikes', x: it.x, y: GROUND - SIZES.spikes, w: it.w, h: SIZES.spikes, alive: true });
        break;
      case 'coin':
        coins.push({ x: it.x, y: it.y, r: COIN_R, taken: false });
        break;
      default:
        throw new Error(`Elemento de etapa desconocido: ${it.t}`);
    }
  }
  pits.sort((a, b) => a.x - b.x);
  // El suelo son los tramos entre fosos
  const ground = [];
  let from = -10000;
  for (const p of pits) {
    ground.push([from, p.x]);
    from = p.x + p.w;
  }
  ground.push([from, layout.length + 10000]);

  return {
    layout,
    speed: layout.speed,
    length: layout.length,
    player: { x: PLAYER_X, y: GROUND - 36, vy: 0, w: 28, h: 36, jumps: 0 },
    camX: 0,
    pits,
    ground,
    solids,
    enemies,
    coins,
    hearts: HEARTS,
    shield: false,
    magnet: 0,
    invuln: 0,
    stats: {
      coins: 0, // todas, también las de premio (puntos)
      coinsPicked: 0, // solo las colocadas en la etapa (estrella de monedas)
      coinsTotal: coins.length,
      stomps: 0,
      crates: 0,
      capsules: 0,
      capsulesTotal: solids.filter((s) => s.kind === 'capsule').length,
      hits: 0,
      bonus: 0,
    },
    time: 0,
    status: 'run',
    events: [],
  };
}

const overlaps = (p, o, m = 0) =>
  p.x + m < o.x + o.w && p.x + p.w - m > o.x && p.y + m < o.y + o.h && p.y + p.h - m > o.y;

function lose(s) {
  s.status = 'lost';
  s.events.push({ type: 'lost', x: s.player.x + s.player.w / 2, y: s.player.y + s.player.h / 2 });
}

/** Golpe: quita el escudo o un corazón y da invulnerabilidad. Devuelve true si hizo algo. */
function hurt(s) {
  if (s.invuln > 0 || s.status !== 'run') return false;
  const p = s.player;
  const at = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
  s.invuln = INVULN;
  if (s.shield) {
    s.shield = false;
    s.events.push({ type: 'shieldBreak', ...at });
    return true;
  }
  s.hearts--;
  s.stats.hits++;
  s.events.push({ type: 'hurt', ...at });
  if (s.hearts <= 0) lose(s);
  return true;
}

/** Caída a un foso: siempre cuesta un corazón; si quedan, reapareces al otro lado. */
function fall(s) {
  const p = s.player;
  s.hearts--;
  s.stats.hits++;
  s.events.push({ type: 'fall', x: p.x + p.w / 2, y: GROUND });
  if (s.hearts <= 0) {
    lose(s);
    return;
  }
  const pit = s.pits.find((q) => q.x <= p.x + p.w && q.x + q.w >= p.x);
  if (pit) p.x = pit.x + pit.w + 10;
  p.y = GROUND - p.h;
  p.vy = 0;
  p.jumps = 0;
  s.invuln = INVULN;
  s.camX = p.x - PLAYER_X;
}

function giveReward(s, box) {
  const r = box.reward;
  if (r === 'energy') {
    if (s.hearts < HEARTS) s.hearts++;
    else s.stats.bonus += FULL_ENERGY_BONUS;
  } else if (r === 'shield') s.shield = true;
  else if (r === 'magnet') s.magnet = MAGNET_TIME;
  else if (r === 'coins') s.stats.coins += 5;
  s.stats.capsules++;
  s.events.push({ type: 'reward', reward: r, x: box.x + box.w / 2, y: box.y });
}

/** Avanza la etapa dt segundos. jumpPressed: se pulsó saltar en este fotograma. */
export function stepStage(s, dt, jumpPressed) {
  s.events = [];
  if (s.status !== 'run') return;
  dt = Math.min(dt, 1 / 30); // una pestaña en segundo plano no debe atravesar plataformas
  const p = s.player;
  s.time += dt;
  s.invuln = Math.max(0, s.invuln - dt);
  s.magnet = Math.max(0, s.magnet - dt);

  if (jumpPressed && p.jumps < 2) {
    p.vy = JUMP_V;
    p.jumps++;
    s.events.push({ type: p.jumps === 1 ? 'jump' : 'doubleJump', x: p.x + p.w / 2, y: p.y + p.h });
  }
  const prevY = p.y;
  const prevFeet = prevY + p.h;
  const airborne = p.jumps > 0 || p.vy > 60;
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  p.x += s.speed * dt;
  s.camX = p.x - PLAYER_X;

  for (const e of s.enemies) {
    if (!e.alive) continue;
    if (e.kind === 'drone') e.y = e.baseY + Math.sin(s.time * 2 + e.phase) * 8;
    else if (e.kind === 'roller') {
      if (e.x - p.x < W) e.vx = -ROLLER_SPEED;
      e.x += e.vx * dt;
      // Si rueda hasta un foso, se cae
      const mid = e.x + e.w / 2;
      if (s.pits.some((q) => mid > q.x && mid < q.x + q.w)) e.alive = false;
    }
  }

  // Suelo y fosos
  const feet = p.y + p.h;
  const supported = s.ground.some(([a, b]) => p.x + 6 < b && p.x + p.w - 6 > a);
  let landed = false;
  if (supported && feet >= GROUND && prevFeet <= GROUND + 0.5) {
    p.y = GROUND - p.h;
    p.vy = 0;
    p.jumps = 0;
    landed = true;
  } else if (feet > GROUND + 4 && (s.ground.some(([a, b]) => p.x < b && p.x + p.w > a) || p.y > H + 40)) {
    fall(s);
    return;
  }

  // Plataformas, cajas y cápsulas
  for (const b of s.solids) {
    if (!b.alive || !overlaps(p, b)) continue;
    if (p.vy >= 0 && prevFeet <= b.y + 0.5) {
      p.y = b.y - p.h;
      p.vy = 0;
      p.jumps = 0;
      landed = true;
    } else if (b.kind === 'plat') {
      continue; // de un solo sentido
    } else if (p.vy < 0 && prevY >= b.y + b.h - 0.5) {
      p.y = b.y + b.h;
      p.vy = HEAD_BOUNCE;
      if (b.kind === 'crate') {
        b.alive = false;
        s.stats.crates++;
        s.events.push({ type: 'break', x: b.x + b.w / 2, y: b.y + b.h / 2 });
      } else if (!b.used) {
        b.used = true;
        giveReward(s, b);
      } else {
        s.events.push({ type: 'bump', x: b.x + b.w / 2, y: b.y + b.h });
      }
    } else if (b.y + b.h >= GROUND && overlaps(p, b, HIT_MARGIN)) {
      hurt(s); // solo hacen daño de lado los bloques apoyados en el suelo (los del aire se atraviesan)
    }
  }
  if (landed && airborne) s.events.push({ type: 'land', x: p.x + p.w / 2, y: p.y + p.h, speed: Math.max(0, p.vy) });

  // Enemigos: desde arriba se aplastan (salvo los pinchos); si no, hacen daño
  for (const e of s.enemies) {
    if (!e.alive || !overlaps(p, e, e.kind === 'spikes' ? 2 : 0)) continue;
    const fromAbove = p.vy > 0 && prevFeet <= e.y + 8;
    if (e.kind !== 'spikes' && fromAbove) {
      e.alive = false;
      s.stats.stomps++;
      p.vy = JUMP_V * 0.6;
      p.jumps = 1;
      s.events.push({ type: 'stomp', kind: e.kind, x: e.x + e.w / 2, y: e.y + e.h / 2 });
    } else if (overlaps(p, e, HIT_MARGIN)) {
      hurt(s);
    }
    if (s.status !== 'run') return;
  }

  // Monedas (con imán, las cercanas vuelan hacia el robot)
  const box = { x: p.x, y: p.y, w: p.w, h: p.h };
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  for (const c of s.coins) {
    if (c.taken) continue;
    if (s.magnet > 0) {
      const dx = cx - c.x, dy = cy - c.y;
      const d = Math.hypot(dx, dy);
      if (d < MAGNET_RANGE && d > 0) {
        const k = Math.min(1, (MAGNET_SPEED * dt) / d);
        c.x += dx * k;
        c.y += dy * k;
      }
    }
    if (circleRect(c.x, c.y, c.r, box)) {
      c.taken = true;
      s.stats.coins++;
      s.stats.coinsPicked++;
      s.events.push({ type: 'coin', x: c.x, y: c.y });
    }
  }

  if (p.x >= s.length) {
    s.status = 'won';
    s.events.push({ type: 'goal', x: p.x, y: p.y });
  }
}

/** Progreso de la misión de la etapa. */
export function missionProgress(s) {
  const m = s.layout.mission;
  const st = s.stats;
  switch (m.type) {
    case 'stomp':
      return { value: st.stomps, target: m.n, done: st.stomps >= m.n };
    case 'crates':
      return { value: st.crates, target: m.n, done: st.crates >= m.n };
    case 'capsules':
      return { value: st.capsules, target: st.capsulesTotal, done: st.capsulesTotal > 0 && st.capsules >= st.capsulesTotal };
    case 'nohit':
      return { value: st.hits, target: 0, done: st.hits === 0 };
    default:
      return { value: 0, target: 0, done: false };
  }
}

/** Texto corto de la misión para el HUD y las tarjetas. */
export function missionText(s) {
  const m = s.layout.mission;
  const { value, target } = missionProgress(s);
  if (m.type === 'stomp') return `Aplasta ${Math.min(value, target)}/${target} enemigos`;
  if (m.type === 'crates') return `Rompe ${Math.min(value, target)}/${target} cajas`;
  if (m.type === 'capsules') return `Abre ${value}/${target} cápsulas`;
  if (m.type === 'nohit') return value === 0 ? 'Sin recibir golpes ✓' : 'Sin recibir golpes ✗';
  return '';
}

/** 0 si no se llegó a la meta; si no, 1 + monedas (≥ 80 %) + misión. */
export function stageStars(s) {
  if (s.status !== 'won') return 0;
  const st = s.stats;
  return 1 + (st.coinsPicked >= Math.ceil(0.8 * st.coinsTotal) ? 1 : 0) + (missionProgress(s).done ? 1 : 0);
}

export function stagePoints(s) {
  const st = s.stats;
  return st.coins * COIN_POINTS + st.stomps * STOMP_POINTS + st.crates * CRATE_POINTS + s.hearts * HEART_POINTS + st.bonus;
}
