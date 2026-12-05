import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, KART_R, KART_NAMES } from '../src/games/kart/logic.js';
import {
  makeCode, normalizeCode, CODE_RE, packKart, unpackKart, pushSnapshot, sampleBuffer, freeSlot, raceNames, applySnapshot, PROTO, roomVersionError,
} from '../src/games/kart/net.js';

const GAS = { steer: 0, throttle: 1, useItem: false };
const run = (race, inputs, secs) => { for (let i = 0; i < secs * 60; i++) stepRace(race, inputs, 1 / 60); };

test('room codes are 4 capital letters without vowels', () => {
  let n = 0;
  const rng = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 50; i++) {
    const c = makeCode(rng);
    assert.match(c, CODE_RE);
    assert.doesNotMatch(c, /[AEIOU]/);
  }
  assert.equal(normalizeCode(' bc-dg9x '), 'BCDG');
  assert.equal(normalizeCode(null), '');
});

test('a kart survives the trip through the network', () => {
  const race = createRace({ seed: 3 });
  const k = race.karts[2];
  Object.assign(k, { x: 123.456, y: -78.9, angle: 1.2345, speed: 210.7, steer: -0.6, drift: 0.8, driftDir: -1, boost: 0.4, spin: 0, offroad: true, lapsDone: 1, progress: 700, coins: 3 });
  race.time = 12.3456;
  const back = unpackKart(packKart(k, race, 4));
  assert.equal(back.race, 4);
  assert.ok(Math.abs(back.t - 12.346) < 1e-9);
  assert.ok(Math.abs(back.x - 123.5) < 0.06 && Math.abs(back.y + 78.9) < 0.06);
  assert.ok(Math.abs(back.angle - 1.2345) < 0.001);
  assert.equal(back.offroad, true);
  assert.equal(back.driftDir, -1);
  assert.equal(back.lapsDone, 1);
  assert.equal(back.finishTime, -1);
  assert.equal(back.coins, 3);
  k.finished = true;
  k.finishTime = 95.25;
  assert.equal(unpackKart(packKart(k, race, 4)).finishTime, 95.25);
});

test('bad packets are ignored', () => {
  assert.equal(unpackKart(null), null);
  assert.equal(unpackKart([1, 2, 3]), null);
  assert.equal(unpackKart(Array(16).fill('x')), null);
});

test('remote karts are drawn between two snapshots, and a little ahead of the last one', () => {
  const buf = [];
  const snap = (t, x, angle) => ({ t, x, y: 0, angle, speed: 100, steer: 0, drift: 0, driftDir: 0, boost: 0, spin: 0, offroad: false, lapsDone: 0, progress: 0, finishTime: -1, coins: 0, race: 1 });
  pushSnapshot(buf, snap(1, 0, 3.1));
  pushSnapshot(buf, snap(1.1, 10, -3.1));
  pushSnapshot(buf, snap(1.05, 99, 0)); // llega tarde y desordenado: se descarta
  assert.equal(buf.length, 2);
  const mid = sampleBuffer(buf, 1.05);
  assert.ok(Math.abs(mid.x - 5) < 1e-9);
  // El ángulo pasa por el camino corto (cruza ±π), no da la vuelta entera.
  assert.ok(Math.abs(Math.abs(mid.angle) - Math.PI) < 0.01);
  const ahead = sampleBuffer(buf, 1.2);
  assert.ok(Math.abs(ahead.x - (10 + Math.cos(-3.1) * 100 * 0.1)) < 1e-6);
  const far = sampleBuffer(buf, 5);
  assert.ok(Math.abs(far.x - (10 + Math.cos(-3.1) * 100 * 0.25)) < 1e-6, 'no se adivina más de un cuarto de segundo');
  assert.equal(sampleBuffer([], 1), null);
  for (let i = 0; i < 20; i++) pushSnapshot(buf, snap(2 + i, i, 0));
  assert.ok(buf.length <= 8);
});

test('joining takes the first free slot; a full room has none', () => {
  assert.equal(freeSlot({ 0: 'a' }), 1);
  assert.equal(freeSlot({ 0: 'a', 1: 'b', 3: 'c' }), 2);
  assert.equal(freeSlot(['a', 'b', 'c', 'd', 'e', 'f']), -1);
  assert.equal(freeSlot(null), 1);
});

