import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, steerSnake, stepWorld, playerScore, bodyRadius } from '../src/games/snake/logic.js';
import { botInput } from '../src/games/snake/bots.js';

const DT = 1 / 60;
const player = (w) => w.snakes[w.playerId];

test('eating an orb grows the snake by its value', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  const h = p.segments[0];
  w.orbs.push({ x: h.x + 6, y: h.y, r: 5, value: 3, color: '#fff' });
  stepWorld(w, DT, { angle: p.angle, boost: false });
  assert.equal(p.length, 23);
  assert.equal(w.orbs.length, 0);
  assert.equal(playerScore(w), 23);
});

test('turning is limited to 4 rad/s', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  p.angle = 0;
  steerSnake(p, Math.PI, false, 0.1);
  assert.ok(Math.abs(p.angle - 0.4) < 1e-9, `angle ${p.angle}`);
});

test('body segments stay 8 px apart while moving', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  for (let i = 0; i < 120; i++) stepWorld(w, DT, { angle: i * 0.05, boost: false });
  for (let i = 1; i < p.segments.length; i++) {
    const a = p.segments[i - 1], b = p.segments[i];
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 8) < 0.01);
  }
});

test('head touching another body kills the player and drops orbs', () => {
  const w = createWorld({ bots: 1, orbs: 0, seed: 1 });
  const p = player(w);
  const other = w.snakes.find((s) => s.id !== w.playerId);
  p.segments = p.segments.map((_, i) => ({ x: 0, y: 300 + i * 8 }));
  p.angle = -Math.PI / 2;
  // Otra serpiente cruzando en horizontal justo delante de la cabeza del jugador.
  other.segments = Array.from({ length: 40 }, (_, i) => ({ x: 160 - i * 8, y: 296 }));
  other.length = 40;
  other.angle = 0;
  stepWorld(w, DT, { angle: p.angle, boost: false });
  assert.equal(p.alive, false);
  assert.ok(w.orbs.length > 0);
});

test('leaving the arena kills the snake', () => {
  const w = createWorld({ bots: 0, orbs: 0, seed: 1 });
  const p = player(w);
  p.segments = p.segments.map((_, i) => ({ x: w.radius - 2 - i * 8, y: 0 }));
  p.angle = 0;
  stepWorld(w, DT, { angle: 0, boost: false });
  assert.equal(p.alive, false);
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

test('bodyRadius grows with length and caps', () => {
  assert.equal(bodyRadius(0), 6);
  assert.equal(bodyRadius(400), 16);
  assert.equal(bodyRadius(4000), 16);
});

test('same seed gives the same world', () => {
  const a = createWorld({ bots: 5, orbs: 50, seed: 9 });
  const b = createWorld({ bots: 5, orbs: 50, seed: 9 });
  const pick = (w) => ({ s: w.snakes.map((s) => s.segments[0]), o: w.orbs });
  assert.deepEqual(pick(a), pick(b));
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
