import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRAILS, normalizeOwned, migrateOwned, buy, trailColor } from '../src/games/kart/shop.js';
import { KART_TYPES } from '../src/games/kart/logic.js';

test('what is free is always owned and junk in storage is ignored', () => {
  const o = normalizeOwned({ types: ['heavy', 'nope', 7], trails: ['fire', 'x'] }, KART_TYPES);
  assert.deepEqual(o.types.sort(), ['classic', 'heavy']);
  assert.deepEqual(o.trails.sort(), ['fire', 'none']);
  assert.deepEqual(normalizeOwned(null, KART_TYPES), { types: ['classic'], trails: ['none'] });
});

test('players who had already gathered the coins keep their karts without paying', () => {
  assert.deepEqual(migrateOwned(0, KART_TYPES).types, ['classic']);
  assert.deepEqual(migrateOwned(100, KART_TYPES).types, ['classic', 'light']);
  assert.deepEqual(migrateOwned(435, KART_TYPES).types, ['classic', 'light', 'heavy']);
});

test('buying spends the coins and adds the item', () => {
  const o = normalizeOwned(null, KART_TYPES);
  const r = buy('trail', 'fire', 100, o, KART_TYPES);
  assert.ok(r.ok);
  assert.equal(r.bank, 100 - TRAILS.fire.price);
  assert.ok(r.owned.trails.includes('fire'));
  assert.ok(!o.trails.includes('fire'), 'no toca el original');
  const k = buy('type', 'light', 150, r.owned, KART_TYPES);
  assert.ok(k.ok && k.bank === 150 - KART_TYPES.light.price && k.owned.types.includes('light'));
});

test('you cannot buy what you cannot afford, own already or that does not exist', () => {
  const o = normalizeOwned(null, KART_TYPES);
  assert.equal(buy('trail', 'rainbow', TRAILS.rainbow.price - 1, o, KART_TYPES).ok, false);
  const r = buy('trail', 'ice', 500, o, KART_TYPES);
  assert.equal(buy('trail', 'ice', 500, r.owned, KART_TYPES).ok, false, 'no se paga dos veces');
  assert.equal(buy('trail', 'nope', 999, o, KART_TYPES).ok, false);
  assert.equal(buy('type', 'nope', 999, o, KART_TYPES).ok, false);
});

test('every trail paints valid colours and "none" paints nothing', () => {
  assert.equal(trailColor('none', 0), null);
  assert.equal(trailColor('???', 0), null);
  for (const id of Object.keys(TRAILS).filter((i) => i !== 'none')) {
    for (const r of [0, 0.5, 0.999, 1]) assert.match(trailColor(id, 1.5, r), /^(#|hsl)/, id);
  }
  assert.notEqual(trailColor('rainbow', 0), trailColor('rainbow', 0.5), 'el arcoíris cambia con el tiempo');
});
