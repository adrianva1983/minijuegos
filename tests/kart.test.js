import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, CUPS } from '../src/games/kart/tracks.js';
import {
  buildTrack, nearest, createRace, stepRace, standings, CUP_POINTS, raceScore,
  MAX_SPEED, OFFROAD_SPEED, KART_R, MUD_SPEED, ITEM_ROLL, BLOCK_R, DIFFICULTIES, DIFFICULTY_IDS, lapClock, raceTime,
} from '../src/games/kart/logic.js';
import { botInput } from '../src/games/kart/bots.js';

const NONE = { steer: 0, throttle: 0, useItem: false };
const GAS = { steer: 0, throttle: 1, useItem: false };

/** Pone un kart sobre la línea central en el índice i, mirando hacia delante. */
function placeAt(race, kart, i, lateral = 0) {
  const t = race.track;
  const p = t.pts[i], d = t.dirs[i];
  kart.x = p.x - d.y * lateral;
  kart.y = p.y + d.x * lateral;
  kart.angle = Math.atan2(d.y, d.x);
}

const run = (race, input, seconds, dt = 1 / 60) => {
  for (let s = 0; s < seconds; s += dt) stepRace(race, { 0: input }, dt);
};

test('buildTrack: a circle of control points gives ~2πR, evenly spaced', () => {
  const R = 800;
  const points = Array.from({ length: 12 }, (_, k) => [1000 + R * Math.cos((k / 12) * Math.PI * 2), 1000 + R * Math.sin((k / 12) * Math.PI * 2)]);
  const t = buildTrack({ name: 'c', points, halfWidth: 70 });
  assert.ok(Math.abs(t.length - 2 * Math.PI * R) / (2 * Math.PI * R) < 0.02);
  const gaps = t.pts.map((p, i) => Math.hypot(t.pts[(i + 1) % t.n].x - p.x, t.pts[(i + 1) % t.n].y - p.y));
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 2);
  for (const d of t.dirs) assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9);
});

test('every circuit is a real loop whose road never overlaps itself', () => {
  assert.equal(TRACKS.length, 9);
  for (const def of TRACKS) {
    const t = buildTrack(def);
    assert.ok(t.length > 3500 && t.length < 9000, `${def.name}: ${t.length}`);
    // Puntos no cercanos en la pista deben estar a más de un ancho de carretera.
    const step = 4;
    for (let i = 0; i < t.n; i += step) {
      for (let j = i + step; j < t.n; j += step) {
        const along = Math.min(j - i, t.n - (j - i)) * t.spacing;
        if (along < t.halfWidth * 5) continue;
        const d = Math.hypot(t.pts[i].x - t.pts[j].x, t.pts[i].y - t.pts[j].y);
        assert.ok(d > t.halfWidth * 2 + 30, `${def.name}: road overlaps near ${i}/${j} (${d.toFixed(0)})`);
      }
    }
  }
});

test('nearest finds the index and the signed lateral offset', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  const t = race.track;
  const k = race.karts[0];
  placeAt(race, k, 100, 30);
  const n = nearest(t, k.x, k.y, 95);
  assert.ok(Math.abs(n.i - 100) <= 1);
  assert.ok(Math.abs(n.lateral - 30) < 3);
  placeAt(race, k, 100, -30);
  assert.ok(Math.abs(nearest(t, k.x, k.y, 100).lateral + 30) < 3);
});

test('leaving the road at full speed brakes hard and marks the kart as off-road', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  placeAt(race, k, 10);
  stepRace(race, { 0: GAS }, 1 / 60);
  assert.equal(k.offroad, false);
  k.speed = MAX_SPEED;
  for (let s = 0; s < 0.3; s += 1 / 60) {
    placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i, race.track.halfWidth + 60);
    stepRace(race, { 0: GAS }, 1 / 60);
  }
  assert.equal(k.offroad, true);
  assert.ok(k.speed <= MAX_SPEED * 0.55, `tras 0,3 s fuera: ${k.speed}`);
});

