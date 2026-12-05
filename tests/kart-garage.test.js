import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, nearest, KART_TYPES, KART_COLORS, MAX_SPEED } from '../src/games/kart/logic.js';

test('picking a colour swaps it with the rival that had it: no two karts look the same', () => {
  for (let look = 0; look < KART_COLORS.length; look++) {
    const race = createRace({ seed: 4, look });
    const me = race.karts[0];
    assert.equal(me.look, look);
    assert.equal(me.color, KART_COLORS[look]);
    assert.equal(new Set(race.karts.map((k) => k.look)).size, race.karts.length);
    for (const k of race.karts) assert.equal(k.color, KART_COLORS[k.look]);
  }
});

test('colour and kart type do not change the rest of the race', () => {
  const a = createRace({ seed: 8 });
  const b = createRace({ seed: 8, look: 3, kartType: 'heavy' });
  assert.deepEqual(a.boxes, b.boxes);
  assert.deepEqual(a.karts.slice(1).map((k) => k.skill), b.karts.slice(1).map((k) => k.skill));
});

test('the default kart is the plain one; every other type trades something off', () => {
  const me = createRace({ seed: 1 }).karts[0];
  assert.equal(me.kartType, 'classic');
  assert.deepEqual([me.top, me.accel, me.turn], [1, 1, 1]);
  assert.equal(KART_TYPES.classic.price, 0);
  for (const [id, t] of Object.entries(KART_TYPES)) {
    if (id === 'classic') continue;
    const stats = [t.top, t.accel, t.turn];
    assert.ok(stats.some((v) => v > 1) && stats.some((v) => v < 1), `${id} gana y pierde algo`);
    assert.ok(t.price > 0);
  }
  assert.equal(createRace({ seed: 1, kartType: 'nope' }).karts[0].kartType, 'classic');
});

test('kart types really drive differently', () => {
  /** Velocidad a los 1,5 s de salir parado y la máxima, yendo recto por la pista. */
  const drive = (kartType) => {
    const race = createRace({ trackIndex: 0, seed: 1, kartType });
    race.phase = 'race';
    race.karts.length = 1;
    race.boxes = [];
    const k = race.karts[0];
    let early = 0;
    for (let s = 0; s < 6; s += 1 / 60) {
      const i = nearest(race.track, k.x, k.y, k.idx).i;
      const p = race.track.pts[i], d = race.track.dirs[i];
      k.x = p.x; k.y = p.y; k.angle = Math.atan2(d.y, d.x);
      stepRace(race, { 0: { steer: 0, throttle: 1 } }, 1 / 60);
      if (Math.abs(s - 1.5) < 1 / 120) early = k.speed;
    }
    return { early, top: k.speed };
  };
  const c = drive('classic'), l = drive('light'), h = drive('heavy');
  assert.ok(l.early > c.early, 'Pluma acelera más');
  assert.ok(h.top > c.top && h.top <= MAX_SPEED * KART_TYPES.heavy.top + 1, 'Bala tiene más punta');
  assert.ok(h.early < c.early, 'Bala acelera menos');
});
