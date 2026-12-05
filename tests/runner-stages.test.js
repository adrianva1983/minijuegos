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
  Object.assign(s.stats, { coins: 10, coinsPicked: 10, coinsTotal: 12, stomps: 2, crates: 3, bonus: 50 });
  s.hearts = 2;
  assert.equal(stagePoints(s), 10 * 10 + 2 * 25 + 3 * 10 + 2 * 50 + 50);
  assert.equal(stageStars(s), 0, 'sin llegar a la meta no hay estrellas');
  s.status = 'won';
  assert.equal(stageStars(s), 3);
  s.stats.coinsPicked = 9;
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

test('rozar de lado una caja en el aire no hace daño', () => {
  const s = mk([{ t: 'crate', x: 130, y: 150 }], { speed: 200 });
  s.player.y = 140;
  s.player.vy = 0;
  s.player.jumps = 1;
  const ev = run(s, 6);
  assert.ok(!has(ev, 'hurt'));
  assert.equal(s.hearts, 3);
});

test('un robot rodante que llega a un foso se cae', () => {
  const s = mk([{ t: 'pit', x: 300, w: 100 }, { t: 'roller', x: 420 }]);
  run(s, 60);
  assert.equal(s.enemies[0].alive, false);
});

test('un dron bajo golpea al robot aunque vaya por el suelo', () => {
  const s = mk([{ t: 'drone', x: 140, y: GROUND - 42 }], { speed: 200 });
  const ev = run(s, 60);
  assert.ok(has(ev, 'hurt'));
});

import { STAGES } from '../src/games/runner/stages.js';
import { stageStars as _stars } from '../src/games/runner/stage-logic.js';

const solidBox = (it) => {
  if (it.t === 'plat') return { x: it.x, y: it.y, w: it.w, h: 14 };
  if (it.t === 'crate' || it.t === 'capsule') return { x: it.x, y: it.y, w: 32, h: 32 };
  return null;
};

test('hay 6 etapas de entre 45 y 70 s', () => {
  assert.equal(STAGES.length, 6);
  for (const st of STAGES) {
    const secs = st.length / st.speed;
    assert.ok(secs >= 45 && secs <= 70, `${st.name}: ${secs.toFixed(1)} s`);
    assert.ok(st.name && st.mission);
  }
});

test('ningún hueco sin apoyo es más ancho que un doble salto con margen', () => {
  for (const st of STAGES) {
    const plats = st.items.filter((i) => i.t === 'plat' && i.y >= GROUND - 200);
    for (const it of st.items.filter((i) => i.t === 'pit')) {
      // Las pasarelas sobre el foso lo parten en huecos más cortos
      let from = it.x;
      let widest = 0;
      for (const q of plats.filter((q) => q.x + q.w > it.x && q.x < it.x + it.w).sort((a, b) => a.x - b.x)) {
        widest = Math.max(widest, q.x - from);
        from = Math.max(from, q.x + q.w);
      }
      widest = Math.max(widest, it.x + it.w - from);
      assert.ok(widest <= st.speed * 0.9, `${st.name}: hueco de ${widest} px a ${st.speed} px/s en x=${it.x}`);
    }
  }
});

test('las plataformas se alcanzan', () => {
  for (const st of STAGES) {
    const plats = st.items.filter((i) => i.t === 'plat');
    for (const p of plats) {
      const fromGround = p.y >= GROUND - 190;
      const fromPlat = plats.some((q) => q !== p && q.x < p.x && p.x - (q.x + q.w) <= 300 && p.y >= q.y - 100);
      assert.ok(fromGround || fromPlat, `${st.name}: plataforma en x=${p.x}, y=${p.y}`);
    }
  }
});

test('ningún sólido se solapa con otro, ni nada del suelo con un foso', () => {
  for (const st of STAGES) {
    const boxes = st.items.map(solidBox).filter(Boolean);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const hit = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        assert.ok(!hit, `${st.name}: sólidos solapados en x=${a.x} y x=${b.x}`);
      }
    }
    const pits = st.items.filter((i) => i.t === 'pit');
    const onGround = st.items.filter((i) => ['spikes', 'roller'].includes(i.t) || (solidBox(i) && solidBox(i).y + solidBox(i).h >= GROUND));
    for (const it of onGround) {
      const w = it.w ?? 32;
      for (const p of pits) {
        // Nada en el suelo encima de un foso ni justo después: hace falta tiempo para reaccionar
        const runway = Math.max(80, st.speed * 0.3);
        assert.ok(it.x + w <= p.x || it.x >= p.x + p.w + runway, `${st.name}: ${it.t} en x=${it.x} junto a un foso`);
      }
    }
    assert.ok(st.items.every((i) => i.x < st.length - 200), `${st.name}: algo pegado a la meta`);
  }
});

test('la misión de cada etapa se puede cumplir', () => {
  for (const st of STAGES) {
    const m = st.mission;
    const count = (pred) => st.items.filter(pred).length;
    if (m.type === 'crates') assert.ok(count((i) => i.t === 'crate' && i.y + 32 < GROUND) >= m.n + 2, st.name);
    if (m.type === 'stomp') assert.ok(count((i) => i.t === 'drone' || i.t === 'roller') >= m.n + 2, st.name);
    if (m.type === 'capsules') assert.ok(count((i) => i.t === 'capsule') >= 1, st.name);
  }
});

