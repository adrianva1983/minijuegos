import { makeRng } from '../../core/math.js';

export const W = 640;
export const H = 360;
export const GROUND = 300;
const GRAVITY = 1800;
const JUMP_V = -620;
const START_SPEED = 260;
const MAX_SPEED = 700;
const ACCEL = 8;
const HIT_MARGIN = 4;

export function createRun(seed) {
  return {
    player: { x: 80, y: GROUND - 36, vy: 0, w: 28, h: 36, jumps: 0 },
    obstacles: [],
    speed: START_SPEED,
    distance: 0,
    alive: true,
    time: 0,
    spawnCooldown: 420, // px hasta el primer obstáculo
    rng: makeRng(seed),
  };
}

function spawn(s) {
  const r = s.rng;
  let ob;
  // Pájaros solo cuando ya se va algo rápido; vuelan a la altura de la cabeza: no hay que saltar.
  if (s.speed > 320 && r() < 0.25) {
    ob = { x: W, y: GROUND - 74, w: 34, h: 22, kind: 'bird' };
  } else {
    const w = 22 + Math.floor(r() * 3) * 9;
    const h = 30 + Math.floor(r() * 3) * 10;
    ob = { x: W, y: GROUND - h, w, h, kind: 'block' };
  }
  s.obstacles.push(ob);
  s.spawnCooldown = ob.w + s.speed * (0.9 + r() * 1.2);
}

const hits = (p, o) =>
  p.x + HIT_MARGIN < o.x + o.w &&
  p.x + p.w - HIT_MARGIN > o.x &&
  p.y + HIT_MARGIN < o.y + o.h &&
  p.y + p.h - HIT_MARGIN > o.y;

export function step(s, dt, jumpPressed) {
  if (!s.alive) return;
  const p = s.player;
  s.time += dt;

  if (jumpPressed && p.jumps < 2) {
    p.vy = JUMP_V;
    p.jumps++;
  }
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y + p.h >= GROUND) {
    p.y = GROUND - p.h;
    p.vy = 0;
    p.jumps = 0;
  }

  const dx = s.speed * dt;
  for (const o of s.obstacles) o.x -= dx;
  s.obstacles = s.obstacles.filter((o) => o.x + o.w > -10);
  s.spawnCooldown -= dx;
  if (s.spawnCooldown <= 0) spawn(s);

  s.distance += dx / 10;
  s.speed = Math.min(MAX_SPEED, s.speed + ACCEL * dt);

  for (const o of s.obstacles) {
    if (hits(p, o)) {
      s.alive = false;
      break;
    }
  }
}

export const score = (s) => Math.floor(s.distance);