test('createRace: 6 karts on the grid behind the line, frozen during the countdown', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  assert.equal(race.karts.length, 6);
  assert.ok(race.karts[0].isPlayer);
  assert.equal(race.phase, 'countdown');
  for (const k of race.karts) assert.ok(k.progress < 0, 'starts behind the line');
  const x0 = race.karts[0].x;
  run(race, GAS, 1);
  assert.equal(race.karts[0].x, x0);
  run(race, GAS, 2.5);
  assert.equal(race.phase, 'race');
  assert.ok(race.events.length >= 0);
});

test('speed: accelerates to MAX_SPEED on the road, much less on the grass', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  const k = race.karts[0];
  race.karts.length = 1; // solo el jugador
  placeAt(race, k, 10);
  run(race, GAS, 1);
  assert.ok(k.speed > 100);
  // Recta suficiente: lo mantenemos sobre la línea central para medir la velocidad punta.
  for (let s = 0; s < 6; s += 1 / 60) {
    const n = nearest(race.track, k.x, k.y, k.idx);
    placeAt(race, k, n.i);
    stepRace(race, { 0: GAS }, 1 / 60);
  }
  assert.ok(k.speed <= MAX_SPEED + 1e-6 && k.speed > MAX_SPEED * 0.95, `speed ${k.speed}`);
  for (let s = 0; s < 2; s += 1 / 60) {
    placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i, race.track.halfWidth + 60);
    stepRace(race, { 0: GAS }, 1 / 60);
  }
  assert.ok(k.speed <= OFFROAD_SPEED + 1, `offroad ${k.speed}`);
});

test('laps count forward crossings only, and the race ends after 3 laps', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  const t = race.track;
  const k = race.karts[0];
  const hop = (i) => { placeAt(race, k, ((i % t.n) + t.n) % t.n); k.speed = 0; stepRace(race, { 0: NONE }, 1 / 60); };
  assert.equal(k.lapsDone, -1);
  hop(t.n - 2);
  hop(2); // cruza la meta: empieza la vuelta 1
  assert.equal(k.lapsDone, 0);
  hop(t.n - 2); // marcha atrás por la meta
  assert.equal(k.lapsDone, -1);
  hop(2);
  assert.equal(k.lapsDone, 0);
  hop(t.n - 3); // sin pasar por la mitad no cuenta
  hop(3);
  assert.equal(k.lapsDone, 0);
  for (let lap = 1; lap <= 3; lap++) {
    for (const f of [0.25, 0.5, 0.75, 0.97]) hop(Math.floor(t.n * f));
    hop(3);
    assert.equal(k.lapsDone, lap);
  }
  assert.ok(k.finished);
  assert.ok(race.events.some((e) => e.type === 'finish' && e.id === 0) || k.finishTime > 0);
});

test('standings: finished karts by time, then by progress', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  const [a, b, c, d] = race.karts;
  a.finished = true; a.finishTime = 70;
  b.finished = true; b.finishTime = 65;
  c.progress = 500; d.progress = 900;
  const order = standings(race).map((k) => k.id);
  assert.deepEqual(order.slice(0, 4), [b.id, a.id, d.id, c.id]);
});

test('cup points and race score', () => {
  assert.deepEqual(CUP_POINTS, [15, 12, 10, 8, 6, 4]);
  assert.equal(raceScore(1, 0), 1500);
  assert.equal(raceScore(6, 7), 470);
});

