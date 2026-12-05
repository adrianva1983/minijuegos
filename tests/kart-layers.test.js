import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, nearest, sameLevel, MAX_SPEED, KART_R } from '../src/games/kart/logic.js';

// Ocho de prueba: empieza en la punta derecha; cruza por abajo (h = 0) hacia 1/4 de vuelta
// y por arriba (h = 70, con muros) hacia 3/4.
const EIGHT = {
  name: 'Ocho de prueba',
  halfWidth: 60,
  layers: true,
  walls: [[0.66, 0.84]],
  points: Array.from({ length: 16 }, (_, k) => {
    const t = Math.PI / 2 + (k / 16) * Math.PI * 2;
    return [1000 + 900 * Math.sin(t), 800 + 350 * Math.sin(2 * t), 35 + 35 * Math.cos(t)];
  }),
  theme: { kind: 'meadow' },
};

const GAS = { steer: 0, throttle: 1, useItem: false };

function solo(def, extra = {}) {
  const race = createRace({ def, seed: 3, trial: true, ...extra });
  race.phase = 'race';
  return race;
}

/** Pone el kart en el punto i, a `lateral`, mirando hacia delante, a la altura del suelo. */
function placeAt(race, k, i, lateral = 0, speed = MAX_SPEED) {
  const t = race.track, p = t.pts[i], d = t.dirs[i];
  Object.assign(k, { x: p.x - d.y * lateral, y: p.y + d.x * lateral, angle: Math.atan2(d.y, d.x), idx: i, lateral, z: p.h, speed, half: false });
}

/** Índice del cruce de abajo y del de arriba (puntos más bajos/altos cerca del centro del ocho). */
function crossings(t) {
  let lo = -1, hi = -1;
  t.pts.forEach((p, i) => {
    if (Math.hypot(p.x - 1000, p.y - 800) > 40) return;
    if (lo < 0 || p.h < t.pts[lo].h) lo = i;
    if (hi < 0 || p.h > t.pts[hi].h) hi = i;
  });
  return { lo, hi };
}

const cyc = (a, b, n) => Math.min(Math.abs(a - b), n - Math.abs(a - b));

test('the test eight really crosses itself with a 70-high bridge', () => {
  const t = solo(EIGHT).track;
  const { lo, hi } = crossings(t);
  assert.ok(cyc(lo, t.n / 4, t.n) < 8 && cyc(hi, (3 * t.n) / 4, t.n) < 8, `${lo} ${hi} of ${t.n}`);
  assert.ok(t.pts[hi].h - t.pts[lo].h > 65);
  assert.ok(t.wall[hi] && !t.wall[lo]);
});

test('driving under the bridge keeps the lower stretch and gains no lap', () => {
  const race = solo(EIGHT);
  const t = race.track, k = race.karts[0];
  const { lo } = crossings(t);
  placeAt(race, k, lo - 12);
  const laps = k.lapsDone;
  for (let s = 0; s < 1; s += 1 / 60) {
    stepRace(race, { 0: GAS }, 1 / 60);
    assert.ok(cyc(k.idx, lo, t.n) < 40, `jumped to ${k.idx}`);
    assert.ok(k.z < 30);
  }
  assert.equal(k.lapsDone, laps);
});

test('driving over the bridge keeps the upper stretch', () => {
  const race = solo(EIGHT);
  const t = race.track, k = race.karts[0];
  const { hi } = crossings(t);
  placeAt(race, k, hi - 12);
  for (let s = 0; s < 1; s += 1 / 60) {
    stepRace(race, { 0: GAS }, 1 / 60);
    assert.ok(cyc(k.idx, hi, t.n) < 40, `jumped to ${k.idx}`);
    assert.ok(k.z > 40);
  }
});

test('a full search from the middle of the crossing picks the level by height', () => {
  const t = solo(EIGHT).track;
  const { lo, hi } = crossings(t);
  assert.ok(cyc(nearest(t, 1000, 800, null, 30, 0).i, lo, t.n) < 6);
  assert.ok(cyc(nearest(t, 1000, 800, null, 30, 70).i, hi, t.n) < 6);
  assert.ok(sameLevel({ z: 10 }, { z: 30 }) && !sameLevel({ z: 0 }, { z: 70 }));
});

