import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTower, stepTower, drop, speedFor, START, PERFECT, GROW, RANGE } from '../src/games/tower/logic.js';

const top = (s) => s.blocks[s.blocks.length - 1];
/** Coloca el piso que se mueve a `off` unidades del de abajo, en su eje. */
const aim = (s, off) => { s.cur[s.cur.axis] = top(s)[s.cur.axis] + off; };

test('a new tower has a square base at the centre and a moving floor of the same size along x', () => {
  const s = createTower();
  assert.deepEqual(s.blocks, [{ x: 0, z: 0, w: START, d: START }]);
  assert.equal(s.cur.axis, 'x');
  assert.equal(s.cur.w, START);
  assert.equal(s.cur.d, START);
  assert.equal(s.cur.x, -RANGE, 'comes in from one side');
  assert.equal(s.cur.z, 0);
  assert.equal(s.floors, 0);
  assert.equal(s.over, false);
});

test('a near-perfect drop snaps onto the floor below and counts as perfect', () => {
  const s = createTower();
  aim(s, PERFECT - 0.5);
  const r = drop(s);
  assert.equal(r.kind, 'perfect');
  assert.deepEqual(top(s), { x: 0, z: 0, w: START, d: START });
  assert.equal(s.floors, 1);
  assert.equal(s.combo, 1);
});

test('an offset drop along x keeps only the overlap; the rest falls off', () => {
  const s = createTower();
  aim(s, 30);
  const r = drop(s);
  assert.equal(r.kind, 'cut');
  assert.deepEqual(top(s), { x: 15, z: 0, w: START - 30, d: START });
  assert.deepEqual(r.piece, { x: START / 2 + 15, z: 0, w: 30, d: START, y: 1 });
  assert.equal(s.combo, 0);
});

test('floors alternate axes: the next one moves along z and cuts the depth', () => {
  const s = createTower();
  aim(s, 30);
  drop(s);
  assert.equal(s.cur.axis, 'z');
  assert.equal(s.cur.x, 15, 'lined up with the floor below on the other axis');
  assert.equal(s.cur.w, START - 30);
  aim(s, -20);
  const r = drop(s);
  assert.equal(r.kind, 'cut');
  assert.deepEqual(top(s), { x: 15, z: -10, w: START - 30, d: START - 20 });
  assert.deepEqual(r.piece, { x: 15, z: -START / 2 - 10, w: START - 30, d: 20, y: 2 });
  const axes = [];
  for (let k = 0; k < 4; k++) { axes.push(s.cur.axis); aim(s, 0); drop(s); }
  assert.deepEqual(axes, ['x', 'z', 'x', 'z']);
});

test('missing the tower ends the game', () => {
  const s = createTower();
  aim(s, START + 1);
  assert.equal(drop(s).kind, 'miss');
  assert.equal(s.over, true);
  assert.equal(drop(s).kind, 'over', 'nothing happens after the end');
});

test('a streak of perfects grows the floor back along its axis, never past the start size', () => {
  const s = createTower();
  aim(s, 40);
  drop(s); // ancho START - 40; el siguiente va por z
  aim(s, 0); drop(s); // perfecto 1 (z)
  aim(s, 0); drop(s); // perfecto 2 (x)
  assert.equal(top(s).w, START - 40, 'two perfects: no growth yet');
  aim(s, 0); drop(s); // perfecto 3 (z): crece el fondo, que ya está entero
  assert.equal(top(s).d, START);
  aim(s, 0); drop(s); // perfecto 4 (x): crece el ancho, centrado
  assert.equal(top(s).w, START - 40 + GROW);
  assert.equal(top(s).x, 20);
  for (let k = 0; k < 20; k++) { aim(s, 0); drop(s); }
  assert.equal(top(s).w, START);
  assert.equal(top(s).d, START);
});

test('points: one per floor plus a bonus for perfects that grows with the streak (up to 5)', () => {
  const s = createTower();
  aim(s, 20); drop(s);
  assert.equal(s.score, 1);
  aim(s, 0); drop(s);
  assert.equal(s.score, 1 + 2);
  aim(s, 0); drop(s);
  assert.equal(s.score, 3 + 3);
});

test('the moving floor goes back and forth over the tower and speeds up with height', () => {
  const s = createTower();
  let min = Infinity, max = -Infinity;
  for (let k = 0; k < 600; k++) {
    stepTower(s, 1 / 60);
    min = Math.min(min, s.cur.x);
    max = Math.max(max, s.cur.x);
    assert.ok(s.cur.x >= -RANGE - 1e-9 && s.cur.x <= RANGE + 1e-9);
  }
  assert.ok(min < -RANGE * 0.9 && max > RANGE * 0.9, 'it reaches both sides');
  assert.ok(speedFor(20) > speedFor(0));
  assert.equal(speedFor(500), speedFor(1000), 'speed has a cap');
});