test('item box gives an item once, then respawns', () => {
  const race = createRace({ trackIndex: 0, seed: 3 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  const box = race.boxes[0];
  const shown = box.item;
  assert.ok(['turbo', 'oil', 'rocket'].includes(shown), 'cada caja enseña qué objeto da');
  k.x = box.x; k.y = box.y; k.speed = 0;
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.equal(k.item, shown, 'das justo el objeto que se veía');
  assert.equal(box.active, false);
  assert.ok(race.events.some((e) => e.type === 'item'));
  assert.equal(k.itemRoll, ITEM_ROLL);
  const item = k.item;
  stepRace(race, { 0: { ...NONE, useItem: true } }, 1 / 60);
  assert.equal(k.item, item, 'la ruleta todavía gira: no se puede usar');
  placeAt(race, k, 5); // se aparta para que la caja pueda reaparecer
  run(race, NONE, 4);
  assert.equal(box.active, true);
});

test('every circuit has boost pads and traps on the road, away from the item boxes', () => {
  for (let ti = 0; ti < TRACKS.length; ti++) {
    const race = createRace({ trackIndex: ti, seed: 1 });
    assert.ok(race.pads.length >= 2, TRACKS[ti].name);
    assert.ok(race.hazards.some((h) => h.kind === 'block') && race.hazards.some((h) => h.kind === 'mud'));
    for (const o of [...race.pads, ...race.hazards]) {
      assert.ok(nearest(race.track, o.x, o.y).dist < race.track.halfWidth, 'sobre el asfalto');
      for (const b of race.boxes) assert.ok(Math.hypot(b.x - o.x, b.y - o.y) > 90, 'lejos de las cajas');
    }
  }
});

test('a boost pad launches the kart', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  const pad = race.pads[0];
  placeAt(race, k, pad.idx - 6, pad.lat);
  k.idx = pad.idx - 6;
  k.speed = 150;
  let got = false;
  for (let i = 0; i < 40; i++) {
    stepRace(race, { 0: GAS }, 1 / 60);
    got ||= race.events.some((e) => e.type === 'pad');
  }
  assert.ok(got);
  assert.ok(k.boost > 0 && k.speed > MAX_SPEED);
});

test('crashing into an obstacle stops the kart outside it; mud slows it', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  const block = race.hazards.find((h) => h.kind === 'block');
  const at = nearest(race.track, block.x, block.y);
  placeAt(race, k, at.i - 8, at.lateral);
  k.idx = at.i - 8;
  k.speed = MAX_SPEED;
  let crashed = false;
  for (let i = 0; i < 60; i++) {
    stepRace(race, { 0: GAS }, 1 / 60);
    crashed ||= race.events.some((e) => e.type === 'crash');
    assert.ok(Math.hypot(k.x - block.x, k.y - block.y) >= KART_R + BLOCK_R - 0.01, 'nunca dentro del obstáculo');
  }
  assert.ok(crashed);
  assert.ok(k.speed < MAX_SPEED * 0.8);

  const mud = race.hazards.find((h) => h.kind === 'mud');
  k.x = mud.x; k.y = mud.y; k.speed = MAX_SPEED; k.boost = 0;
  stepRace(race, { 0: GAS }, 1 / 60);
  for (let i = 0; i < 20; i++) {
    k.x = mud.x; k.y = mud.y; // se queda dentro del barro
    stepRace(race, { 0: GAS }, 1 / 60);
  }
  assert.ok(k.inMud);
  assert.ok(k.speed < MAX_SPEED * 0.85 && k.speed >= MUD_SPEED - 1, String(k.speed));
});

test('each row of boxes offers the three different items', () => {
  for (let seed = 1; seed < 6; seed++) {
    const race = createRace({ trackIndex: 0, seed });
    for (let r = 0; r < race.boxes.length; r += 4) {
      const row = new Set(race.boxes.slice(r, r + 4).map((b) => b.item));
      assert.ok(row.has('turbo') && row.has('oil') && row.has('rocket'), [...row].join());
    }
  }
});