test('two karts one above the other do not bump', () => {
  const race = solo(EIGHT, { trial: false });
  const t = race.track;
  const { lo, hi } = crossings(t);
  race.karts.forEach((k, i) => placeAt(race, k, (i * 37) % t.n, 0, 0));
  const [a, b] = race.karts;
  placeAt(race, a, lo, 0, 0);
  placeAt(race, b, hi, 0, 0);
  b.x = a.x;
  b.y = a.y;
  stepRace(race, {}, 1 / 60);
  assert.ok(!race.events.some((e) => e.type === 'bump' && [e.a, e.b].includes(a.id) && [e.a, e.b].includes(b.id)));
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < KART_R);
});

test('obstacles, boxes, coins and oil on the bridge do not touch the kart below', () => {
  const race = solo(EIGHT, { trial: false });
  const t = race.track, k = race.karts[0];
  const { lo, hi } = crossings(t);
  race.karts.forEach((q, i) => { if (i) placeAt(race, q, Math.floor(lo + t.n / 2 + i * 9) % t.n, 0, 0); });
  const top = t.pts[hi];
  race.hazards = [{ x: 1000, y: 800, z: top.h, kind: 'block', r: 16 }];
  race.boxes = [{ x: 1000, y: 800, z: top.h, item: 'turbo', active: true, timer: 0 }];
  race.coins = [{ x: 1000, y: 800, z: top.h, active: true, timer: 0 }];
  race.oils = [{ x: 1000, y: 800, z: top.h, ttl: 20, owner: 5, grace: 0 }];
  placeAt(race, k, lo - 8);
  for (let s = 0; s < 0.6; s += 1 / 60) {
    stepRace(race, { 0: GAS }, 1 / 60);
    assert.ok(!race.events.some((e) => e.id === 0 && ['crash', 'item', 'coin', 'spin', 'oilHit'].includes(e.type)), JSON.stringify(race.events));
  }
  assert.ok(race.boxes[0].active && race.coins[0].active && race.oils.length === 1);
  assert.ok(k.speed > MAX_SPEED * 0.8);
});

test('a rocket on one level does not hit a kart on the other', () => {
  const race = solo(EIGHT, { trial: false });
  const t = race.track, k = race.karts[0];
  const { lo, hi } = crossings(t);
  race.karts.forEach((q, i) => { if (i) placeAt(race, q, Math.floor(lo + t.n / 2 + i * 9) % t.n, 0, 0); });
  placeAt(race, k, lo, 0, 0);
  const d = t.dirs[hi];
  race.rockets = [{ x: k.x - d.x * 30, y: k.y - d.y * 30, z: t.pts[hi].h, angle: Math.atan2(d.y, d.x), idx: hi, owner: 3, target: 0, ttl: 5 }];
  for (let s = 0; s < 0.3; s += 1 / 60) stepRace(race, {}, 1 / 60);
  assert.equal(k.spin, 0);
});

test('on a stretch with walls the kart never leaves the road', () => {
  const race = solo(EIGHT);
  const t = race.track, k = race.karts[0];
  const { hi } = crossings(t);
  for (const steer of [1, -1]) {
    placeAt(race, k, hi - 15);
    for (let s = 0; s < 0.8; s += 1 / 60) {
      stepRace(race, { 0: { steer, throttle: 1 } }, 1 / 60);
      if (t.wall[k.idx]) assert.ok(Math.abs(k.lateral) <= t.halfWidth, `lateral ${k.lateral.toFixed(1)}`);
    }
  }
});

// Óvalo con una rampa en la recta de abajo.
const OVAL = (extra = {}) => ({
  name: 'Óvalo de prueba',
  halfWidth: 70,
  layers: true,
  points: Array.from({ length: 20 }, (_, k) => {
    const a = (k / 20) * Math.PI * 2;
    return [1500 + 1300 * Math.cos(a), 1000 + 500 * Math.sin(a), 0];
  }),
  theme: { kind: 'meadow' },
  ...extra,
});

