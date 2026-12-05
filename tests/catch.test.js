import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, pace, fruitPoints, W, H, BASKET_Y, LIVES, MAX_LIVES } from '../src/games/catch/logic.js';

const drop = (g, kind, x = W / 2) => {
  g.items.push({ kind, emoji: '?', x, y: BASKET_Y - 60, vy: 300, spin: 0, r: 18 });
  g.spawnIn = 99; // que no caiga nada más
};
const run = (g, s, ctl = {}) => { for (let t = 0; t < s; t += 1 / 60) step(g, 1 / 60, ctl); };

test('catching a fruit scores and builds a streak', () => {
  const g = createGame(1);
  drop(g, 'fruit');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.score, 10);
  assert.equal(g.combo, 1);
  assert.equal(g.lives, LIVES);
  assert.equal(g.items.length, 0);
});

test('a missed fruit costs a life and the streak', () => {
  const g = createGame(1);
  g.combo = 4;
  drop(g, 'fruit', 30);
  run(g, 1.5, { targetX: W - 50 });
  assert.equal(g.lives, LIVES - 1);
  assert.equal(g.combo, 0);
});

test('bombs hurt when caught and are harmless when they fall', () => {
  const g = createGame(1);
  drop(g, 'bomb');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.lives, LIVES - 1);
  const h = createGame(1);
  drop(h, 'bomb', 30);
  run(h, 1.5, { targetX: W - 50 });
  assert.equal(h.lives, LIVES);
});

test('hearts add a life (up to the maximum) and stars are worth 50', () => {
  const g = createGame(1);
  drop(g, 'heart');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.lives, LIVES + 1);
  g.lives = MAX_LIVES;
  drop(g, 'heart');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.lives, MAX_LIVES);
  drop(g, 'star');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.score, 50);
});

test('the game ends when the lives run out', () => {
  const g = createGame(1);
  g.lives = 1;
  drop(g, 'bomb');
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.alive, false);
  const before = g.time;
  run(g, 1);
  assert.equal(g.time, before, 'nada se mueve al acabar');
});

test('the basket stays on screen and the keys move it', () => {
  const g = createGame(1);
  g.spawnIn = 99;
  run(g, 2, { dir: -1 });
  assert.ok(g.basket.x > 0 && g.basket.x < W / 4);
  run(g, 3, { dir: 1 });
  assert.ok(g.basket.x < W && g.basket.x > W * 0.75);
});

test('it gets faster and busier over time; streaks pay more', () => {
  assert.ok(pace(120).speed > pace(0).speed);
  assert.ok(pace(120).every < pace(0).every);
  assert.ok(pace(120).bomb > pace(0).bomb);
  assert.equal(fruitPoints(1), 10);
  assert.equal(fruitPoints(5), 20);
  assert.equal(fruitPoints(12), 30);
});

test('same seed, same rain; things keep falling from above', () => {
  const a = createGame(7), b = createGame(7);
  run(a, 5);
  run(b, 5);
  assert.deepEqual(a.items.map((i) => [i.kind, Math.round(i.x)]), b.items.map((i) => [i.kind, Math.round(i.x)]));
  assert.ok(a.items.length > 0);
  for (const it of a.items) assert.ok(it.y < H + 40);
});