test('turbo raises top speed for a while', () => {
  const race = createRace({ trackIndex: 0, seed: 3 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  placeAt(race, k, 10);
  k.speed = MAX_SPEED;
  k.item = 'turbo';
  stepRace(race, { 0: { ...GAS, useItem: true } }, 1 / 60);
  assert.equal(k.item, null);
  assert.ok(k.boost > 0);
  for (let s = 0; s < 0.5; s += 1 / 60) {
    placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i);
    stepRace(race, { 0: GAS }, 1 / 60);
  }
  assert.ok(k.speed > MAX_SPEED * 1.1);
});

test('oil dropped behind spins the kart that drives into it', () => {
  const race = createRace({ trackIndex: 0, seed: 3 });
  race.phase = 'race';
  const [a, b] = race.karts;
  race.karts.length = 2;
  placeAt(race, a, 60);
  placeAt(race, b, 20);
  a.item = 'oil';
  stepRace(race, { 0: { ...NONE, useItem: true } }, 1 / 60);
  assert.equal(race.oils.length, 1);
  const oil = race.oils[0];
  b.x = oil.x; b.y = oil.y; b.speed = 200;
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.ok(b.spin > 0);
  assert.equal(race.oils.length, 0);
  assert.ok(race.events.some((e) => e.type === 'spin' && e.id === b.id));
});

test('rocket chases the kart ahead and spins it', () => {
  const race = createRace({ trackIndex: 0, seed: 3 });
  race.phase = 'race';
  const [p, target] = race.karts;
  race.karts.length = 2;
  placeAt(race, p, 30);
  placeAt(race, target, 90);
  p.progress = 30; target.progress = 90;
  p.item = 'rocket';
  stepRace(race, { 0: { ...NONE, useItem: true } }, 1 / 60);
  assert.equal(race.rockets.length, 1);
  for (let s = 0; s < 3 && target.spin === 0; s += 1 / 60) stepRace(race, { 0: NONE }, 1 / 60);
  assert.ok(target.spin > 0, 'target was hit');
  assert.equal(p.spin, 0);
});

test('holding a turn at speed charges a drift; releasing gives a mini-turbo', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  race.karts.length = 1;
  const k = race.karts[0];
  placeAt(race, k, 10);
  k.speed = MAX_SPEED;
  // Mantenemos el kart en la pista mientras gira a tope: la carga depende del giro y la velocidad.
  for (let s = 0; s < 1; s += 1 / 60) {
    placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i);
    stepRace(race, { 0: { steer: 1, throttle: 1, useItem: false } }, 1 / 60);
  }
  assert.ok(k.drift > 0.7, `charge ${k.drift}`);
  stepRace(race, { 0: GAS }, 1 / 60);
  assert.ok(k.boost > 0);
  assert.equal(k.drift, 0);
  assert.ok(race.events.some((e) => e.type === 'miniTurbo'));
});

test('the drift button lets a gentle turn charge a drift', () => {
  const charge = (drift) => {
    const race = createRace({ trackIndex: 0, seed: 1 });
    race.phase = 'race';
    race.karts.length = 1;
    const k = race.karts[0];
    placeAt(race, k, 10);
    k.speed = MAX_SPEED;
    for (let s = 0; s < 0.5; s += 1 / 60) {
      placeAt(race, k, nearest(race.track, k.x, k.y, k.idx).i);
      stepRace(race, { 0: { steer: 0.4, throttle: 1, drift } }, 1 / 60);
    }
    return k.drift;
  };
  assert.equal(charge(false), 0);
  assert.ok(charge(true) > 0.4);
});

test('each kart remembers how much it is steering (for the drawing)', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  const k = race.karts[0];
  stepRace(race, { 0: { steer: -0.6, throttle: 1 } }, 1 / 60);
  assert.equal(k.steer, -0.6);
  stepRace(race, { 0: { steer: 3, throttle: 1 } }, 1 / 60);
  assert.equal(k.steer, 1);
});

test('karts bump each other instead of overlapping', () => {
  const race = createRace({ trackIndex: 0, seed: 1 });
  race.phase = 'race';
  const [a, b] = race.karts;
  race.karts.length = 2;
  placeAt(race, a, 50);
  placeAt(race, b, 50, 2);
  stepRace(race, { 0: NONE }, 1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= KART_R * 2 - 0.5);
});