test('a ramp at full speed launches the kart: no steering in the air, it lands on the road', () => {
  const race = solo(OVAL({ jumps: [0.25] }));
  const t = race.track, k = race.karts[0];
  const ramp = Math.floor(t.n * 0.25);
  placeAt(race, k, ramp - 10);
  let airTime = 0, wasAir = false, landed = false, angleInAir = null;
  for (let s = 0; s < 3 && !landed; s += 1 / 60) {
    // Recto hasta la rampa; en el aire, volante a tope (no debe girar).
    stepRace(race, { 0: k.air ? { steer: 1, throttle: 1 } : GAS }, 1 / 60);
    if (k.air) {
      airTime += 1 / 60;
      angleInAir ??= k.angle;
      assert.ok(Math.abs(k.angle - angleInAir) < 1e-9, 'turned in the air');
      wasAir = true;
    } else if (wasAir) landed = true;
  }
  assert.ok(landed, 'never landed');
  assert.ok(airTime >= 0.3 && airTime <= 1.2, `air ${airTime.toFixed(2)} s`);
  assert.ok(Math.abs(k.lateral) <= t.halfWidth);
  assert.ok(Math.abs(k.z - t.pts[k.idx].h) < 1);
});

test('with layers, climbing slows you down: steeper means slower', () => {
  const speedAfterClimb = (rise) => {
    // Sube por la recta de abajo (de la izquierda a la derecha) y baja por la de arriba.
    const def = OVAL();
    def.points = def.points.map(([x, y]) => [x, y, rise * (x - 200) / 2600]);
    const race = solo(def);
    const t = race.track, k = race.karts[0];
    placeAt(race, k, Math.floor(t.n * 0.68));
    // Sigue la pista (volante hacia la dirección de la línea central).
    for (let s = 0; s < 2; s += 1 / 60) {
      const steer = Math.max(-1, Math.min(1, (t.ang[k.idx] - k.angle) * 3));
      stepRace(race, { 0: { steer, throttle: 1 } }, 1 / 60);
    }
    assert.ok(!k.offroad);
    return k.speed;
  };
  const flat = speedAfterClimb(0), mid = speedAfterClimb(150), steep = speedAfterClimb(350);
  assert.ok(mid < flat - 5 && steep < mid - 5, `${flat.toFixed(0)} ${mid.toFixed(0)} ${steep.toFixed(0)}`);
});

test('without layers nothing about height changes the race', () => {
  const def = OVAL({ layers: false, jumps: [0.25], walls: [[0.2, 0.3]] });
  def.points = def.points.map(([x, y]) => [x, y, (x - 200) / 10]);
  const race = solo(def);
  const k = race.karts[0];
  placeAt(race, k, Math.floor(race.track.n * 0.2));
  let air = false;
  for (let s = 0; s < 2; s += 1 / 60) {
    stepRace(race, { 0: { steer: 1, throttle: 1 } }, 1 / 60);
    air ||= !!k.air;
  }
  assert.ok(!air);
  assert.ok(Math.abs(k.lateral) > race.track.halfWidth, 'walls only exist with layers');
});

test('the ramp lifts the kart before it takes off', async () => {
  const { RAMP_H } = await import('../src/games/kart/track-geo.js');
  const race = solo(OVAL({ jumps: [0.25] }));
  const t = race.track, k = race.karts[0];
  const ramp = Math.floor(t.n * 0.25);
  placeAt(race, k, ramp - 10);
  let top = 0;
  for (let s = 0; s < 1 && !k.air; s += 1 / 60) {
    stepRace(race, { 0: GAS }, 1 / 60);
    if (!k.air) top = Math.max(top, k.z - t.pts[k.idx].h);
  }
  assert.ok(k.air, 'took off');
  assert.ok(top > RAMP_H * 0.6, `rose ${top.toFixed(1)}`);
});
