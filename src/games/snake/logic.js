import { angleDiff, clamp, makeRng } from '../../core/math.js';
import { botInput } from './bots.js';

export const ARENA_RADIUS = 2000;
export const SPACING = 8;
const START_LENGTH = 20;
const MAX_SEGMENTS = 600;
const TURN_RATE = 4; // rad/s
const SPEED = 180;
const BOOST_SPEED = 330;
const BOOST_COST = 8; // longitud por segundo
const BOOST_DROP_EVERY = 0.25;
const RESPAWN_TIME = 3;
const MAX_ORBS_FACTOR = 3;

export const COLORS = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ff9f43', '#7bed6b', '#ff7ad9', '#f4f1ff', '#38d9a9', '#ffa8a8', '#a3e635'];
const ORB_COLORS = ['#ffcf3f', '#4be3c1', '#ff5c7a', '#b18cff', '#5cb8ff', '#ff9f43', '#7bed6b', '#ff7ad9'];
export const BOT_NAMES = ['Churro', 'Fideo', 'Regaliz', 'Manguera', 'Zigzag', 'Lombriz', 'Tallarín', 'Cordón', 'Serpentina', 'Bufanda', 'Garabato', 'Espagueti'];

export const bodyRadius = (length) => 6 + Math.min(length, 400) / 40;
const segmentCount = (length) => clamp(Math.round(length), 2, MAX_SEGMENTS);

function makeSnake(id, x, y, angle, length, color, name, isBot) {
  const n = segmentCount(length);
  const segments = [];
  for (let i = 0; i < n; i++) segments.push({ x: x - Math.cos(angle) * SPACING * i, y: y - Math.sin(angle) * SPACING * i });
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
    if (!h || Math.hypot(p.x - h.x, p.y - h.y) > 500) break;
  }
  const length = 20 + Math.floor(rng() * 60);
  return makeSnake(id, p.x, p.y, rng() * Math.PI * 2, length, COLORS[(id + 1) % COLORS.length], BOT_NAMES[(id - 1) % BOT_NAMES.length], true);
}

export function createWorld({ bots = 10, orbs = 500, seed = 1 } = {}) {
  const rng = makeRng(seed);
  const world = { radius: ARENA_RADIUS, snakes: [], orbs: [], playerId: 0, rng, minOrbs: orbs, time: 0 };
  world.snakes.push(makeSnake(0, 0, 0, 0, START_LENGTH, COLORS[0], 'Tú', false));
  for (let i = 1; i <= bots; i++) world.snakes.push(spawnBot(world, i));
  for (let i = 0; i < orbs; i++) world.orbs.push(randomOrb(rng, world.radius));
  return world;
}

/** Turns (limited), moves the head and drags the body. Returns true when a boost orb should drop. */
export function steerSnake(snake, targetAngle, boost, dt) {
  const maxTurn = TURN_RATE * dt;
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
  segs[0].x += Math.cos(snake.angle) * speed * dt;
  segs[0].y += Math.sin(snake.angle) * speed * dt;
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1], b = segs[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    b.x = a.x + (dx / d) * SPACING;
    b.y = a.y + (dy / d) * SPACING;
  }

  // Ajustar nº de segmentos a la longitud (crecer por la cola en la misma dirección).
  const want = segmentCount(snake.length);
  while (segs.length < want) {
    const last = segs[segs.length - 1], prev = segs[segs.length - 2];
    const dx = last.x - prev.x, dy = last.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    segs.push({ x: last.x + (dx / d) * SPACING, y: last.y + (dy / d) * SPACING });
  }
  if (segs.length > want) segs.length = want;
  return drop;
}

function killSnake(world, s) {
  s.alive = false;
  s.deadTime = 0;
  const segs = s.segments;
  const count = Math.min(80, Math.max(3, Math.floor(segs.length / 2)));
  const value = Math.max(1, Math.round((s.length * 0.5) / count));
  const step = segs.length / count;
  for (let i = 0; i < count; i++) {
    const seg = segs[Math.floor(i * step)];
    const jx = (world.rng() - 0.5) * 16, jy = (world.rng() - 0.5) * 16;
    world.orbs.push({ x: seg.x + jx, y: seg.y + jy, r: 3 + Math.min(value, 4) * 1.5, value, color: s.color });
  }
}

export function stepWorld(world, dt, playerInput) {
  world.time += dt;
  const snakes = world.snakes;

  for (const s of snakes) {
    if (!s.alive) continue;
    const input = s.id === world.playerId ? playerInput : botInput(world, s);
    if (steerSnake(s, input.angle, input.boost, dt)) {
      const tail = s.segments[s.segments.length - 1];
      world.orbs.push({ x: tail.x, y: tail.y, r: 4, value: 1, color: s.color });
    }
  }

  // Comer orbes
  for (const s of snakes) {
    if (!s.alive) continue;
    const h = s.segments[0];
    const reach = bodyRadius(s.length) + 4;
    let w = 0;
    for (let i = 0; i < world.orbs.length; i++) {
      const o = world.orbs[i];
      const dx = o.x - h.x, dy = o.y - h.y;
      const rr = reach + o.r;
      if (dx * dx + dy * dy < rr * rr) s.length += o.value;
      else world.orbs[w++] = o;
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
      dead.push(a);
      continue;
    }
    outer: for (const b of snakes) {
      if (b === a || !b.alive) continue;
      const rb = bodyRadius(b.length);
      const rr = (ra + rb) * (ra + rb);
      // Descarte rápido: si la cabeza está lejísimos de la cabeza de b, no puede tocar su cuerpo.
      const bh = b.segments[0];
      const maxReach = b.segments.length * SPACING + ra + rb;
      if (Math.abs(h.x - bh.x) > maxReach || Math.abs(h.y - bh.y) > maxReach) continue;
      for (let i = 1; i < b.segments.length; i++) {
        const seg = b.segments[i];
        const dx = seg.x - h.x, dy = seg.y - h.y;
        if (dx * dx + dy * dy < rr) {
          dead.push(a);
          b.kills++;
          break outer;
        }
      }
    }
  }
  for (const s of dead) killSnake(world, s);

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
