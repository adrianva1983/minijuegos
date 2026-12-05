import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRace, stepRace, nearest, MAX_SPEED, ITEM_KINDS, EXTRA_ITEMS, SHIELD_TIME, MAGNET_R,
} from '../src/games/kart/logic.js';

const NONE = { steer: 0, throttle: 0, useItem: false };
const GAS = { steer: 0, throttle: 1, useItem: false };
const USE = { ...NONE, useItem: true };

function placeAt(race, kart, i, lateral = 0) {
  const t = race.track;
  const p = t.pts[i], d = t.dirs[i];
  kart.x = p.x - d.y * lateral;
  kart.y = p.y + d.x * lateral;
  kart.angle = Math.atan2(d.y, d.x);
  kart.idx = i;
}

/** Carrera ya lanzada con n karts. */
function raceWith(n, opts = {}) {
  const race = createRace({ trackIndex: 0, seed: 3, ...opts });
  race.phase = 'race';
  race.karts.length = n;
  return race;
}

test('each row of boxes: the three usual items plus a special one (classic only online)', () => {
  for (let seed = 1; seed < 30; seed++) {
    for (const items of ['all', 'classic']) {
      const race = createRace({ trackIndex: seed % 6, seed, items });
      for (let r = 0; r < race.boxes.length; r += 4) {
        const row = race.boxes.slice(r, r + 4).map((b) => b.item);
        for (const k of ITEM_KINDS) assert.ok(row.includes(k), row.join());
        const extra = row.filter((k) => !ITEM_KINDS.includes(k));
        if (items === 'classic') assert.equal(extra.length, 0, row.join());
        else assert.ok(extra.length === 1 && EXTRA_ITEMS.includes(extra[0]), row.join());
      }
    }
  }
});

test('the shield stops one hit and then is gone', () => {
  const race = raceWith(2);
  const [a, b] = race.karts;
  placeAt(race, a, 60);
  placeAt(race, b, 20);
  b.item = 'shield';
  stepRace(race, { 0: NONE, 1: USE }, 1 / 60);
  assert.ok(b.shield > SHIELD_TIME - 0.1);
  a.item = 'oil';
  stepRace(race, { 0: USE, 1: NONE }, 1 / 60);
  const oil = race.oils[0];
  b.x = oil.x; b.y = oil.y;
  stepRace(race, { 0: NONE, 1: NONE }, 1 / 60);
  assert.equal(b.spin, 0, 'el escudo lo para');
  assert.equal(b.shield, 0);
  assert.equal(race.oils.length, 0);
  assert.ok(race.events.some((e) => e.type === 'shield' && e.id === b.id));
});

test('the shield wears off by itself', () => {
  const race = raceWith(1);
  const k = race.karts[0];
  placeAt(race, k, 20);
  k.item = 'shield';
  stepRace(race, { 0: USE }, 1 / 60);
  for (let s = 0; s < SHIELD_TIME + 0.2; s += 1 / 30) stepRace(race, { 0: NONE }, 1 / 30);
  assert.equal(k.shield, 0);
});

test('triple turbo: three boosts, with a short gap between them', () => {
  const race = raceWith(1);
  const k = race.karts[0];
  placeAt(race, k, 10);
  race.boxes = []; // que no coja otra caja por el camino
  k.item = 'triple';
  k.charges = 3;
  let used = 0;
  for (let s = 0; s < 3; s += 1 / 60) {
    placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i);
    stepRace(race, { 0: { ...GAS, useItem: true } }, 1 / 60);
    used += race.events.filter((e) => e.type === 'useItem').length;
    if (s < 0.2) assert.equal(used, 1, 'no se gastan los tres de golpe');
  }
  assert.equal(used, 3);
  assert.equal(k.item, null);
});

test('picking up triple turbo gives three charges', () => {
  const race = raceWith(1);
  const k = race.karts[0];
  const box = race.boxes.find((b) => b.item === 'triple') ?? Object.assign(race.boxes[0], { item: 'triple' });
  k.x = box.x; k.y = box.y;
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.equal(k.item, 'triple');
  assert.equal(k.charges, 3);
});

test('storm spins every kart ahead of you, not the ones behind', () => {
  const race = raceWith(4);
  const [me, ahead1, ahead2, behind] = race.karts;
  placeAt(race, me, 100);
  placeAt(race, ahead1, 200);
  placeAt(race, ahead2, 300, 30);
  placeAt(race, behind, 40);
  me.progress = 100; ahead1.progress = 200; ahead2.progress = 300; behind.progress = 40;
  ahead2.shield = 5;
  me.item = 'storm';
  stepRace(race, { 0: USE, 1: NONE, 2: NONE, 3: NONE }, 1 / 60);
  assert.ok(ahead1.spin > 0);
  assert.equal(ahead2.spin, 0, 'con escudo no le pasa nada');
  assert.equal(ahead2.shield, 0);
  assert.equal(behind.spin, 0);
  assert.equal(me.spin, 0);
});

test('the magnet pulls in coins from around you', () => {
  const race = raceWith(1);
  const k = race.karts[0];
  const coin = race.coins[0];
  // Moneda a un lado, fuera del alcance normal pero dentro del imán
  k.x = coin.x + MAGNET_R * 0.7; k.y = coin.y;
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.equal(coin.active, true, 'sin imán no la coge');
  k.item = 'magnet';
  stepRace(race, { 0: USE }, 1 / 60);
  k.x = coin.x + MAGNET_R * 0.7; k.y = coin.y;
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.equal(coin.active, false);
  assert.ok(k.coins >= 1, "y las de su grupo, si están cerca");
});

test('with the magnet you go faster in the slipstream of the kart ahead', () => {
  const top = (magnet) => {
    const race = raceWith(2);
    const [k, front] = race.karts;
    let best = 0;
    for (let s = 0; s < 3; s += 1 / 60) {
      placeAt(race, k, 40);
      placeAt(race, front, 52);
      k.magnet = magnet ? 5 : 0;
      front.speed = 0;
      stepRace(race, { 0: GAS, 1: NONE }, 1 / 60);
      best = Math.max(best, k.speed);
    }
    return best;
  };
  assert.ok(top(true) > top(false) + MAX_SPEED * 0.05, `${top(true)} vs ${top(false)}`);
});
