import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, score, GROUND } from '../src/games/runner/logic.js';

const DT = 1 / 60;
const fly = (s) => { s.player.y = -1000; s.player.vy = 0; }; // fuera del alcance de obstáculos

test('jumping from the ground', () => {
  const s = createRun(1);
  s.obstacles = [];
  step(s, DT, true);
  assert.ok(s.player.vy < 0);
  assert.equal(s.player.jumps, 1);
});

test('double jump allowed, triple not, landing resets', () => {
  const s = createRun(1);
  s.obstacles = [];
  s.spawnCooldown = Infinity;
  step(s, DT, true);
  step(s, DT, false);
  step(s, DT, true);
  assert.equal(s.player.jumps, 2);
  step(s, DT, false);
  const vy = s.player.vy;
  step(s, DT, true);
  assert.equal(s.player.jumps, 2);
  assert.ok(s.player.vy > vy);
  for (let i = 0; i < 200; i++) step(s, DT, false);
  assert.equal(s.player.jumps, 0);
  assert.equal(s.player.y + s.player.h, GROUND);
});

test('hitting a block ends the run', () => {
  const s = createRun(1);
  s.obstacles = [{ x: s.player.x + 10, y: GROUND - 40, w: 30, h: 40, kind: 'block' }];
  step(s, DT, false);
  assert.equal(s.alive, false);
  const d = s.distance;
  step(s, DT, false);
  assert.equal(s.distance, d);
});

test('speed ramps up by 8 px/s per second', () => {
  const s = createRun(1);
  for (let i = 0; i < 600; i++) { fly(s); step(s, DT, false); }
  assert.ok(Math.abs(s.speed - 340) < 1, `speed ${s.speed}`);
  assert.ok(score(s) > 0);
});

test('obstacles are never closer than speed*0.6 and are deterministic', () => {
  const a = createRun(5), b = createRun(5);
  let seen = 0;
  for (let i = 0; i < 3000; i++) {
    fly(a); fly(b);
    step(a, DT, false); step(b, DT, false);
    const obs = [...a.obstacles].sort((p, q) => p.x - q.x);
    for (let k = 1; k < obs.length; k++) {
      assert.ok(obs[k].x - (obs[k - 1].x + obs[k - 1].w) >= a.speed * 0.6 - 1e-6);
    }
    seen = Math.max(seen, obs.length);
  }
  assert.ok(seen >= 2);
  assert.deepEqual(a.obstacles, b.obstacles);
});

test('coins are collected, counted and worth 10 points each', () => {
  const s = createRun(1);
  s.obstacles = [];
  s.spawnCooldown = Infinity;
  const p = s.player;
  s.coins = [{ x: p.x + 10, y: p.y + 10, r: 9 }, { x: 600, y: 100, r: 9 }];
  step(s, DT, false);
  assert.equal(s.coinCount, 1);
  assert.equal(s.coins.length, 1);
  assert.ok(s.events.some((e) => e.type === 'coin'));
  assert.equal(score(s), Math.floor(s.distance) + 10);
});

test('coins scroll with the world and spawn alongside obstacles', () => {
  const s = createRun(4);
  let maxCoins = 0;
  for (let i = 0; i < 1200; i++) {
    fly(s);
    const before = s.coins.map((c) => c.x);
    step(s, DT, false);
    if (before.length && s.coins.length === before.length) assert.ok(s.coins[0].x < before[0]);
    maxCoins = Math.max(maxCoins, s.coins.length);
  }
  assert.ok(maxCoins >= 3);
});

test('jump, double jump and landing emit events', () => {
  const s = createRun(1);
  s.obstacles = [];
  s.spawnCooldown = Infinity;
  step(s, DT, true);
  assert.ok(s.events.some((e) => e.type === 'jump'));
  step(s, DT, true);
  assert.ok(s.events.some((e) => e.type === 'doubleJump'));
  let landed = false;
  for (let i = 0; i < 200 && !landed; i++) {
    step(s, DT, false);
    landed = s.events.some((e) => e.type === 'land');
  }
  assert.ok(landed);
});

test('crashing emits a crash event', () => {
  const s = createRun(1);
  s.obstacles = [{ x: s.player.x + 10, y: GROUND - 40, w: 30, h: 40, kind: 'block' }];
  step(s, DT, false);
  assert.ok(s.events.some((e) => e.type === 'crash'));
});
