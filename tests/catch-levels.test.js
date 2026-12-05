import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W, H, BASKET_Y, BASKET_W, LIVES } from '../src/games/catch/logic.js';
import {
  createLevel, stepLevel, levelStars, levelPoints, missionProgress, missionText, POWER_TIME,
} from '../src/games/catch/level-logic.js';

const DT = 1 / 60;
const base = (over = {}) => ({
  name: 'prueba', world: 0, seed: 7, target: 99, every: 99, speed: 300, bomb: 0,
  kinds: { normal: 1 }, powers: [], mission: { type: 'combo', n: 3 }, ...over,
});
/** Nivel sin caídas al azar, para soltar objetos a mano. */
const quiet = (over) => {
  const g = createLevel(base(over));
  g.spawnIn = 999;
  return g;
};
const put = (g, extra) => {
  const it = { kind: 'fruit', type: 'normal', emoji: '🍎', x: W / 2, y: BASKET_Y - 80, vx: 0, vy: 300, r: 18, age: 0, phase: 0, ...extra };
  it.baseX = it.baseX ?? it.x;
  g.items.push(it);
  return it;
};
const run = (g, secs, ctl = {}) => {
  const ev = [];
  for (let t = 0; t < secs; t += DT) {
    stepLevel(g, DT, typeof ctl === 'function' ? ctl(g) : ctl);
    ev.push(...g.events);
  }
  return ev;
};
const has = (ev, type) => ev.some((e) => e.type === type);

test('coger fruta suma, hace racha y cuenta para el objetivo', () => {
  const g = quiet();
  put(g);
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.stats.fruits, 1);
  assert.equal(g.combo, 1);
  assert.equal(g.score, 10);
});

test('una fruta perdida quita vida y corta la racha', () => {
  const g = quiet();
  g.combo = 4;
  put(g, { x: 30 });
  const ev = run(g, 1.5, { targetX: W - 50 });
  assert.ok(has(ev, 'miss'));
  assert.equal(g.lives, LIVES - 1);
  assert.equal(g.combo, 0);
  assert.equal(g.stats.missed, 1);
});

test('llegar al objetivo gana el nivel', () => {
  const g = quiet({ target: 2 });
  put(g, { y: BASKET_Y - 80 });
  put(g, { y: BASKET_Y - 160 });
  const ev = run(g, 1, { targetX: W / 2 });
  assert.ok(has(ev, 'won'));
  assert.equal(g.status, 'won');
});

test('perder la última vida en el mismo paso que se llega al objetivo es perder', () => {
  const g = quiet({ target: 1 });
  g.lives = 1;
  put(g, { y: BASKET_Y - 20 });
  put(g, { kind: 'bomb', type: 'normal', emoji: '💣', y: BASKET_Y - 20 });
  run(g, 0.2, { targetX: W / 2 });
  assert.equal(g.status, 'lost');
});

test('las uvas van en zigzag sin salirse de la pantalla', () => {
  const g = quiet();
  const it = put(g, { type: 'grape', x: 20, baseX: 20, y: -18, vy: 120 });
  const xs = [];
  for (let i = 0; i < 120; i++) {
    stepLevel(g, DT, { targetX: W - 42 });
    xs.push(it.x);
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 60, 'se mueve a los lados');
  assert.ok(xs.every((x) => x >= it.r && x <= W - it.r));
});

test('el coco rebota en las paredes', () => {
  const g = quiet();
  const it = put(g, { type: 'coconut', x: W - 30, vx: 120, y: -18, vy: 60 });
  run(g, 1, { targetX: 42 });
  assert.ok(it.vx < 0, 'ha rebotado');
  assert.ok(it.x <= W - it.r);
});

test('la sandía vale 20 más', () => {
  const g = quiet();
  put(g, { type: 'melon', emoji: '🍉' });
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.score, 30);
});

test('el limón se parte en dos mitades y perder una no quita vida', () => {
  const g = quiet();
  put(g, { type: 'lemon', emoji: '🍋', y: H * 0.4, vy: 200 });
  const ev = run(g, 0.4, { targetX: 42 });
  assert.ok(has(ev, 'split'));
  assert.equal(g.items.filter((i) => i.type === 'half').length, 2);
  run(g, 3, { targetX: 42 });
  assert.equal(g.lives, LIVES);
});

