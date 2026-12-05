import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, CUPS, TRACKS_3D, CUPS_3D } from '../src/games/kart/tracks.js';
import { buildTrack, createRace, stepRace, DIFFICULTY_IDS } from '../src/games/kart/logic.js';
import { botInput } from '../src/games/kart/bots.js';

// La cámara va a unos 70 sobre el kart (más con el turbo) y el tablero tiene 8 de grosor.
const CLEARANCE = 110;
const MAX_SLOPE = 0.2;
const COMET = TRACKS_3D.slice(TRACKS.length);
const cyc = (a, b, n) => Math.min(Math.abs(a - b), n - Math.abs(a - b));

test('the 3D game keeps the 9 tracks and cups in place and adds the Comet Cup at the end', () => {
  assert.deepEqual(TRACKS_3D.slice(0, TRACKS.length), TRACKS);
  assert.deepEqual(CUPS_3D.slice(0, CUPS.length), CUPS);
  assert.deepEqual(COMET.map((t) => t.name), ['Cañón del Eco', 'Puerto Rampa', 'Torre Espiral']);
  const cup = CUPS_3D.at(-1);
  assert.equal(cup.name, 'Copa Cometa');
  assert.deepEqual(cup.tracks, [9, 10, 11]);
  assert.ok(cup.needs3d);
  assert.ok(COMET.every((t) => t.layers));
  assert.equal(TRACKS.length, 9);
  assert.equal(CUPS.length, 3);
});

test('a race by index can use the new tracks', () => {
  assert.equal(createRace({ trackIndex: 10, seed: 1 }).track.name, 'Puerto Rampa');
  assert.equal(createRace({ trackIndex: 2, seed: 1 }).track.name, TRACKS[2].name);
});

test('the Comet Cup has a bridge, jumps and a spiral', () => {
  const [canyon, harbor, tower] = COMET.map((d) => buildTrack(d));
  assert.ok(canyon.wall.some(Boolean), 'the bridge has walls');
  assert.ok(harbor.jumps.length >= 2, 'the harbour has ramps');
  // La espiral da más de una vuelta completa sobre sí misma.
  const stacked = tower.pts.filter((p, i) => tower.pts.some((q, j) => cyc(i, j, tower.n) > 60 && Math.hypot(p.x - q.x, p.y - q.y) < 20 && Math.abs(p.h - q.h) >= CLEARANCE));
  assert.ok(stacked.length > tower.n * 0.1, `${stacked.length} stacked points`);
});

for (const def of TRACKS_3D.slice(9)) {
  test(`${def.name}: every crossing leaves room for the camera and the upper road has walls`, () => {
    const t = buildTrack(def);
    for (let i = 0; i < t.n; i += 2) for (let j = i + 2; j < t.n; j += 2) {
      if (cyc(i, j, t.n) * t.spacing < t.halfWidth * 5) continue;
      if (Math.hypot(t.pts[i].x - t.pts[j].x, t.pts[i].y - t.pts[j].y) > t.halfWidth * 2 + 30) continue;
      const dh = Math.abs(t.pts[i].h - t.pts[j].h);
      assert.ok(dh >= CLEARANCE, `points ${i} and ${j}: only ${dh.toFixed(0)} apart in height`);
      assert.ok(t.wall[t.pts[i].h > t.pts[j].h ? i : j], `upper road at ${i}/${j} has no wall`);
    }
  });

  test(`${def.name}: no stretch is too steep`, () => {
    const t = buildTrack(def);
    const worst = Math.max(...Array.from(t.slope, Math.abs));
    assert.ok(worst < MAX_SLOPE, `slope ${worst.toFixed(3)}`);
  });

  test(`${def.name}: pads and obstacles stay away from crossings and ramps`, () => {
    const t = buildTrack(def);
    const spots = [...(def.pads ?? []), ...(def.hazards ?? [])].map(([f]) => Math.floor(f * t.n));
    assert.ok(spots.length >= 6, 'the track has pads and obstacles');
    for (const i of spots) {
      for (const j of t.jumps) assert.ok(cyc(i, j, t.n) > 25, `spot ${i} too close to the ramp at ${j}`);
      for (let j = 0; j < t.n; j++) {
        if (cyc(i, j, t.n) * t.spacing < t.halfWidth * 5) continue;
        assert.ok(Math.hypot(t.pts[i].x - t.pts[j].x, t.pts[i].y - t.pts[j].y) > t.halfWidth * 2 + 30, `spot ${i} sits on a crossing with ${j}`);
      }
    }
  });

  test(`${def.name}: bots finish at every difficulty without changing level or landing off the road`, () => {
    for (const difficulty of DIFFICULTY_IDS) {
      const race = createRace({ def, seed: 7, difficulty });
      const n = race.track.n;
      const last = race.karts.map((k) => ({ idx: k.idx, lap: k.lapsDone, air: k.air }));
      for (let s = 0; s < 400 && race.karts.some((k) => !k.finished); s += 1 / 30) {
        const inputs = {};
        for (const k of race.karts) inputs[k.id] = botInput(race, k);
        stepRace(race, inputs, 1 / 30);
        race.karts.forEach((k, i) => {
          assert.ok(cyc(k.idx, last[i].idx, n) <= 30, `${difficulty}: kart ${k.id} jumped from ${last[i].idx} to ${k.idx}`);
          assert.ok(k.lapsDone >= last[i].lap, `${difficulty}: kart ${k.id} lost a lap`);
          if (last[i].air && !k.air) assert.ok(Math.abs(k.lateral) <= race.track.halfWidth, `${difficulty}: kart ${k.id} landed off the road`);
          last[i] = { idx: k.idx, lap: k.lapsDone, air: k.air };
        });
      }
      assert.ok(race.karts.every((k) => k.finished), `${difficulty}: not everyone finished`);
    }
  });
}
