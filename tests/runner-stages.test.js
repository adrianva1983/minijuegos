import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUND } from '../src/games/runner/logic.js';
import { createStage, stepStage, stageStars, stagePoints, missionProgress } from '../src/games/runner/stage-logic.js';

const DT = 1 / 60;
const mk = (items, { speed = 0, length = 5000, mission = { type: 'stomp', n: 1 } } = {}) =>
  createStage({ name: 'prueba', speed, palette: 0, mission, length, items });

/** Avanza n fotogramas (saltando en los indicados) y devuelve todos los eventos. */
function run(s, n, jumps = []) {
  const events = [];
  for (let i = 0; i < n; i++) {
    stepStage(s, DT, jumps.includes(i));
    events.push(...s.events);
  }
  return events;
}
const has = (events, type) => events.some((e) => e.type === type);

test('aterriza sobre una plataforma y la atraviesa desde abajo', () => {
  const s = mk([{ t: 'plat', x: 40, y: 230, w: 200 }]);
  const p = s.player;
  run(s, 1, [0]);
  let crossed = false;
  for (let i = 0; i < 20; i++) {
    run(s, 1);
    if (p.y < 230) crossed = true;
  }
  assert.ok(crossed, 'la cabeza pasa por encima de la plataforma sin chocar');
  run(s, 80);
  assert.equal(p.y + p.h, 230);
  assert.equal(p.jumps, 0);
});

test('el cabezazo rompe una caja y suma', () => {
  const s = mk([{ t: 'crate', x: 70, y: 172 }]);
  const ev = run(s, 15, [0]);
  assert.ok(has(ev, 'break'));
  assert.equal(s.stats.crates, 1);
  assert.equal(s.solids[0].alive, false);
  assert.ok(s.player.y >= 172 + 32 - 1, 'queda por debajo del bloque');
});

test('el cabezazo para y rebota hacia abajo', () => {
  const s = mk([{ t: 'crate', x: 70, y: 172 }]);
  run(s, 1, [0]);
  let after = null;
  for (let i = 0; i < 20 && !after; i++) {
    stepStage(s, DT, false);
    if (has(s.events, 'break')) after = s.player.vy;
  }
  assert.ok(after > 0);
});

const capsule = (reward, setup = () => {}) => {
  const s = mk([{ t: 'capsule', x: 70, y: 172, reward }]);
  setup(s);
  const ev = run(s, 15, [0]);
  return { s, ev };
};

test('la cápsula da su premio una sola vez', () => {
  let r = capsule('energy', (s) => { s.hearts = 2; });
  assert.equal(r.s.hearts, 3);
  assert.ok(r.ev.some((e) => e.type === 'reward' && e.reward === 'energy'));
  r = capsule('energy');
  assert.equal(r.s.hearts, 3);
  assert.equal(r.s.stats.bonus, 50);
  assert.equal(capsule('shield').s.shield, true);
  assert.ok(capsule('magnet').s.magnet > 7.5);
  r = capsule('coins');
  assert.equal(r.s.stats.coins, 5);
  assert.equal(r.s.stats.capsules, 1);
  // Segundo cabezazo: la cápsula está apagada
  run(r.s, 60);
  const ev2 = run(r.s, 15, [0]);
  assert.ok(!has(ev2, 'reward'));
  assert.equal(r.s.stats.coins, 5);
  assert.equal(r.s.stats.capsules, 1);
});

test('chocar de lado hace daño y da invulnerabilidad', () => {
  const s = mk([{ t: 'crate', x: 115, y: GROUND - 32 }], { speed: 200 });
  const ev = run(s, 12);
  assert.ok(has(ev, 'hurt'));
  assert.equal(s.hearts, 2);
  assert.ok(s.invuln > 0);
  run(s, 10);
  assert.equal(s.hearts, 2);
  assert.equal(s.stats.hits, 1);
});

test('el escudo para un golpe', () => {
  const s = mk([{ t: 'crate', x: 115, y: GROUND - 32 }], { speed: 200 });
  s.shield = true;
  const ev = run(s, 12);
  assert.ok(has(ev, 'shieldBreak'));
  assert.ok(!has(ev, 'hurt'));
  assert.equal(s.hearts, 3);
  assert.equal(s.shield, false);
});

for (const kind of ['drone', 'roller']) {
  test(`aplastar un ${kind} rebota y devuelve el doble salto`, () => {
    const y = kind === 'drone' ? GROUND - 74 : undefined;
    const s = mk([{ t: kind, x: 80, y }]);
    s.player.y = 140;
    s.player.vy = 300;
    s.player.jumps = 2;
    const ev = run(s, 20);
    assert.ok(has(ev, 'stomp'));
    assert.equal(s.stats.stomps, 1);
    assert.equal(s.enemies[0].alive, false);
    assert.equal(s.hearts, 3);
  });
}