test('cesta ancha, imán, cámara lenta y escudo', () => {
  const g = quiet();
  put(g, { kind: 'power', power: 'wide', emoji: '↔️' });
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.powers.wide > POWER_TIME.wide - 0.6, true);
  assert.equal(g.stats.powers, 1);
  // Con la cesta ancha, una fruta a 60 px del centro entra
  put(g, { x: W / 2 + 60 });
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.stats.fruits, 1);

  const m = quiet();
  m.powers.magnet = 5;
  put(m, { x: W / 2 + 110, y: BASKET_Y - 200, vy: 200 });
  run(m, 1.3, { targetX: W / 2 });
  assert.equal(m.stats.fruits, 1, 'el imán la acerca');

  const s = quiet();
  s.powers.slow = 5;
  const it = put(s, { y: 0, vy: 300 });
  run(s, 1);
  assert.ok(Math.abs(it.y - 300 * 0.55) < 3);

  const b = quiet();
  b.powers.shield = true;
  put(b, { kind: 'bomb', emoji: '💣' });
  const ev = run(b, 0.5, { targetX: W / 2 });
  assert.ok(has(ev, 'shieldBreak'));
  assert.equal(b.lives, LIVES);
  assert.equal(b.powers.shield, false);
  assert.equal(b.stats.bombs, 1);
});

test('nada se sale de la pantalla aunque nazca en el borde', () => {
  const g = createLevel(base({ every: 0.2, kinds: { normal: 1, grape: 1, coconut: 1, melon: 1, lemon: 1 }, powers: ['wide', 'magnet'], bomb: 0.2, waves: { cada: 3, tipos: { lluvia: 1, cortina: 1, rafaga: 1 } } }));
  g.powers.magnet = 99;
  for (let i = 0; i < 60 * 30; i++) {
    stepLevel(g, DT, { targetX: (i * 7) % W });
    for (const it of g.items) assert.ok(it.x >= it.r - 0.01 && it.x <= W - it.r + 0.01, `${it.type} en x=${it.x}`);
    g.lives = LIVES;
    if (g.status !== 'run') break;
  }
});

test('las oleadas sueltan lo que toca: cortina con hueco y fruta dentro', () => {
  const g = createLevel(base({ waves: { cada: 0.1, tipos: { cortina: 1 } } }));
  g.spawnIn = 999;
  run(g, 0.2);
  const bombs = g.items.filter((i) => i.kind === 'bomb');
  const fruit = g.items.filter((i) => i.kind === 'fruit');
  assert.ok(bombs.length >= 5);
  assert.equal(fruit.length, 1);
  const gap = Math.min(...bombs.map((b) => Math.abs(b.x - fruit[0].x)));
  assert.ok(gap >= BASKET_W / 2 + 18, 'la fruta del hueco se puede coger sin tocar bombas');
});

test('la misma semilla da la misma partida', () => {
  const def = base({ every: 0.3, bomb: 0.2, kinds: { normal: 2, grape: 1 } });
  const a = createLevel(def), b = createLevel(def);
  run(a, 5, { targetX: 100 });
  run(b, 5, { targetX: 100 });
  assert.deepEqual(a.items.map((i) => [i.kind, Math.round(i.x)]), b.items.map((i) => [i.kind, Math.round(i.x)]));
});

test('misiones, estrellas y puntos', () => {
  const g = quiet({ target: 3, mission: { type: 'fruit', emoji: '🍓', n: 2 } });
  put(g, { emoji: '🍓', y: BASKET_Y - 60 });
  put(g, { emoji: '🍓', y: BASKET_Y - 120 });
  assert.match(missionText(g), /0\/2 🍓/);
  run(g, 0.6, { targetX: W / 2 });
  assert.equal(missionProgress(g).done, true);
  put(g, { y: BASKET_Y - 60 });
  run(g, 0.5, { targetX: W / 2 });
  assert.equal(g.status, 'won');
  assert.equal(levelStars(g), 3);
  assert.equal(levelPoints(g), g.score + LIVES * 100);

  const h = quiet({ mission: { type: 'nomiss' } });
  h.status = 'won';
  h.lives = 2;
  assert.equal(levelStars(h), 2); // superado + misión, sin la de las 3 vidas
  h.stats.missed = 1;
  assert.equal(levelStars(h), 1);
  for (const mission of [{ type: 'combo', n: 5 }, { type: 'nobomb' }, { type: 'stars', n: 2 }, { type: 'powers', n: 2 }]) {
    const q = quiet({ mission });
    assert.ok(missionText(q).length > 3);
  }
});

