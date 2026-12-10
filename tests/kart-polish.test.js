import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS_3D } from '../src/games/kart/tracks.js';
import { buildTrack, createRace, nearest, isWrongWay } from '../src/games/kart/logic.js';
import { curveBoards, BOARD_OFF } from '../src/games/kart/track-geo.js';

// Hacia dónde gira la pista en el punto i: +1 hacia el lado de lateral positivo, -1 hacia el otro.
const turn = (t, i) => {
  const a = t.dirs[(i - 3 + t.n) % t.n], b = t.dirs[(i + 3) % t.n];
  return Math.sign(a.x * b.y - a.y * b.x);
};

test('curve boards stand on the outside of sharp bends, pointing where the road turns', () => {
  for (const def of TRACKS_3D) {
    const t = buildTrack(def);
    const boards = curveBoards(t);
    for (const b of boards) {
      assert.equal(b.side, turn(t, b.i), `${def.name} ${b.i}: arrow points the wrong way`);
      assert.equal(Math.sign(b.lat), -b.side, `${def.name} ${b.i}: board inside the bend`);
      assert.equal(Math.abs(b.lat), t.halfWidth + BOARD_OFF);
      const p = t.pts[b.i], d = t.dirs[b.i];
      const x = p.x - d.y * b.lat, y = p.y + d.x * b.lat;
      assert.ok(nearest(t, x, y).dist >= t.halfWidth + BOARD_OFF - 1, `${def.name} ${b.i}: board on another stretch of road`);
      if (t.layers) assert.ok(!t.wall[b.i], `${def.name} ${b.i}: board on a walled deck`);
    }
    for (let k = 1; k < boards.length; k++) assert.ok(boards[k].i - boards[k - 1].i >= 4, `${def.name}: boards too close`);
  }
});

test('twisty tracks get curve boards; boards only go where the road bends hard', () => {
  const count = (k) => curveBoards(buildTrack(TRACKS_3D[k])).length;
  assert.ok(count(5) > count(0), 'the volcano (tight bends) has more boards than the meadow');
  for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8]) assert.ok(count(k) >= 4, `${TRACKS_3D[k].name}: no boards`);
  assert.equal(count(9), 0, 'the canyon has no sharp bends');
});

test('wrong way: only when driving against the track for real', () => {
  const race = createRace({ trackIndex: 0 });
  const k = race.karts[0], t = race.track;
  k.idx = 100;
  Object.assign(k, { x: t.pts[100].x, y: t.pts[100].y, angle: t.ang[100], speed: 200 });
  assert.equal(isWrongWay(k, t), false, 'going the right way');
  k.angle = t.ang[100] + Math.PI;
  assert.equal(isWrongWay(k, t), true, 'going backwards along the track');
  k.angle = t.ang[100] + Math.PI / 2;
  assert.equal(isWrongWay(k, t), false, 'across the track is not wrong way');
  k.angle = t.ang[100] + Math.PI;
  for (const [field, value] of [['speed', 20], ['spin', 0.5], ['air', true], ['finished', true]]) {
    const old = k[field];
    k[field] = value;
    assert.equal(isWrongWay(k, t), false, `not while ${field} = ${value}`);
    k[field] = old;
  }
});
