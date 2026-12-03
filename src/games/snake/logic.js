import { angleDiff, clamp, makeRng } from '../../core/math.js';
import { botInput } from './bots.js';

export const ARENA_RADIUS = 2000;
const START_LENGTH = 20;
const MAX_SEGMENTS = 400;
const BASE_TURN = 4; // rad/s para una serpiente recién nacida
const SPEED = 180;
const BOOST_SPEED = 330;
const BOOST_COST = 8; // longitud por segundo
const BOOST_DROP_EVERY = 0.25;
const RESPAWN_TIME = 3;
const MAX_ORBS_FACTOR = 3;
const MAGNET_RANGE = 50; // px más allá del radio del cuerpo
const MAGNET_SPEED = 260;

export const COLORS = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ff9f43', '#7bed6b', '#ff7ad9', '#f4f1ff', '#38d9a9', '#ffa8a8', '#a3e635'];
const ORB_COLORS = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ff9f43', '#7bed6b', '#ff7ad9'];
export const BOT_NAMES = ['Churro', 'Fideo', 'Regaliz', 'Manguera', 'Zigzag', 'Lombriz', 'Tallarín', 'Cordón', 'Serpentina', 'Bufanda', 'Garabato', 'Espagueti'];

// Grosor: 7 px al nacer, 14 px con longitud 150 (el doble), hasta 24 px.
const GIRTH_K = 7 / Math.sqrt(130);
export const bodyRadius = (length) => Math.min(24, 7 + GIRTH_K * Math.sqrt(Math.max(0, length - START_LENGTH)));
/** Distance between body segments: proportional to girth so the tube looks continuous. */
export const segmentSpacing = (length) => bodyRadius(length) * 0.5;
/** How long the body is on screen, in px: 150 at birth, 600 at length 150. */
export const bodyLengthPx = (length) => 150 + 450 * Math.pow(Math.max(0, length - START_LENGTH) / 130, 0.8);
/** Big snakes are less agile. */
export const turnRate = (length) => BASE_TURN * Math.sqrt(7 / bodyRadius(length));
const segmentCount = (length) => clamp(Math.round(bodyLengthPx(length) / segmentSpacing(length)), 2, MAX_SEGMENTS);

function makeSnake(id, x, y, angle, length, color, name, isBot) {
  const n = segmentCount(length);
  const sp = segmentSpacing(length);
  const segments = [];
  for (let i = 0; i < n; i++) segments.push({ x: x - Math.cos(angle) * sp * i, y: y - Math.sin(angle) * sp * i });
  return { id, segments, angle, length, alive: true, boosting: false, color, name, isBot, dropTimer: 0, deadTime: 0, kills: 0 };
}

function randomPointInArena(rng, maxR) {
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(rng()) * maxR;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

function randomOrb(rng, radius) {
  const p = randomPointInArena(rng, radius - 30);
  const value = 1 + Math.floor(rng() * 3);
  return { x: p.x, y: p.y, r: 3 + value * 1.5, value, color: ORB_COLORS[Math.floor(rng() * ORB_COLORS.length)] };
}

function spawnBot(world, id) {
  const rng = world.rng;
  const player = world.snakes[world.playerId];
  let p;
  for (let tries = 0; tries < 20; tries++) {
    p = randomPointInArena(rng, world.radius * 0.8);
    const h = player?.segments[0];
    if (!h || Math.hypot(p.x - h.x, p.y - h.y) > 600) break;
  }
  // Uno de cada cuatro bots nace grande, para que haya rivales temibles desde el principio.
  const length = id % 4 === 0 ? 150 + Math.floor(rng() * 200) : 20 + Math.floor(rng() * 70);
  return makeSnake(id, p.x, p.y, rng() * Math.PI * 2, length, COLORS[(id + 1) % COLORS.length], BOT_NAMES[(id - 1) % BOT_NAMES.length], true);
}

export function createWorld({ bots = 10, orbs = 500, seed = 1 } = {}) {
  const rng = makeRng(seed);
  const world = { radius: ARENA_RADIUS, snakes: [], orbs: [], playerId: 0, rng, minOrbs: orbs, time: 0, events: [] };
  world.snakes.push(makeSnake(0, 0, 0, 0, START_LENGTH, COLORS[0], 'Tú', false));
  for (let i = 1; i <= bots; i++) world.snakes.push(spawnBot(world, i));
  for (let i = 0; i < orbs; i++) world.orbs.push(randomOrb(rng, world.radius));
  return world;
}

/** Turns (limited), moves the head and drags the body. Returns true when a boost orb should drop. */
export function steerSnake(snake, targetAngle, boost, dt) {
  const maxTurn = turnRate(snake.length) * dt;
  snake.angle += clamp(angleDiff(targetAngle, snake.angle), -maxTurn, maxTurn);
  snake.boosting = Boolean(boost) && snake.length > START_LENGTH;
  const speed = snake.boosting ? BOOST_SPEED : SPEED;
  let drop = false;
  if (snake.boosting) {
    snake.length = Math.max(START_LENGTH, snake.length - BOOST_COST * dt);
    snake.dropTimer += dt;
    if (snake.dropTimer >= BOOST_DROP_EVERY) {
      snake.dropTimer -= BOOST_DROP_EVERY;
      drop = true;
    }
  }

  const segs = snake.segments;
  const sp = segmentSpacing(snake.length);
  segs[0].x += Math.cos(snake.angle) * speed * dt;
  segs[0].y += Math.sin(snake.angle) * speed * dt;
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1], b = segs[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    b.x = a.x + (dx / d) * sp;
    b.y = a.y + (dy / d) * sp;
  }

  // Ajustar nº de segmentos (crecer por la cola en la misma dirección).
  const want = segmentCount(snake.length);
  while (segs.length < want) {
    const last = segs[segs.length - 1], prev = segs[segs.length - 2];
    const dx = last.x - prev.x, dy = last.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    segs.push({ x: last.x + (dx / d) * sp, y: last.y + (dy / d) * sp });
  }
  if (segs.length > want) segs.length = want;
  return drop;
}

