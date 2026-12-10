import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp, dist2, circlesOverlap, circleRect, makeRng, angleDiff } from '../src/core/math.js';
import { getBest, saveBest } from '../src/core/storage.js';
import { clampDt } from '../src/core/loop.js';

test('clamp', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test('dist2', () => {
  assert.equal(dist2(0, 0, 3, 4), 25);
});

test('circlesOverlap', () => {
  assert.equal(circlesOverlap(0, 0, 1, 1.5, 0, 1), true);
  assert.equal(circlesOverlap(0, 0, 1, 3, 0, 1), false);
});

test('circleRect', () => {
  assert.equal(circleRect(5, 5, 1, { x: 5.5, y: 0, w: 2, h: 10 }), true);
  assert.equal(circleRect(0, 0, 1, { x: 5, y: 5, w: 2, h: 2 }), false);
});

test('makeRng is deterministic and in [0,1)', () => {
  const a = makeRng(42), b = makeRng(42);
  for (let i = 0; i < 100; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test('angleDiff wraps', () => {
  assert.ok(Math.abs(angleDiff(0.1, 2 * Math.PI - 0.1) - 0.2) < 1e-9);
  assert.ok(Math.abs(angleDiff(0, Math.PI / 2) + Math.PI / 2) < 1e-9);
});

test('clampDt', () => {
  assert.equal(clampDt(1), 0.05);
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(-1), 0);
});

function fakeStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('storage records best score', () => {
  const s = fakeStore();
  assert.equal(getBest('x', s), 0);
  assert.equal(saveBest('x', 10, s), true);
  assert.equal(saveBest('x', 5, s), false);
  assert.equal(getBest('x', s), 10);
});

test('storage survives a throwing store', () => {
  const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(getBest('x', bad), 0);
  assert.equal(saveBest('x', 1, bad), false);
});

import { onScore, allBests } from '../src/core/storage.js';

test('saveBest notifies score listeners on every call', () => {
  const s = fakeStore();
  const got = [];
  const off = onScore((id, score) => got.push([id, score]));
  saveBest('snake', 12.9, s);
  saveBest('snake', 3, s); // no es récord, pero también avisa
  off();
  saveBest('snake', 50, s);
  assert.deepEqual(got, [['snake', 12], ['snake', 3]]);
});

test('a throwing listener does not break saveBest', () => {
  const s = fakeStore();
  const off = onScore(() => { throw new Error('boom'); });
  assert.equal(saveBest('bricks', 7, s), true);
  off();
});

test('allBests returns the four games', () => {
  const s = fakeStore();
  saveBest('snake', 12, s);
  assert.deepEqual(allBests(s), { snake: 12, bricks: 0, runner: 0, memory: 0, kart: 0, kart3d: 0, catch: 0, slide: 0, tower: 0, thread: 0 });
});
