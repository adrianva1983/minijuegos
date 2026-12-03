import { clamp, circleRect, makeRng } from '../../core/math.js';
import { LEVELS, BRICK_COLORS, METAL_COLOR, EXPLOSIVE_COLOR } from './levels.js';

export const W = 360;
export const H = 640;
const PADDLE_W = 72;
const BALL_R = 7;
const BASE_SPEED = 360;
const MAX_ANGLE = (60 * Math.PI) / 180;
const DROP_CHANCE = 0.12;
const DROP_SPEED = 160;
const DROP_R = 10;
const MAX_BALLS = 6;
const MAX_LIVES = 5;
const WIDE_TIME = 12;

function buildBricks(levelIndex) {
  const rows = LEVELS[levelIndex % LEVELS.length];
  const margin = 12, gap = 4, top = 70, h = 18;
  const cols = rows[0].length;
  const w = (W - margin * 2 - gap * (cols - 1)) / cols;
  const bricks = [];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const base = { x: margin + c * (w + gap), y: top + r * (h + gap), w, h };
      if (ch === 'M') bricks.push({ ...base, hp: Infinity, maxHp: Infinity, color: METAL_COLOR, kind: 'metal' });
      else if (ch === 'X') bricks.push({ ...base, hp: 1, maxHp: 1, color: EXPLOSIVE_COLOR, kind: 'explosive' });
      else if (Number(ch)) bricks.push({ ...base, hp: Number(ch), maxHp: Number(ch), color: BRICK_COLORS[ch], kind: 'normal' });
    });
  });
  return bricks;
}

const stuckBall = (paddle) => ({
  x: paddle.x + paddle.w / 2,
  y: paddle.y - BALL_R - 0.5,
  vx: 0,
  vy: 0,
  r: BALL_R,
  stuck: true,
  offset: 0,
});

export function createGame(levelIndex = 0, seed = 1) {
  const paddle = { x: (W - PADDLE_W) / 2, y: 600, w: PADDLE_W, h: 12, wideTimer: 0 };
  return {
    w: W,
    h: H,
    paddle,
    balls: [stuckBall(paddle)],
    bricks: buildBricks(levelIndex),
    drops: [],
    lives: 3,
    score: 0,
    level: levelIndex,
    // Cada vuelta completa a los 10 niveles es un 25 % más rápida.
    speed: BASE_SPEED * Math.pow(1.04, levelIndex % LEVELS.length) * (1 + 0.25 * Math.floor(levelIndex / LEVELS.length)),
    status: 'ready',
    rng: makeRng(seed + levelIndex * 101),
    seed,
    events: [],
  };
}

export function nextLevel(s) {
  const n = createGame(s.level + 1, s.seed);
  n.score = s.score;
  n.lives = s.lives;
  return n;
}

const breakableLeft = (s) => s.bricks.some((b) => b.kind !== 'metal');

function bounceOffPaddle(s, b) {
  const p = s.paddle;
  const rel = clamp((b.x - (p.x + p.w / 2)) / (p.w / 2), -1, 1);
  const a = rel * MAX_ANGLE;
  b.vx = s.speed * Math.sin(a);
  b.vy = -s.speed * Math.cos(a);
  b.y = p.y - b.r - 0.01;
  s.events.push({ type: 'paddle', x: b.x, y: b.y });
}

function destroyBrick(s, br) {
  const i = s.bricks.indexOf(br);
  if (i < 0) return;
  s.bricks.splice(i, 1);
  s.score += 10 * br.maxHp;
  const cx = br.x + br.w / 2, cy = br.y + br.h / 2;
  s.events.push({ type: 'brick', x: cx, y: cy, color: br.color });
  if (br.kind === 'explosive') {
    s.events.push({ type: 'explode', x: cx, y: cy });
    const near = s.bricks.filter(
      (o) => o.kind !== 'metal' && Math.abs(o.x + o.w / 2 - cx) <= br.w * 1.3 && Math.abs(o.y + o.h / 2 - cy) <= br.h * 1.6,
    );
    for (const o of near) destroyBrick(s, o);
  } else if (s.rng() < DROP_CHANCE) {
    const kinds = ['wide', 'multi', 'life'];
    s.drops.push({ x: cx, y: cy, kind: kinds[Math.floor(s.rng() * kinds.length)] });
  }
}

function hitBrick(s, b, prevX) {
  for (const br of s.bricks) {
    if (!circleRect(b.x, b.y, b.r, br)) continue;
    // Entró por un lado si el centro anterior estaba fuera del ladrillo en horizontal.
    if (prevX < br.x || prevX > br.x + br.w) b.vx = -b.vx;
    else b.vy = -b.vy;
    if (br.kind === 'metal') {
      s.events.push({ type: 'metal', x: b.x, y: b.y });
      return true;
    }
    br.hp--;
    if (br.hp <= 0) destroyBrick(s, br);
    else {
      br.color = BRICK_COLORS[br.hp];
      s.events.push({ type: 'hit', x: br.x + br.w / 2, y: br.y + br.h / 2, color: br.color });
    }
    return true;
  }
  return false;
}