function killSnake(world, s, killer) {
  s.alive = false;
  s.deadTime = 0;
  const segs = s.segments;
  const count = Math.min(90, Math.max(4, Math.floor(segs.length * 0.8)));
  const value = Math.max(1, Math.round((s.length * 0.5) / count));
  const step = segs.length / count;
  const spread = bodyRadius(s.length) * 1.6;
  for (let i = 0; i < count; i++) {
    const seg = segs[Math.floor(i * step)];
    const jx = (world.rng() - 0.5) * spread, jy = (world.rng() - 0.5) * spread;
    world.orbs.push({ x: seg.x + jx, y: seg.y + jy, r: 3 + Math.min(value, 5) * 1.4, value, color: s.color });
  }
  const h = segs[0];
  world.events.push({ type: 'death', snakeId: s.id, killerId: killer ? killer.id : null, x: h.x, y: h.y, color: s.color, length: s.length, name: s.name });
}

export function stepWorld(world, dt, playerInput) {
  world.time += dt;
  world.events.length = 0;
  const snakes = world.snakes;

  for (const s of snakes) {
    if (!s.alive) continue;
    const input = s.id === world.playerId ? playerInput : botInput(world, s);
    if (steerSnake(s, input.angle, input.boost, dt)) {
      const tail = s.segments[s.segments.length - 1];
      world.orbs.push({ x: tail.x, y: tail.y, r: 4, value: 1, color: s.color });
    }
  }

  // Imán y comer orbes
  for (const s of snakes) {
    if (!s.alive) continue;
    const h = s.segments[0];
    const r = bodyRadius(s.length);
    const reach = r + 4;
    const pull = r + MAGNET_RANGE;
    const move = MAGNET_SPEED * dt;
    let w = 0;
    for (let i = 0; i < world.orbs.length; i++) {
      const o = world.orbs[i];
      const dx = o.x - h.x, dy = o.y - h.y;
      const d2 = dx * dx + dy * dy;
      const rr = reach + o.r;
      if (d2 < rr * rr) {
        s.length += o.value;
        world.events.push({ type: 'eat', snakeId: s.id, value: o.value, x: o.x, y: o.y, color: o.color });
        continue;
      }
      const pr = pull + o.r;
      if (d2 < pr * pr) {
        const d = Math.sqrt(d2);
        const k = Math.min(move, d) / d;
        o.x -= dx * k;
        o.y -= dy * k;
      }
      world.orbs[w++] = o;
    }
    world.orbs.length = w;
  }

  // Choques
  const dead = [];
  for (const a of snakes) {
    if (!a.alive) continue;
    const h = a.segments[0];
    const ra = bodyRadius(a.length);
    if (Math.hypot(h.x, h.y) > world.radius - ra) {
      dead.push([a, null]);
      continue;
    }
    outer: for (const b of snakes) {
      if (b === a || !b.alive) continue;
      const rb = bodyRadius(b.length);
      const rr = (ra + rb) * (ra + rb);
      const bh = b.segments[0];
      const maxReach = bodyLengthPx(b.length) + ra + rb + 20;
      if (Math.abs(h.x - bh.x) > maxReach || Math.abs(h.y - bh.y) > maxReach) continue;
      for (let i = 1; i < b.segments.length; i++) {
        const seg = b.segments[i];
        const dx = seg.x - h.x, dy = seg.y - h.y;
        if (dx * dx + dy * dy < rr) {
          dead.push([a, b]);
          b.kills++;
          break outer;
        }
      }
    }
  }
  for (const [s, killer] of dead) killSnake(world, s, killer);

  // Reaparecer bots y reponer orbes
  for (let i = 0; i < snakes.length; i++) {
    const s = snakes[i];
    if (s.alive || !s.isBot) continue;
    s.deadTime += dt;
    if (s.deadTime >= RESPAWN_TIME) snakes[i] = spawnBot(world, s.id);
  }
  while (world.orbs.length < world.minOrbs) world.orbs.push(randomOrb(world.rng, world.radius));
  const maxOrbs = Math.max(world.minOrbs * MAX_ORBS_FACTOR, 200);
  if (world.orbs.length > maxOrbs) world.orbs.splice(0, world.orbs.length - maxOrbs);
}

export const playerScore = (world) => Math.floor(world.snakes[world.playerId].length);