test('bots alone finish a 3-lap race on every circuit', () => {
  for (let ti = 0; ti < TRACKS.length; ti++) {
    const race = createRace({ trackIndex: ti, seed: 7 });
    let s = 0, crashes = 0;
    while (!race.karts.every((k) => k.finished) && s < 240) {
      const inputs = {};
      for (const k of race.karts) inputs[k.id] = botInput(race, k);
      stepRace(race, inputs, 1 / 30);
      crashes += race.events.filter((e) => e.type === 'crash').length;
      s += 1 / 30;
      for (const k of race.karts) assert.ok(Number.isFinite(k.x) && Number.isFinite(k.y));
    }
    assert.ok(race.karts.every((k) => k.finished), `${TRACKS[ti].name}: finished ${race.karts.filter((k) => k.finished).length}/6 in ${s.toFixed(0)} s`);
    assert.ok(s > 30, 'a race should not be trivially short');
    assert.ok(crashes <= 6, `${TRACKS[ti].name}: los bots chocan demasiado (${crashes})`);
  }
});

test('two cups of three different circuits cover every track', () => {
  assert.equal(CUPS.length, 3);
  const all = CUPS.flatMap((c) => c.tracks);
  assert.equal(all.length, 9);
  assert.deepEqual([...new Set(all)].sort(), TRACKS.map((_, i) => i));
});

test('every circuit has its own name and a theme the renderer knows', () => {
  assert.equal(new Set(TRACKS.map((t) => t.name)).size, TRACKS.length);
  for (const t of TRACKS) assert.ok(['meadow', 'desert', 'neon', 'snow', 'beach', 'volcano', 'jungle', 'night', 'sky'].includes(t.theme.kind), t.name);
});

test('difficulty changes how fast the computer drivers go, and only them', () => {
  for (const id of DIFFICULTY_IDS) {
    const race = createRace({ seed: 9, difficulty: id });
    const [lo, hi] = DIFFICULTIES[id].skill;
    for (const k of race.karts.slice(1)) assert.ok(k.skill >= lo && k.skill <= hi, id);
    assert.equal(race.karts[0].skill, 1);
    assert.equal(race.karts[0].top, 1);
    for (const k of race.karts.slice(1)) assert.equal(k.top, DIFFICULTIES[id].top);
  }
  // Misma semilla, misma pista y cajas en cualquier dificultad.
  assert.deepEqual(createRace({ seed: 9, difficulty: 'easy' }).boxes, createRace({ seed: 9, difficulty: 'hard' }).boxes);
  assert.equal(createRace({ seed: 9, difficulty: 'nope' }).difficulty, DIFFICULTIES.normal);
  assert.ok(DIFFICULTIES.easy.scoreMul < DIFFICULTIES.normal.scoreMul && DIFFICULTIES.normal.scoreMul < DIFFICULTIES.hard.scoreMul);
});

test('harder levels make the bots finish sooner', () => {
  const avg = (id) => {
    const race = createRace({ trackIndex: 0, seed: 4, difficulty: id });
    race.karts.length = 6;
    let s = 0;
    while (!race.karts.slice(1).every((k) => k.finished) && s < 240) {
      const inputs = {};
      for (const k of race.karts) inputs[k.id] = k.id === 0 ? { steer: 0, throttle: 0, useItem: false } : botInput(race, k);
      stepRace(race, inputs, 1 / 30);
      s += 1 / 30;
    }
    const ks = race.karts.slice(1);
    assert.ok(ks.every((k) => k.finished), id);
    return ks.reduce((a, k) => a + k.finishTime, 0) / ks.length;
  };
  const easy = avg('easy'), normal = avg('normal'), hard = avg('hard');
  assert.ok(easy > normal + 3, `fácil ${easy.toFixed(1)} vs normal ${normal.toFixed(1)}`);
  assert.ok(normal > hard + 2, `normal ${normal.toFixed(1)} vs difícil ${hard.toFixed(1)}`);
});