function moveBall(s, b, dt) {
  const p = s.paddle;
  const dist = Math.hypot(b.vx, b.vy) * dt;
  const n = Math.max(1, Math.ceil(dist / 4));
  const sdt = dt / n;
  for (let i = 0; i < n; i++) {
    const px = b.x, py = b.y;
    b.x += b.vx * sdt;
    b.y += b.vy * sdt;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); s.events.push({ type: 'wall', x: b.x, y: b.y }); }
    if (b.x > s.w - b.r) { b.x = s.w - b.r; b.vx = -Math.abs(b.vx); s.events.push({ type: 'wall', x: b.x, y: b.y }); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); s.events.push({ type: 'wall', x: b.x, y: b.y }); }
    if (b.vy > 0 && b.y < p.y + p.h && circleRect(b.x, b.y, b.r, p)) {
      bounceOffPaddle(s, b);
      continue;
    }
    if (hitBrick(s, b, px)) {
      b.x = px;
      b.y = py;
    }
    if (b.y > s.h + b.r) return;
  }
}

function applyDrop(s, kind) {
  const p = s.paddle;
  s.events.push({ type: 'powerup', kind, x: p.x + p.w / 2, y: p.y });
  if (kind === 'wide') {
    const cx = p.x + p.w / 2;
    p.w = PADDLE_W * 1.5;
    p.x = clamp(cx - p.w / 2, 0, s.w - p.w);
    p.wideTimer = WIDE_TIME;
  } else if (kind === 'life') {
    s.lives = Math.min(MAX_LIVES, s.lives + 1);
  } else if (kind === 'multi') {
    const free = s.balls.filter((b) => !b.stuck);
    const sources = free.length ? free : [{ x: p.x + p.w / 2, y: p.y - BALL_R - 1, vx: 0, vy: -s.speed }];
    for (const src of sources) {
      for (const da of [-0.4, 0.4]) {
        if (s.balls.length >= MAX_BALLS) return;
        const a = Math.atan2(src.vy, src.vx) + da;
        s.balls.push({ x: src.x, y: src.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: BALL_R, stuck: false, offset: 0 });
      }
    }
  }
}

/** Advances the game. paddleTargetX is where the paddle centre should go (world px). */
export function step(s, dt, paddleTargetX, launch) {
  s.events = [];
  if (s.status === 'lost' || s.status === 'cleared') return;
  const p = s.paddle;

  // La pala sigue al objetivo rápido pero no al instante (máx. 2400 px/s).
  const want = clamp(paddleTargetX - p.w / 2, 0, s.w - p.w);
  const maxMove = 2400 * dt;
  p.x += clamp(want - p.x, -maxMove, maxMove);
  if (p.wideTimer > 0) {
    p.wideTimer -= dt;
    if (p.wideTimer <= 0) {
      const cx = p.x + p.w / 2;
      p.w = PADDLE_W;
      p.x = clamp(cx - p.w / 2, 0, s.w - p.w);
    }
  }

  for (const b of s.balls) {
    if (b.stuck) {
      b.x = p.x + p.w / 2 + b.offset;
      b.y = p.y - b.r - 0.5;
      if (launch) {
        b.stuck = false;
        const a = (b.offset / (p.w / 2)) * MAX_ANGLE * 0.5 + (s.rng() - 0.5) * 0.3;
        b.vx = s.speed * Math.sin(a);
        b.vy = -s.speed * Math.cos(a);
        s.events.push({ type: 'launch', x: b.x, y: b.y });
      } else continue;
    }
    moveBall(s, b, dt);
  }
  s.balls = s.balls.filter((b) => b.y <= s.h + b.r);

  for (const d of s.drops) d.y += DROP_SPEED * dt;
  s.drops = s.drops.filter((d) => {
    if (circleRect(d.x, d.y, DROP_R, p)) {
      applyDrop(s, d.kind);
      return false;
    }
    return d.y < s.h + DROP_R;
  });

  if (s.balls.length === 0) {
    s.lives--;
    s.drops = [];
    s.events.push({ type: 'lifeLost' });
    if (s.lives <= 0) {
      s.lives = 0;
      s.status = 'lost';
      return;
    }
    s.balls.push(stuckBall(p));
  }

  if (!breakableLeft(s)) s.status = 'cleared';
  else s.status = s.balls.every((b) => b.stuck) ? 'ready' : 'playing';
}

export const DROP_RADIUS = DROP_R;
