import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, nextLevel } from '../src/games/bricks/logic.js';

const empty = (s) => { s.bricks = []; return s; };
const keepOne = (s) => { s.bricks = [{ x: 0, y: 0, w: 1, h: 1, hp: 1, maxHp: 1, color: '#fff' }]; return s; };

test('stuck ball waits for launch', () => {
  const s = createGame(0, 1);
  const b = s.balls[0];
  const y = b.y;
  step(s, 0.05, s.paddle.x + s.paddle.w / 2, false);
  assert.equal(b.stuck, true);
  assert.equal(b.y, y);
  step(s, 0.02, s.paddle.x + s.paddle.w / 2, true);
  assert.equal(b.stuck, false);
  assert.ok(b.vy < 0);
});

test('ball bounces off left wall', () => {
  const s = keepOne(createGame(0, 1));
  const b = s.balls[0];
  Object.assign(b, { stuck: false, x: 10, y: 300, vx: -300, vy: 0 });
  step(s, 0.05, 180, false);
  assert.ok(b.vx > 0);
  assert.ok(b.x >= b.r);
});

test('hitting a 1hp brick removes it and scores 10', () => {
  const s = createGame(0, 1);
  s.bricks = [{ x: 150, y: 200, w: 60, h: 20, hp: 1, maxHp: 1, color: '#f00' }, { x: 0, y: 0, w: 1, h: 1, hp: 1, maxHp: 1, color: '#fff' }];
  const b = s.balls[0];
  Object.assign(b, { stuck: false, x: 180, y: 240, vx: 0, vy: -300 });
  step(s, 0.05, 180, false);
  assert.equal(s.bricks.length, 1);
  assert.equal(s.score, 10);
  assert.ok(b.vy > 0);
});

test('no tunnelling: a very fast ball still hits a brick row', () => {
  const s = createGame(0, 1);
  s.bricks = [];
  for (let i = 0; i < 6; i++) s.bricks.push({ x: i * 60, y: 200, w: 60, h: 10, hp: 1, maxHp: 1, color: '#f00' });
  const b = s.balls[0];
  Object.assign(b, { stuck: false, x: 175, y: 300, vx: 0, vy: -3000 });
  step(s, 0.05, 180, false);
  assert.equal(s.bricks.length, 5);
});

test('a fast ball does not pass through the paddle', () => {
  const s = keepOne(createGame(0, 1));
  const b = s.balls[0];
  const px = s.paddle.x + s.paddle.w / 2;
  Object.assign(b, { stuck: false, x: px, y: s.paddle.y - 60, vx: 0, vy: 3000 });
  step(s, 0.05, px, false);
  assert.ok(b.vy < 0);
  assert.equal(s.lives, 3);
});

test('losing the ball costs a life, then the game is lost', () => {
  const s = keepOne(createGame(0, 1));
  const b = s.balls[0];
  Object.assign(b, { stuck: false, x: 20, y: 630, vx: 0, vy: 400 });
  step(s, 0.05, 300, false);
  assert.equal(s.lives, 2);
  assert.equal(s.balls.length, 1);
  assert.equal(s.balls[0].stuck, true);
  s.lives = 1;
  Object.assign(s.balls[0], { stuck: false, x: 20, y: 630, vx: 0, vy: 400 });
  step(s, 0.05, 300, false);
  assert.equal(s.status, 'lost');
});

test('no bricks left means cleared, nextLevel keeps score and lives', () => {
  const s = empty(createGame(0, 1));
  s.score = 120; s.lives = 2;
  step(s, 0.01, 180, false);
  assert.equal(s.status, 'cleared');
  const n = nextLevel(s);
  assert.equal(n.level, 1);
  assert.equal(n.score, 120);
  assert.equal(n.lives, 2);
  assert.ok(n.bricks.length > 0);
});

test('catching a wide drop widens the paddle', () => {
  const s = keepOne(createGame(0, 1));
  const w = s.paddle.w;
  s.drops.push({ x: s.paddle.x + w / 2, y: s.paddle.y - 2, kind: 'wide' });
  step(s, 0.02, s.paddle.x + w / 2, false);
  assert.ok(s.paddle.w > w);
  assert.equal(s.drops.length, 0);
});
