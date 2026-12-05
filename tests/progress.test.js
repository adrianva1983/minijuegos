import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgress } from '../src/core/progress.js';

const memStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
};

test('dos progresos con claves distintas no se pisan', () => {
  const st = memStore();
  const a = createProgress('mj:a');
  const b = createProgress('mj:b');
  a.record(0, 3, 500, st);
  b.record(0, 1, 50, st);
  assert.deepEqual(a.load(st)[0], { stars: 3, best: 500 });
  assert.deepEqual(b.load(st)[0], { stars: 1, best: 50 });
  assert.deepEqual([...st._m.keys()].sort(), ['mj:a', 'mj:b']);
});

test('el progreso solo mejora y cuenta las estrellas', () => {
  const st = memStore();
  const p = createProgress('mj:x');
  assert.equal(p.record(0, 2, 300, st).newBest, true);
  assert.equal(p.record(0, 1, 100, st).newBest, false);
  p.record(1, 3, 10, st);
  assert.deepEqual(p.load(st)[0], { stars: 2, best: 300 });
  assert.equal(p.totalStars(p.load(st)), 5);
  assert.equal(p.isUnlocked(2, p.load(st), 5), true);
  assert.equal(p.isUnlocked(2, p.load(st), 6), false);
  assert.equal(p.isUnlocked(3, p.load(st)), false);
});
