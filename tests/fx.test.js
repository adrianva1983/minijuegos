import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParticles, createShake } from '../src/core/fx.js';
import { isMuted, setMuted } from '../src/core/audio.js';

test('particles spawn, move, fade and disappear', () => {
  const p = createParticles(() => 0.5);
  p.burst(10, 20, { count: 8, color: '#fff', speed: 100, life: 0.5, size: 3 });
  assert.equal(p.count, 8);
  p.update(0.1);
  assert.equal(p.count, 8);
  p.update(0.5);
  assert.equal(p.count, 0);
});

test('particles are capped', () => {
  const p = createParticles(Math.random, 50);
  p.burst(0, 0, { count: 80, color: '#fff' });
  assert.equal(p.count, 50);
});

test('shake decays to zero', () => {
  const s = createShake(() => 0.9);
  s.add(10);
  const o = s.offset();
  assert.ok(Math.abs(o.x) > 0);
  s.update(2);
  assert.deepEqual(s.offset(), { x: 0, y: 0 });
});

test('mute setting persists in the store', () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(isMuted(store), false);
  setMuted(true, store);
  assert.equal(isMuted(store), true);
  setMuted(false, store);
  assert.equal(isMuted(store), false);
});