test('bots finish every circuit on every level', () => {
  for (const id of ['easy', 'hard']) {
    for (let ti = 0; ti < TRACKS.length; ti++) {
      const race = createRace({ trackIndex: ti, seed: 11, difficulty: id });
      let s = 0;
      while (!race.karts.every((k) => k.finished) && s < 300) {
        const inputs = {};
        for (const k of race.karts) inputs[k.id] = botInput(race, k);
        stepRace(race, inputs, 1 / 30);
        s += 1 / 30;
      }
      assert.ok(race.karts.every((k) => k.finished), `${id} ${TRACKS[ti].name}: ${race.karts.filter((k) => k.finished).length}/6`);
    }
  }
});

test('on hard the best computer driver beats a clean autopilot lap after lap', () => {
  // El piloto automático (misma IA, velocidad del jugador, sin turbos de derrape a propósito) no debe ganar en Difícil.
  let beaten = 0;
  for (let ti = 0; ti < TRACKS.length; ti++) {
    const race = createRace({ trackIndex: ti, seed: 1234 + ti, difficulty: 'hard' });
    let s = 0;
    while (!race.karts.every((k) => k.finished) && s < 300) {
      const inputs = {};
      for (const k of race.karts) inputs[k.id] = botInput(race, k);
      stepRace(race, inputs, 1 / 30);
      s += 1 / 30;
    }
    const best = Math.min(...race.karts.slice(1).map((k) => k.finishTime));
    if (best < race.karts[0].finishTime * 0.95) beaten++;
  }
  assert.ok(beaten >= TRACKS.length - 1, `solo en ${beaten}/${TRACKS.length} circuitos`);
});

test('each lap time is recorded and they add up to the finish time', () => {
  const race = createRace({ trackIndex: 0, seed: 3 });
  let s = 0;
  const laps = [];
  while (!race.karts[0].finished && s < 300) {
    const inputs = {};
    for (const k of race.karts) inputs[k.id] = botInput(race, k);
    stepRace(race, inputs, 1 / 30);
    for (const e of race.events) if (e.type === 'lap' && e.id === 0) laps.push(e.time);
    s += 1 / 30;
  }
  const me = race.karts[0];
  assert.equal(me.lapTimes.length, race.laps);
  assert.deepEqual(me.lapTimes, laps);
  for (const t of me.lapTimes) assert.ok(t > 5, String(t));
  const sum = me.lapTimes.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - me.finishTime) < 1e-6, `${sum} vs ${me.finishTime}`);
});

test('lap clock reads minutes, seconds and tenths', () => {
  assert.equal(lapClock(0), '0:00,0');
  assert.equal(lapClock(9.96), '0:09,9');
  assert.equal(lapClock(83.46), '1:23,4');
  assert.equal(lapClock(-2), '0:00,0');
});

test('total race time: exact for finished karts, projected at their pace for the rest', () => {
  const race = createRace({ trackIndex: 0, seed: 5 });
  let s = 0;
  let projected = null;
  while (!race.karts.every((k) => k.finished) && s < 300) {
    const inputs = {};
    for (const k of race.karts) inputs[k.id] = botInput(race, k);
    stepRace(race, inputs, 1 / 30);
    s += 1 / 30;
    // Cuando llega el primero, se calcula el tiempo de los que van detrás.
    if (!projected && race.finishedCount === 1) {
      projected = race.karts.filter((k) => !k.finished).map((k) => ({ k, ...raceTime(race, k) }));
    }
  }
  const first = race.karts.find((k) => k.place === 1);
  assert.deepEqual(raceTime(race, first), { time: first.finishTime, estimated: false });
  for (const p of projected) {
    assert.ok(p.estimated);
    assert.ok(p.time >= first.finishTime, `${p.time} < ${first.finishTime}`);
    // La estimación no se aleja mucho de lo que de verdad tardó.
    assert.ok(Math.abs(p.time - p.k.finishTime) < p.k.finishTime * 0.15, `${p.time.toFixed(1)} vs ${p.k.finishTime.toFixed(1)}`);
  }
});
