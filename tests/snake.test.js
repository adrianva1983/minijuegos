import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld, steerSnake, stepWorld, playerScore, bodyRadius, segmentSpacing, bodyLengthPx, turnRate,
} from '../src/games/snake/logic.js';
import { botInput } from '../src/games/snake/bots.js';

const DT = 1 / 60;
const player = (w) => w.snakes[w.playerId];

test('eating an orb grows the snake by its value and emits an eat event', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  const h = p.segments[0];
  w.orbs.push({ x: h.x + 6, y: h.y, r: 5, value: 3, color: '#fff' });
  stepWorld(w, DT, { angle: p.angle, boost: false });
  assert.equal(p.length, 23);
  assert.equal(w.orbs.length, 0);
  assert.equal(playerScore(w), 23);
  assert.ok(w.events.some((e) => e.type === 'eat' && e.snakeId === p.id && e.value === 3));
});

test('nearby orbs are pulled toward the head', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  const h = p.segments[0];
  const orb = { x: h.x, y: h.y + 45, r: 4, value: 1, color: '#fff' };
  w.orbs.push(orb);
  const before = Math.hypot(orb.x - h.x, orb.y - h.y);
  stepWorld(w, DT, { angle: p.angle, boost: false });
  const nh = p.segments[0];
  assert.ok(Math.hypot(orb.x - nh.x, orb.y - nh.y) < before - 2);
});

test('the snake gets visibly fatter as it grows', () => {
  assert.equal(bodyRadius(20), 7);
  assert.ok(Math.abs(bodyRadius(150) - 14) < 0.2, `r150 ${bodyRadius(150)}`);
  assert.ok(bodyRadius(600) > bodyRadius(150) * 1.4);
  assert.equal(bodyRadius(100000), 24);
  assert.equal(bodyRadius(5), 7);
});

test('body length on screen grows with length', () => {
  assert.equal(bodyLengthPx(20), 150);
  assert.ok(Math.abs(bodyLengthPx(150) - 600) < 1);
  assert.ok(bodyLengthPx(1000) > 2000);
});

test('big snakes turn slower', () => {
  assert.equal(turnRate(20), 4);
  assert.ok(turnRate(600) < 3);
  assert.ok(turnRate(600) > 1.5);
});

test('turning is limited to 4 rad/s for a small snake', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  p.angle = 0;
  steerSnake(p, Math.PI, false, 0.1);
  assert.ok(Math.abs(p.angle - 0.4) < 1e-9, `angle ${p.angle}`);
});

test('body segments keep the spacing that matches the girth', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  p.length = 200;
  for (let i = 0; i < 180; i++) stepWorld(w, DT, { angle: i * 0.05, boost: false });
  const sp = segmentSpacing(p.length);
  assert.equal(p.segments.length, Math.round(bodyLengthPx(p.length) / sp));
  for (let i = 1; i < p.segments.length; i++) {
    const a = p.segments[i - 1], b = p.segments[i];
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - sp) < 0.01);
  }
});

test('head touching another body kills the player, drops orbs and credits the killer', () => {
  const w = createWorld({ bots: 1, orbs: 0, seed: 1 });
  const p = player(w);
  const other = w.snakes.find((s) => s.id !== w.playerId);
  p.segments = p.segments.map((_, i) => ({ x: 0, y: 300 + i * 3.5 }));
  p.angle = -Math.PI / 2;
  other.segments = Array.from({ length: 60 }, (_, i) => ({ x: 160 - i * 5, y: 296 }));
  other.length = 40;
  other.angle = 0;
  stepWorld(w, DT, { angle: p.angle, boost: false });
  assert.equal(p.alive, false);
  assert.ok(w.orbs.length > 0);
  const death = w.events.find((e) => e.type === 'death');
  assert.equal(death.snakeId, p.id);
  assert.equal(death.killerId, other.id);
  assert.equal(other.kills, 1);
});

test('leaving the arena kills the snake (no killer)', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  p.segments = p.segments.map((_, i) => ({ x: w.radius - 2 - i * 3.5, y: 0 }));
  p.angle = 0;
  stepWorld(w, DT, { angle: 0, boost: false });
  assert.equal(p.alive, false);
  assert.equal(w.events.find((e) => e.type === 'death').killerId, null);
});

test('boost needs length > 20 and costs 8 per second', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  const x0 = p.segments[0].x;
  steerSnake(p, p.angle, true, 0.1);
  assert.ok(Math.abs(p.segments[0].x - x0 - 18) < 1e-6); // 180 px/s, sin turbo
  p.length = 100;
  for (let i = 0; i < 60; i++) steerSnake(p, p.angle, true, DT);
  assert.ok(Math.abs(p.length - 92) < 0.01, `length ${p.length}`);
});

test('events are cleared at the start of every step', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  w.events.push({ type: 'eat' });
  stepWorld(w, DT, { angle: 0, boost: false });
  assert.equal(w.events.length, 0);
});

test('same seed gives the same world, and some bots start big', () => {
  const a = createWorld({ bots: 10, orbs: 50, seed: 9 });
  const b = createWorld({ bots: 10, orbs: 50, seed: 9 });
  const pick = (w) => ({ s: w.snakes.map((s) => s.segments[0]), o: w.orbs });
  assert.deepEqual(pick(a), pick(b));
  assert.ok(a.snakes.some((s) => s.length >= 150));
});

test('bots flee from a much bigger snake head nearby', () => {
  const w = createWorld({ bots: 2, orbs: 0, seed: 2 });
  const [, bot, big] = w.snakes;
  bot.length = 30;
  bot.segments = bot.segments.map((_, i) => ({ x: 0 - i * 4, y: 0 }));
  bot.angle = 0;
  big.length = 400;
  big.segments = big.segments.map((_, i) => ({ x: 150, y: 600 + i * 6 }));
  big.angle = -Math.PI / 2;
  big.segments[0] = { x: 150, y: 40 };
  const inp = botInput(w, bot);
  // Huye: la dirección elegida se aleja de la cabeza grande (que está delante-abajo a la derecha).
  const away = Math.atan2(0 - 40, 0 - 150);
  const diff = Math.abs(Math.atan2(Math.sin(inp.angle - away), Math.cos(inp.angle - away)));
  assert.ok(diff < Math.PI / 2, `diff ${diff}`);
});

test('bots always produce finite input and the world keeps running', () => {
  const w = createWorld({ bots: 10, orbs: 300, seed: 3 });
  for (let i = 0; i < 600; i++) {
    for (const s of w.snakes) {
      if (s.id === w.playerId || !s.alive) continue;
      const inp = botInput(w, s);
      assert.ok(Number.isFinite(inp.angle));
      assert.equal(typeof inp.boost, 'boolean');
    }
    stepWorld(w, DT, { angle: 0, boost: false });
  }
  assert.ok(w.orbs.length >= 300);
  for (const s of w.snakes) for (const seg of s.segments) assert.ok(Number.isFinite(seg.x) && Number.isFinite(seg.y));
});