test('hay al menos 20 monedas por etapa y todas las etapas se crean bien', () => {
  for (const st of STAGES) {
    assert.ok(st.items.filter((i) => i.t === 'coin').length >= 20, st.name);
    const s = createStage(st);
    assert.equal(s.status, 'run');
    assert.equal(_stars(s), 0);
  }
});

test('las etapas van cada vez más rápido y con menos respiro entre tramos', () => {
  for (let i = 1; i < STAGES.length; i++) {
    assert.ok(STAGES[i].speed > STAGES[i - 1].speed);
    assert.ok(STAGES[i].gap < STAGES[i - 1].gap);
    assert.ok(STAGES[i].need >= STAGES[i - 1].need);
  }
  // Las estrellas pedidas se pueden tener: como mucho 3 por cada etapa anterior
  STAGES.forEach((st, i) => assert.ok(st.need <= 3 * i - 2 || st.need === 0, st.name));
});

import { expertRun, naiveRun } from './runner-bot.js';

test('un jugador experto supera todas las etapas sin recibir daño', () => {
  for (const st of STAGES) {
    const s = expertRun(createStage(st));
    assert.equal(s.status, 'won', st.name);
    assert.equal(s.stats.hits, 0, st.name);
  }
});

test('saltar una sola vez delante de cada peligro no basta para pasar ninguna etapa', () => {
  for (const st of STAGES) {
    const s = naiveRun(createStage(st));
    assert.equal(s.status, 'lost', st.name);
  }
});

import { loadProgress, recordStage, isUnlocked, totalStars, PROGRESS_KEY } from '../src/games/runner/progress.js';

const memStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
};

test('el progreso guarda y solo mejora', () => {
  const st = memStore();
  assert.deepEqual(loadProgress(st), {});
  let r = recordStage(0, 2, 500, st);
  assert.equal(r.newBest, true);
  assert.deepEqual(loadProgress(st)[0], { stars: 2, best: 500 });
  r = recordStage(0, 1, 300, st);
  assert.equal(r.newBest, false);
  assert.deepEqual(loadProgress(st)[0], { stars: 2, best: 500 });
  r = recordStage(0, 3, 400, st);
  assert.deepEqual(loadProgress(st)[0], { stars: 3, best: 500 });
  assert.equal(PROGRESS_KEY, 'mj:runner:stages');
});

test('la etapa 2 se abre al terminar la 1', () => {
  const st = memStore();
  assert.equal(isUnlocked(0, loadProgress(st)), true);
  assert.equal(isUnlocked(1, loadProgress(st)), false);
  recordStage(0, 0, 100, st); // perder no abre la siguiente
  assert.equal(isUnlocked(1, loadProgress(st)), false);
  recordStage(0, 1, 100, st);
  assert.equal(isUnlocked(1, loadProgress(st)), true);
  assert.equal(isUnlocked(2, loadProgress(st)), false);
});

test('las últimas etapas piden estrellas, y una etapa jugada no se vuelve a cerrar', () => {
  const st = memStore();
  recordStage(0, 1, 100, st);
  assert.equal(totalStars(loadProgress(st)), 1);
  assert.equal(isUnlocked(1, loadProgress(st), 0), true);
  assert.equal(isUnlocked(1, loadProgress(st), 2), false);
  recordStage(0, 2, 100, st);
  assert.equal(isUnlocked(1, loadProgress(st), 2), true);
  recordStage(1, 1, 100, st);
  assert.equal(isUnlocked(2, loadProgress(st), 5), false); // la 2 está pasada, pero faltan estrellas
  recordStage(2, 1, 100, st); // ya jugada (p. ej. con las reglas de antes)
  assert.equal(isUnlocked(2, loadProgress(st), 5), true);
});

test('un almacenamiento roto o con basura no rompe nada', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.deepEqual(loadProgress(broken), {});
  assert.doesNotThrow(() => recordStage(0, 3, 100, broken));
  assert.deepEqual(loadProgress(null), {});
  const junk = memStore();
  junk.setItem('mj:runner:stages', '{no es json');
  assert.deepEqual(loadProgress(junk), {});
});

test('el progreso de etapas no toca el récord del modo infinito', () => {
  const st = memStore();
  recordStage(0, 3, 9999, st);
  assert.equal(st.getItem('mj:best:runner'), null);
  assert.deepEqual([...st._m.keys()], ['mj:runner:stages']);
});

test('las monedas de premio suman puntos pero no cuentan para la estrella de monedas', () => {
  const s = mk([{ t: 'capsule', x: 70, y: 172, reward: 'coins' }, { t: 'coin', x: 900, y: 100 }]);
  run(s, 15, [0]);
  assert.equal(s.stats.coins, 5);
  assert.equal(s.stats.coinsPicked, 0);
  assert.equal(s.stats.coinsTotal, 1);
  s.status = 'won';
  s.layout.mission = { type: 'stomp', n: 99 };
  assert.equal(stageStars(s), 1);
});