// ---------- Jefes ----------
const bossDef = (over = {}) => base({ target: 0, boss: { kind: 'cuervo', hp: 4, every: 0.6, patterns: ['rafaga'], ...over } });

test('coger fruta del jefe le baja la vida y con poca vida se enfada', () => {
  const g = createLevel(bossDef({ hp: 10 }));
  g.boss.throwIn = 999;
  for (let i = 0; i < 7; i++) put(g, { fromBoss: true, y: BASKET_Y - 60 - i * 40 });
  const ev = run(g, 1.5, { targetX: W / 2 });
  assert.equal(g.boss.hp, 3);
  assert.ok(has(ev, 'bossHit'));
  assert.ok(has(ev, 'bossAngry'));
  assert.equal(g.boss.angry, true);
});

test('vaciar el saco del jefe gana aunque queden bombas en el aire', () => {
  const g = createLevel(bossDef({ hp: 1 }));
  g.boss.throwIn = 999;
  put(g, { fromBoss: true, y: BASKET_Y - 30 });
  put(g, { kind: 'bomb', emoji: '💣', y: BASKET_Y - 60 });
  run(g, 1, { targetX: W / 2 });
  assert.equal(g.status, 'won');
  assert.equal(g.lives, LIVES);
});

test('los patrones del jefe lanzan objetos dentro de la pantalla', () => {
  for (const pattern of ['lluvia', 'abanico', 'rafaga', 'cortina', 'espiral']) {
    const g = createLevel(bossDef({ patterns: [pattern], every: 0.3, hp: 999 }));
    let thrown = 0;
    for (let i = 0; i < 60 * 4; i++) {
      stepLevel(g, DT, { targetX: (i * 5) % W });
      g.lives = LIVES;
      for (const it of g.items) assert.ok(it.x >= it.r - 0.01 && it.x <= W - it.r + 0.01, `${pattern}: x=${it.x}`);
      thrown = Math.max(thrown, g.items.filter((it) => it.fromBoss).length);
    }
    assert.ok(thrown > 0, pattern);
  }
});

// ---------- Los 15 niveles ----------
import { WORLDS, LEVELS, worldStart } from '../src/games/catch/levels.js';
import { expertRun, naiveRun } from './catch-bot.js';

test('3 mundos de 5 niveles, con un jefe en el quinto de cada uno', () => {
  assert.equal(WORLDS.length, 3);
  assert.equal(LEVELS.length, 15);
  WORLDS.forEach((w, i) => {
    const lv = LEVELS.filter((l) => l.world === i);
    assert.equal(lv.length, 5, w.name);
    assert.equal(worldStart(i), i * 5);
    lv.forEach((l, k) => assert.equal(Boolean(l.boss), k === 4, l.name));
    if (i > 0) assert.ok(w.need > WORLDS[i - 1].need && w.need <= i * 15 - 5, w.name);
    // Cada nivel normal del mundo es más rápido y pide más que el anterior
    for (let k = 1; k < 4; k++) {
      assert.ok(lv[k].speed > lv[k - 1].speed && lv[k].target > lv[k - 1].target, lv[k].name);
    }
  });
  assert.equal(new Set(LEVELS.map((l) => l.seed)).size, LEVELS.length, 'semillas distintas');
});

test('la misión de fruta de cada nivel pide una fruta que sale en él', () => {
  const emojiOf = { grape: '🍇', coconut: '🥥', melon: '🍉', lemon: '🍋' };
  for (const l of LEVELS.filter((l) => l.mission.type === 'fruit')) {
    const types = Object.keys(l.kinds).filter((k) => l.kinds[k] > 0);
    assert.ok(types.some((t) => emojiOf[t] === l.mission.emoji), l.name);
  }
  for (const l of LEVELS.filter((l) => l.mission.type === 'powers')) assert.ok(l.powers.length > 0, l.name);
});

test('un buen jugador supera los 15 niveles sin perder ninguna vida (nada es imposible)', () => {
  for (const l of LEVELS) {
    const g = expertRun(createLevel(l));
    assert.equal(g.status, 'won', l.name);
    assert.equal(g.stats.hits, 0, `${l.name}: ${g.stats.hits} vidas perdidas`);
  }
});

test('quien va a por la fruta sin mirar las bombas no pasa del primer nivel', () => {
  LEVELS.forEach((l, i) => {
    const g = naiveRun(createLevel(l));
    if (i > 0) assert.equal(g.status, 'lost', l.name);
  });
});
