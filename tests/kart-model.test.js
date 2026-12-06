import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three/three.module.js';
import { createKartModels, mergeGeometries, outlineGeometry } from '../src/games/kart/kart-model.js';
import { KART_COLORS } from '../src/games/kart/logic.js';

const countMeshes = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); return n; };

test('mergeGeometries joins indexed geometries into one with shifted indices', () => {
  const a = new THREE.BoxGeometry(1, 1, 1), b = new THREE.BoxGeometry(2, 2, 2);
  const m = mergeGeometries(THREE, [a, b]);
  assert.equal(m.attributes.position.count, a.attributes.position.count + b.attributes.position.count);
  assert.equal(m.index.count, a.index.count + b.index.count);
  assert.ok(Math.max(...m.index.array) < m.attributes.position.count);
});

test('outlineGeometry pushes every vertex outwards and keeps the cube closed at its corners', () => {
  const box = new THREE.BoxGeometry(2, 2, 2);
  const out = outlineGeometry(THREE, box, 0.5);
  const p = box.attributes.position, q = out.attributes.position;
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.hypot(q.getX(i), q.getY(i), q.getZ(i)) > Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
  }
  // Las esquinas duplicadas (una por cara) acaban en el mismo sitio: sin grietas en el contorno.
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`, v = `${q.getX(i).toFixed(4)},${q.getY(i).toFixed(4)},${q.getZ(i).toFixed(4)}`;
    assert.equal(seen.get(k) ?? v, v);
    seen.set(k, v);
  }
});

test('a kart is a handful of meshes, has an outline, and update() moves head and wheels', () => {
  const models = createKartModels(THREE, KART_COLORS);
  const kart = models.make(2);
  assert.ok(countMeshes(kart) <= 32, `${countMeshes(kart)} mallas`);
  let outlines = 0;
  kart.traverse((o) => { if (o.isMesh && o.material.side === THREE.BackSide) outlines++; });
  assert.ok(outlines >= 6, `${outlines} contornos`);
  const s = { steer: 0, drift: 0, spin: 0, boost: false, roll: 0, t: 0, look: 0 };
  for (let i = 0; i < 40; i++) models.update(kart, s);
  assert.ok(Math.abs(kart.userData.head.rotation.y) < 0.01);
  // Mira hacia la curva que viene aunque aún no gire el volante
  for (let i = 0; i < 40; i++) models.update(kart, { ...s, look: 1 });
  assert.ok(kart.userData.head.rotation.y > 0.5, `${kart.userData.head.rotation.y}`);
  for (let i = 0; i < 40; i++) models.update(kart, { ...s, look: -1 });
  assert.ok(kart.userData.head.rotation.y < -0.5);
  models.update(kart, { ...s, roll: 1.5, steer: 1 });
  assert.equal(kart.userData.spinRL.rotation.z, -1.5);
  assert.ok(kart.userData.wheelFL.rotation.y > 0.3);
  models.dispose();
});
