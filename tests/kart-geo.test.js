import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/games/kart/tracks.js';
import { buildTrack } from '../src/games/kart/logic.js';
import { groundAt, roadStrip, CAM_H, CAM_BACK, DECK } from '../src/games/kart/track-geo.js';

const circle = (R, h, n = 12) =>
  Array.from({ length: n }, (_, k) => [1000 + R * Math.cos((k / n) * Math.PI * 2), 1000 + R * Math.sin((k / n) * Math.PI * 2), h]);

test('buildTrack keeps the height of the control points', () => {
  const t = buildTrack({ name: 'c', points: circle(800, 50), halfWidth: 70 });
  for (const p of t.pts) assert.ok(Math.abs(p.h - 50) < 1e-9);
  assert.ok(Math.abs(groundAt(t, 10, 0) - 50) < 1e-9);
});

test('points without height lie at 0', () => {
  const t = buildTrack({ name: 'c', points: circle(800, undefined).map(([x, y]) => [x, y]), halfWidth: 70 });
  for (const p of t.pts) assert.equal(p.h, 0);
});

test('bank is 0 on a straight, grows with curvature up to a cap, and lowers the inside of the bend', () => {
  const straightish = buildTrack({ name: 'r', points: [[0, 0], [3000, 0], [3000, 3000], [0, 3000]], halfWidth: 70 });
  // A mitad de una recta larga no hay peralte.
  const mid = Math.round(straightish.n / 8);
  assert.ok(Math.abs(straightish.bank[mid]) < 0.01, `recta: ${straightish.bank[mid]}`);
  const wide = buildTrack({ name: 'w', points: circle(1600, 0), halfWidth: 70 });
  const tight = buildTrack({ name: 't', points: circle(300, 0), halfWidth: 70 });
  assert.ok(Math.abs(tight.bank[5]) > Math.abs(wide.bank[5]));
  for (const t of [wide, tight, straightish]) for (const b of t.bank) assert.ok(Math.abs(b) <= 0.18 + 1e-9);
  // El círculo gira a la derecha (ángulo creciente): el interior (lateral > 0) queda más bajo.
  assert.ok(groundAt(tight, 5, 40) < groundAt(tight, 5, -40));
});

test('roadStrip: two vertices per point, 2·halfWidth apart, valid indices', () => {
  const t = buildTrack(TRACKS[0]);
  const { road, kerb } = roadStrip(t);
  assert.equal(road.positions.length, t.n * 2 * 3);
  assert.equal(road.uvs.length, t.n * 2 * 2);
  for (const v of road.index) assert.ok(v < t.n * 2);
  for (const v of kerb.index) assert.ok(v < kerb.positions.length / 3);
  for (let i = 0; i < t.n; i += 37) {
    const a = i * 6, b = a + 3;
    const d = Math.hypot(road.positions[a] - road.positions[b], road.positions[a + 2] - road.positions[b + 2]);
    assert.ok(Math.abs(d - 2 * t.halfWidth) < 0.5, `ancho ${d}`);
  }
});

test('every circuit has gentle hills: height 0..120 and slope under 12 %', () => {
  for (const def of TRACKS) {
    const t = buildTrack(def);
    let maxSlope = 0;
    for (let i = 0; i < t.n; i++) {
      const p = t.pts[i], q = t.pts[(i + 1) % t.n];
      assert.ok(p.h >= 0 && p.h <= 120, `${def.name}: h ${p.h}`);
      maxSlope = Math.max(maxSlope, Math.abs(q.h - p.h) / t.spacing);
    }
    assert.ok(maxSlope < 0.12, `${def.name}: pendiente ${maxSlope.toFixed(3)}`);
    const hs = t.pts.map((p) => p.h);
    assert.ok(Math.max(...hs) - Math.min(...hs) >= 25, `${def.name}: sin cuestas`);
  }
});

test('the 3D camera constants leave room under a deck', () => {
  assert.ok(CAM_H > 0 && CAM_BACK > 0 && DECK > 0);
});