test('el rebote del pisotón sube y deja un salto más', () => {
  const s = mk([{ t: 'drone', x: 80, y: GROUND - 74 }]);
  s.player.y = 140;
  s.player.vy = 300;
  s.player.jumps = 2;
  for (let i = 0; i < 20; i++) {
    stepStage(s, DT, false);
    if (has(s.events, 'stomp')) break;
  }
  assert.ok(s.player.vy < 0);
  assert.equal(s.player.jumps, 1);
});

test('los pinchos siempre hacen daño, también desde arriba', () => {
  const s = mk([{ t: 'spikes', x: 60, w: 80 }]);
  s.player.y = 200;
  s.player.vy = 300;
  const ev = run(s, 20);
  assert.ok(has(ev, 'hurt'));
  assert.ok(!has(ev, 'stomp'));
  assert.equal(s.hearts, 2);
});

test('caer a un foso quita un corazón y reaparece al otro lado', () => {
  const s = mk([{ t: 'pit', x: 120, w: 150 }], { speed: 200 });
  const ev = run(s, 90);
  assert.ok(has(ev, 'fall'));
  assert.equal(s.hearts, 2);
  assert.ok(s.player.x >= 270);
  assert.equal(s.player.y + s.player.h, GROUND);
  assert.ok(s.invuln > 0 || s.player.x > 400);
});

test('caer al foso con el último corazón pierde la etapa', () => {
  const s = mk([{ t: 'pit', x: 120, w: 150 }], { speed: 200 });
  s.hearts = 1;
  s.shield = true;
  const ev = run(s, 90);
  assert.ok(has(ev, 'lost'));
  assert.equal(s.status, 'lost');
  assert.equal(s.hearts, 0);
});

test('cruzar la meta gana la etapa con 3 estrellas', () => {
  const s = mk([{ t: 'coin', x: 200, y: GROUND - 18 }], { speed: 200, length: 300, mission: { type: 'nohit' } });
  const ev = run(s, 120);
  assert.ok(has(ev, 'goal'));
  assert.equal(s.status, 'won');
  assert.equal(s.stats.coins, 1);
  assert.equal(stageStars(s), 3);
  const n = s.events.length;
  stepStage(s, DT, true);
  assert.equal(s.events.length, 0, 'acabada, ya no se mueve');
  assert.ok(n >= 0);
});

test('las estrellas y los puntos siguen la fórmula', () => {
  const s = mk([], { mission: { type: 'stomp', n: 2 } });
  Object.assign(s.stats, { coins: 10, coinsTotal: 12, stomps: 2, crates: 3, bonus: 50 });
  s.hearts = 2;
  assert.equal(stagePoints(s), 10 * 10 + 2 * 25 + 3 * 10 + 2 * 50 + 50);
  assert.equal(stageStars(s), 0, 'sin llegar a la meta no hay estrellas');
  s.status = 'won';
  assert.equal(stageStars(s), 3);
  s.stats.coins = 9;
  assert.equal(stageStars(s), 2);
  s.stats.stomps = 1;
  assert.equal(stageStars(s), 1);
  assert.deepEqual(missionProgress(s), { value: 1, target: 2, done: false });
});

test('misiones de cápsulas y sin golpes', () => {
  const s = mk([{ t: 'capsule', x: 900, y: 172, reward: 'coins' }], { mission: { type: 'capsules' } });
  assert.deepEqual(missionProgress(s), { value: 0, target: 1, done: false });
  s.stats.capsules = 1;
  assert.equal(missionProgress(s).done, true);
  const t = mk([], { mission: { type: 'nohit' } });
  assert.equal(missionProgress(t).done, true);
  t.stats.hits = 1;
  assert.equal(missionProgress(t).done, false);
});

test('un dt enorme no atraviesa una plataforma', () => {
  const s = mk([{ t: 'plat', x: 40, y: 230, w: 200 }]);
  s.player.y = 100;
  s.player.vy = 2000;
  for (let i = 0; i < 10; i++) stepStage(s, 0.5, false);
  assert.equal(s.player.y + s.player.h, 230);
});

test('el imán atrae monedas cercanas', () => {
  const s = mk([{ t: 'coin', x: 180, y: 180 }]);
  s.magnet = 8;
  const ev = run(s, 60);
  assert.ok(has(ev, 'coin'));
  assert.equal(s.stats.coins, 1);
  assert.ok(s.magnet < 8);
});

test('la cámara sigue al robot', () => {
  const s = mk([], { speed: 300 });
  run(s, 60);
  assert.ok(Math.abs(s.camX - (s.player.x - 80)) < 1e-9);
  assert.ok(s.player.x > 370);
});
