import { clamp, circleRect, makeRng } from '../../core/math.js';
import { LEVELS, BRICK_COLORS } from './levels.js';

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
      const hp = Number(ch);
      if (!hp) return;
      bricks.push({ x: margin + c * (w + gap), y: top + r * (h + gap), w, h, hp, maxHp: hp, color: BRICK_COLORS[hp] });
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
    speed: BASE_SPEED * Math.pow(1.05, levelIndex),
    status: 'ready',
    rng: makeRng(seed + levelIndex * 101),
    seed,
  };
}

export function nextLevel(s) {
  const n = createGame(s.level + 1, s.seed);
  n.score = s.score;
  n.lives = s.lives;
  return n;
}

function bounceOffPaddle(s, b) {
  const p = s.paddle;
  const rel = clamp((b.x - (p.x + p.w / 2)) / (p.w / 2), -1, 1);
  const a = rel * MAX_ANGLE;
  b.vx = s.speed * Math.sin(a);
  b.vy = -s.speed * Math.cos(a);
  b.y = p.y - b.r - 0.01;
}

function hitBrick(s, b, prevX) {
  for (let i = 0; i < s.bricks.length; i++) {
    const br = s.bricks[i];
    if (!circleRect(b.x, b.y, b.r, br)) continue;
    // Came in from the side if the previous centre was horizontally outside the brick.
    if (prevX < br.x || prevX > br.x + br.w) b.vx = -b.vx;
    else b.vy = -b.vy;
    br.hp--;
    if (br.hp <= 0) {
      s.bricks.splice(i, 1);
      s.score += 10 * br.maxHp;
      if (s.rng() < DROP_CHANCE) {
        const kinds = ['wide', 'multi', 'life'];
        s.drops.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, kind: kinds[Math.floor(s.rng() * kinds.length)] });
      }
    } else {
      br.color = BRICK_COLORS[br.hp];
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
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > s.w - b.r) { b.x = s.w - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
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
  if (s.status === 'lost' || s.status === 'cleared') return;
  if (s.bricks.length === 0) {
    s.status = 'cleared';
    return;
  }
  const p = s.paddle;

  // Paddle follows target quickly but not instantly (max 2400 px/s).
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
    if (s.lives <= 0) {
      s.lives = 0;
      s.status = 'lost';
      return;
    }
    s.balls.push(stuckBall(p));
  }

  if (s.bricks.length === 0) s.status = 'cleared';
  else s.status = s.balls.every((b) => b.stuck) ? 'ready' : 'playing';
}

export const DROP_RADIUS = DROP_R;