test('roadStrip triangles face up (+Y)', () => {
  const t = buildTrack(TRACKS[2]);
  const { road } = roadStrip(t);
  const P = road.positions;
  for (let k = 0; k < road.index.length; k += 3 * 41) {
    const [a, b, c] = [road.index[k], road.index[k + 1], road.index[k + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const ny = u[2] * v[0] - u[0] * v[2];
    assert.ok(ny > 0, `triángulo ${k / 3} mira hacia abajo`);
  }
});

test('ramps rise along the road up to the jump point, and only on the road', async () => {
  const { rampLift, RAMP_H, RAMP_LEN } = await import('../src/games/kart/track-geo.js');
  const { TRACKS_3D } = await import('../src/games/kart/tracks.js');
  const t = buildTrack(TRACKS_3D[10]);
  const j = t.jumps[0];
  assert.equal(rampLift(t, j - RAMP_LEN - 5, 0), 0);
  assert.equal(rampLift(t, j + 3, 0), 0);
  assert.ok(Math.abs(rampLift(t, j, 0) - RAMP_H) < 1e-9);
  const half = rampLift(t, j - RAMP_LEN / 2, 0);
  assert.ok(half > 0 && half < RAMP_H);
  assert.equal(rampLift(t, j, t.halfWidth + 5), 0);
  assert.equal(rampLift(buildTrack(TRACKS[0]), 10, 0), 0);
});

test('the ground under a bridge follows the lower road; the bridge knows a road runs below it', async () => {
  const { layeredTerrain, roadBelow } = await import('../src/games/kart/track-geo.js');
  const { TRACKS_3D } = await import('../src/games/kart/tracks.js');
  const t = buildTrack(TRACKS_3D[9]);
  // Centro del ocho: pasa la carretera de abajo (h ≈ 5) y encima el puente (h ≈ 145).
  assert.ok(layeredTerrain(t, 1500, 1000).h < 30);
  let hi = 0, lo = 0;
  t.pts.forEach((p, i) => {
    if (Math.hypot(p.x - 1500, p.y - 1000) > 40) return;
    if (p.h > t.pts[hi].h) hi = i;
    if (lo === 0 || p.h < t.pts[lo].h) lo = i;
  });
  assert.ok(roadBelow(t, hi));
  assert.ok(!roadBelow(t, lo));
});

test('on tracks with levels the ground never covers a road and climbs gently away from it', async () => {
  const { layeredTerrain } = await import('../src/games/kart/track-geo.js');
  const { TRACKS_3D } = await import('../src/games/kart/tracks.js');
  for (const def of TRACKS_3D.slice(9)) {
    const t = buildTrack(def);
    for (let i = 0; i < t.n; i += 7) {
      for (const lat of [-t.halfWidth, 0, t.halfWidth]) {
        const p = t.pts[i], d = t.dirs[i];
        const g = layeredTerrain(t, p.x - d.y * lat, p.y + d.x * lat);
        assert.ok(g.h <= groundAt(t, i, lat) + 0.01, `${def.name} ${i}: ground ${g.h.toFixed(1)} over road ${groundAt(t, i, lat).toFixed(1)}`);
      }
    }
    // Con un punto de cada tres (para ir más rápido) sale casi lo mismo.
    for (let i = 0; i < t.n; i += 11) {
      const p = t.pts[i], d = t.dirs[i];
      for (const off of [0, 120, 300]) {
        const x = p.x - d.y * off, y = p.y + d.x * off;
        assert.ok(Math.abs(layeredTerrain(t, x, y, 0.35, 3).h - layeredTerrain(t, x, y).h) < 6);
      }
    }
    // Sin paredes: entre dos puntos a 36 de distancia, el suelo cambia como mucho 36 · 0,35 (más el peralte).
    const b = t.bounds;
    for (let y = b.minY; y < b.maxY; y += 97) for (let x = b.minX; x < b.maxX; x += 97) {
      const a = layeredTerrain(t, x, y).h, c = layeredTerrain(t, x + 36, y).h;
      assert.ok(Math.abs(a - c) <= 36 * 0.35 + 12, `${def.name} at ${x},${y}: ${a.toFixed(0)} vs ${c.toFixed(0)}`);
    }
  }
});
