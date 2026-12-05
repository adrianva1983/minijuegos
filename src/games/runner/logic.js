import { makeRng, circleRect } from '../../core/math.js';

export const W = 640;
export const H = 360;
export const GROUND = 300;
export const GRAVITY = 1800;
export const JUMP_V = -620;
const START_SPEED = 260;
const MAX_SPEED = 700;
const ACCEL = 8;
const HIT_MARGIN = 4;
const COIN_R = 9;
const COIN_POINTS = 10;

export function createRun(seed) {
  return {
    player: { x: 80, y: GROUND - 36, vy: 0, w: 28, h: 36, jumps: 0 },
    obstacles: [],
    coins: [],
    coinCount: 0,
    speed: START_SPEED,
    distance: 0,
    alive: true,
    time: 0,
    spawnCooldown: 420, // px hasta el primer obstáculo
    rng: makeRng(seed),
    events: [],
  };
}

function spawnCoins(s, ob) {
  const r = s.rng;
  if (r() < 0.35) return;
  const cx = ob.x + ob.w / 2;
  if (ob.kind === 'bird') {
    // Fila de monedas a ras de suelo, por debajo del dron.
    for (let k = -2; k <= 2; k++) s.coins.push({ x: cx + k * 26, y: GROUND - 18, r: COIN_R });
  } else {
    // Arco de monedas siguiendo la trayectoria de un salto por encima del bloque.
    for (let k = -2; k <= 2; k++) s.coins.push({ x: cx + k * 26, y: ob.y - 34 - (2 - Math.abs(k)) * 14, r: COIN_R });
  }
}

function spawn(s) {
  const r = s.rng;
  let ob;
  // Drones solo cuando ya se va algo rápido; vuelan a la altura de la cabeza: no hay que saltar.
  if (s.speed > 320 && r() < 0.25) {
    ob = { x: W, y: GROUND - 74, w: 34, h: 22, kind: 'bird' };
  } else {
    const w = 22 + Math.floor(r() * 3) * 9;
    const h = 30 + Math.floor(r() * 3) * 10;
    ob = { x: W, y: GROUND - h, w, h, kind: 'block' };
  }
  s.obstacles.push(ob);
  spawnCoins(s, ob);
  s.spawnCooldown = ob.w + s.speed * (0.9 + r() * 1.2);
}

const hits = (p, o) =>
  p.x + HIT_MARGIN < o.x + o.w &&
  p.x + p.w - HIT_MARGIN > o.x &&
  p.y + HIT_MARGIN < o.y + o.h &&
  p.y + p.h - HIT_MARGIN > o.y;

export function step(s, dt, jumpPressed) {
  s.events = [];
  if (!s.alive) return;
  const p = s.player;
  s.time += dt;

  if (jumpPressed && p.jumps < 2) {
    p.vy = JUMP_V;
    p.jumps++;
    s.events.push({ type: p.jumps === 1 ? 'jump' : 'doubleJump', x: p.x + p.w / 2, y: p.y + p.h });
  }
  const wasAir = p.y + p.h < GROUND - 0.5;
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y + p.h >= GROUND) {
    if (wasAir) s.events.push({ type: 'land', x: p.x + p.w / 2, y: GROUND, speed: p.vy });
    p.y = GROUND - p.h;
    p.vy = 0;
    p.jumps = 0;
  }

  const dx = s.speed * dt;
  for (const o of s.obstacles) o.x -= dx;
  for (const c of s.coins) c.x -= dx;
  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -10);
  s.spawnCooldown -= dx;
  if (s.spawnCooldown <= 0) spawn(s);

  s.distance += dx / 10;
  s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * dt);

  const box = { x: p.x, y: p.y, w: p.w, h: p.h };
  s.coins = s.coins.filter((c) => {
    if (circleRect(c.x, c.y, c.r, box)) {
      s.coinCount++;
      s.events.push({ type: 'coin', x: c.x, y: c.y });
      return false;
    }
    return c.x + c.r > -10;
  });

  for (const o of s.obstacles) {
    if (hits(p, o)) {
      s.alive = false;
      s.events.push({ type: 'crash', x: p.x + p.w, y: p.y + p.h / 2 });
      break;
    }
  }
}

export const score = (s) => Math.floor(s.distance) + s.coinCount * COIN_POINTS;