test('humans keep their names and the empty slots are bots', () => {
  const names = raceNames({ u1: { name: 'Ana', slot: '0' }, u2: { name: 'Leo', slot: '3' } });
  assert.deepEqual(names, ['Ana', KART_NAMES[1], KART_NAMES[2], 'Leo', KART_NAMES[4], KART_NAMES[5]]);
});

test('every device builds the same race whoever the player is', () => {
  const a = createRace({ trackIndex: 1, seed: 77, playerId: 0 });
  const b = createRace({ trackIndex: 1, seed: 77, playerId: 3 });
  assert.deepEqual(a.boxes, b.boxes);
  assert.deepEqual(a.coins, b.coins);
  assert.equal(b.karts[3].isPlayer, true);
  assert.equal(b.karts[0].isPlayer, false);
  assert.deepEqual(a.karts.map((k) => [k.x, k.y]), b.karts.map((k) => [k.x, k.y]));
});

test('remote karts are not simulated here: they only move when a snapshot arrives', () => {
  const race = createRace({ seed: 5 });
  race.remote.add(2);
  race.phase = 'race';
  const k = race.karts[2];
  const x = k.x, y = k.y;
  const inputs = Object.fromEntries(race.karts.map((q) => [q.id, GAS]));
  run(race, inputs, 1);
  assert.equal(k.x, x);
  assert.equal(k.y, y);
  assert.ok(race.karts[0].speed > 50, 'los locales sí corren');
  applySnapshot(race, k, { t: 1, x: x + 40, y, angle: k.angle, speed: 120, steer: 0.5, drift: 0, driftDir: 0, boost: 0, spin: 0.3, offroad: false, lapsDone: 0, progress: 33, finishTime: -1, coins: 2, race: 1 });
  assert.equal(k.x, x + 40);
  assert.equal(k.progress, 33);
  assert.equal(k.coins, 2);
  assert.equal(k.spin, 0.3);
});

test('a remote kart that finishes counts for the places', () => {
  const race = createRace({ seed: 5 });
  race.remote.add(4);
  const k = race.karts[4];
  applySnapshot(race, k, { t: 80, x: k.x, y: k.y, angle: 0, speed: 0, steer: 0, drift: 0, driftDir: 0, boost: 0, spin: 0, offroad: false, lapsDone: 3, progress: 9999, finishTime: 79.5, coins: 0, race: 1 });
  assert.equal(k.finished, true);
  assert.equal(k.finishTime, 79.5);
  assert.equal(k.place, 1);
  assert.equal(race.finishedCount, 1);
  applySnapshot(race, k, { t: 81, x: k.x, y: k.y, angle: 0, speed: 0, steer: 0, drift: 0, driftDir: 0, boost: 0, spin: 0, offroad: false, lapsDone: 3, progress: 9999, finishTime: 79.5, coins: 0, race: 1 });
  assert.equal(race.finishedCount, 1, 'solo cuenta una vez');
});

test('bumping into a remote kart pushes only the local one', () => {
  const race = createRace({ seed: 5 });
  race.phase = 'race';
  race.remote.add(1);
  const me = race.karts[0], other = race.karts[1];
  other.x = me.x + KART_R;
  other.y = me.y;
  const ox = other.x;
  stepRace(race, { 0: { steer: 0, throttle: 0, useItem: false } }, 1 / 60);
  assert.equal(other.x, ox);
  assert.ok(Math.hypot(other.x - me.x, other.y - me.y) >= KART_R * 2 - 0.5);
});

test('oil only spins the karts this device drives, and says which oil was hit', () => {
  const race = createRace({ seed: 5 });
  race.phase = 'race';
  race.remote.add(1);
  const me = race.karts[0], other = race.karts[1];
  const oilA = { x: other.x, y: other.y, ttl: 20, owner: 5, grace: 0, key: 'a' };
  const oilB = { x: me.x, y: me.y, ttl: 20, owner: 5, grace: 0, key: 'b' };
  race.oils.push(oilA, oilB);
  stepRace(race, {}, 1 / 60);
  assert.equal(other.spin, 0);
  assert.ok(me.spin > 0);
  assert.deepEqual(race.oils, [oilA], 'la del remoto la quita su dueño');
  const hit = race.events.find((e) => e.type === 'oilHit');
  assert.equal(hit.oil.key, 'b');
});

test('using an item says what appeared, so it can be sent to the others', () => {
  const race = createRace({ seed: 5 });
  race.phase = 'race';
  const me = race.karts[0];
  me.item = 'oil';
  stepRace(race, { 0: { steer: 0, throttle: 0, useItem: true } }, 1 / 60);
  const e = race.events.find((ev) => ev.type === 'useItem');
  assert.equal(e.item, 'oil');
  assert.equal(e.obj, race.oils[0]);
});

test('a rocket explodes on a remote kart without spinning it here', () => {
  const race = createRace({ seed: 5 });
  race.phase = 'race';
  race.remote.add(1);
  const target = race.karts[1];
  race.rockets.push({ x: target.x, y: target.y, angle: 0, idx: target.idx, owner: 0, target: 1, ttl: 5 });
  stepRace(race, {}, 1 / 60);
  assert.equal(target.spin, 0);
  assert.equal(race.rockets.length, 0);
  assert.ok(race.events.some((e) => e.type === 'boom'));
});

test('height and track position travel with the kart; old packets without them still work', () => {
  const race = createRace({ trackIndex: 9, seed: 3 });
  const k = race.karts[1];
  Object.assign(k, { z: 143.27, idx: 512 });
  const back = unpackKart(packKart(k, race, 1));
  assert.ok(Math.abs(back.z - 143.3) < 1e-9);
  assert.equal(back.idx, 512);
  const old = unpackKart(packKart(k, race, 1).slice(0, 16));
  assert.equal(old.z, null);
  assert.equal(old.idx, null);
});

test('the height is drawn between two snapshots too', () => {
  const snap = (t, z) => ({ t, x: 0, y: 0, z, idx: 5, angle: 0, speed: 0, steer: 0, drift: 0, driftDir: 0, boost: 0, spin: 0, offroad: false, lapsDone: 0, progress: 0, finishTime: -1, coins: 0, race: 1 });
  const buf = [];
  pushSnapshot(buf, snap(1, 20));
  pushSnapshot(buf, snap(1.1, 40));
  assert.ok(Math.abs(sampleBuffer(buf, 1.05).z - 30) < 1e-9);
});

test('a remote kart on the bridge stays on the bridge, and one below stays below', () => {
  const race = createRace({ trackIndex: 9, seed: 3 });
  const t = race.track;
  // Cruce del ocho: el punto de abajo y el de arriba que caen en el mismo sitio.
  let lo = -1, hi = -1;
  t.pts.forEach((p, i) => {
    if (Math.hypot(p.x - 1500, p.y - 1000) > 40) return;
    if (lo < 0 || p.h < t.pts[lo].h) lo = i;
    if (hi < 0 || p.h > t.pts[hi].h) hi = i;
  });
  assert.ok(t.pts[hi].h - t.pts[lo].h > 100);
  const k = race.karts[1];
  const at = (i, z, idx) => ({ ...unpackKart(packKart(k, race, 1)), x: t.pts[i].x, y: t.pts[i].y, z, idx });
  k.idx = lo; // venía de abajo…
  applySnapshot(race, k, at(hi, t.pts[hi].h, hi)); // …pero el paquete dice que va arriba
  assert.ok(Math.abs(k.idx - hi) < 6, `${k.idx} vs ${hi}`);
  assert.ok(Math.abs(k.z - t.pts[hi].h) < 1);
  applySnapshot(race, k, at(lo, t.pts[lo].h, lo));
  assert.ok(Math.abs(k.idx - lo) < 6, `${k.idx} vs ${lo}`);
  assert.ok(Math.abs(k.z - t.pts[lo].h) < 1);
});

test('rooms carry a protocol number: a different one cannot be joined', () => {
  assert.equal(roomVersionError({ proto: PROTO }), null);
  assert.equal(roomVersionError({ proto: PROTO + 1 }), 'update');
  assert.equal(roomVersionError({}), 'old-room');
  assert.equal(roomVersionError({ proto: PROTO - 1 }), 'old-room');
});
