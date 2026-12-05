import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace } from '../src/games/kart/logic.js';
import { botInput } from '../src/games/kart/bots.js';
import { createRecorder, sampleGhost, lapGap, gapText, validGhost, GHOST_STEP } from '../src/games/kart/ghost.js';

/** Corre una contrarreloj con el piloto automático, grabándola. */
function runTrial(trackIndex = 0, seed = 7) {
  const race = createRace({ trackIndex, seed, trial: true });
  const rec = createRecorder();
  const me = race.karts[0];
  const path = []; // posiciones reales, para comparar con el fantasma
  let s = 0;
  while (!me.finished && s < 300) {
    stepRace(race, { 0: botInput(race, me) }, 1 / 60);
    if (race.phase === 'race' && !me.finished) {
      rec.add(race.time, me);
      path.push({ t: race.time, x: me.x, y: me.y });
    }
    s += 1 / 60;
  }
  return { race, me, path, ghost: rec.finish(me.finishTime, me.lapTimes) };
}

test('time trial: just your kart, in the middle of the road, with no item boxes', () => {
  const race = createRace({ trackIndex: 2, seed: 3, trial: true });
  assert.equal(race.trial, true);
  assert.equal(race.karts.length, 1);
  assert.equal(race.karts[0].isPlayer, true);
  assert.equal(race.boxes.length, 0);
  // Sale por el centro, por delante de donde sale en una carrera normal.
  const cup = createRace({ trackIndex: 2, seed: 3 });
  assert.ok(race.karts[0].idx > cup.karts[0].idx);
  assert.equal(race.karts[0].lateral, 0);
  assert.equal(createRace({ trackIndex: 2, seed: 3 }).trial, false);
});

test('a recorded run plays back where the kart really was', () => {
  const { me, path, ghost } = runTrial();
  assert.ok(me.finished);
  assert.ok(validGhost(ghost));
  assert.equal(ghost.time, me.finishTime);
  assert.equal(ghost.laps.length, me.lapTimes.length);
  // Unas 10 muestras por segundo
  const samples = ghost.f.length / 4;
  assert.ok(Math.abs(samples - me.finishTime / GHOST_STEP) < 3, `${samples} muestras para ${me.finishTime.toFixed(1)} s`);
  for (const p of path.filter((_, i) => i % 97 === 0)) {
    const g = sampleGhost(ghost, p.t);
    assert.ok(Math.hypot(g.x - p.x, g.y - p.y) < 25, `t=${p.t.toFixed(2)}: ${g.x.toFixed(0)},${g.y.toFixed(0)} vs ${p.x.toFixed(0)},${p.y.toFixed(0)}`);
    assert.equal(g.done, false);
  }
  // Al acabar se queda en la última posición y avisa de que ha terminado.
  const end = sampleGhost(ghost, ghost.time + 10);
  assert.equal(end.done, true);
  assert.deepEqual([end.x, end.y], [ghost.f[ghost.f.length - 4], ghost.f[ghost.f.length - 3]]);
});

test('ghost angle takes the short way round between samples', () => {
  const g = { time: 1, step: 0.1, laps: [], f: [0, 0, 3.1, 0, 10, 0, -3.1, 0] };
  const mid = sampleGhost(g, 0.05);
  assert.equal(mid.x, 5);
  // De 3,1 a −3,1 rad hay solo 0,08 rad pasando por π, no 6,2.
  assert.ok(Math.abs(Math.abs(mid.angle) - Math.PI) < 0.05, String(mid.angle));
});

test('lap gap: negative when you are ahead of the ghost', () => {
  const g = { laps: [30, 25, 24] };
  assert.equal(lapGap(g, 1, 29), -1);
  assert.equal(lapGap(g, 2, 56.5), 1.5);
  assert.equal(lapGap(g, 4, 90), null);
  assert.equal(lapGap(null, 1, 30), null);
  assert.equal(gapText(-1.234), '−1,2');
  assert.equal(gapText(0.8), '+0,8');
});

test('broken or missing saved ghosts are ignored', () => {
  assert.equal(sampleGhost(null, 1), null);
  assert.equal(validGhost(null), false);
  assert.equal(validGhost({ time: 10, step: 0.1, laps: [], f: [1, 2, 3] }), false);
  assert.equal(validGhost({ time: 10, step: 0.1, laps: [], f: [1, 2, 'x', 4] }), false);
  assert.equal(validGhost({ time: 0, step: 0.1, laps: [], f: [1, 2, 3, 4] }), false);
  assert.equal(validGhost({ time: 10, step: 0.1, laps: [10], f: [1, 2, 3, 4] }), true);
});

test('a saved ghost is small enough to keep one per circuit', () => {
  const { ghost } = runTrial(5, 2);
  const kb = JSON.stringify(ghost).length / 1024;
  assert.ok(kb < 60, `${kb.toFixed(1)} KB`);
});

test('replay frames follow the recording and its lap clock', async () => {
  const { replayFrame } = await import('../src/games/kart/ghost.js');
  const rec = createRecorder();
  for (let t = 0; t <= 3; t += 1 / 60) rec.add(t, { x: t * 100, y: 0, angle: 0, steer: 0 });
  const g = rec.finish(3, [1, 1, 1]);
  const a = replayFrame(g, 0.5);
  assert.ok(Math.abs(a.x - 50) <= 3, `x ${a.x}`); // se graba en el primer paso tras cada décima
  assert.deepEqual(a.lapTimes, []);
  assert.equal(a.lapStart, 0);
  const b = replayFrame(g, 2.5);
  assert.deepEqual(b.lapTimes, [1, 1]);
  assert.equal(b.lapStart, 2);
  assert.equal(replayFrame(g, 3.2).done, true);
  assert.equal(replayFrame(null, 1), null);
});

test('records table: one line per circuit, dashes when there is no time', async () => {
  const { recordLines } = await import('../src/games/kart/ghost.js');
  const lines = recordLines(['A', 'B'], { A: 21.5 }, { A: 70.25, B: 80 }, (s) => `${s}s`);
  assert.deepEqual(lines, ['A: vuelta 21.5s · carrera 70.25s', 'B: vuelta — · carrera 80s']);
});

test('the ghost remembers its height, so jumps show; old ghosts without it still play', () => {
  const rec = createRecorder(0.1);
  rec.add(0, { x: 0, y: 0, angle: 0, steer: 0, z: 10 });
  rec.add(0.1, { x: 10, y: 0, angle: 0, steer: 0, z: 50 });
  const g = rec.finish(0.2, [0.2]);
  assert.ok(validGhost(g));
  assert.ok(Math.abs(sampleGhost(g, 0.05).z - 30) < 1e-9);
  const old = { time: g.time, step: g.step, laps: g.laps, f: g.f };
  assert.ok(validGhost(old));
  assert.equal(sampleGhost(old, 0.05).z, null);
  assert.ok(!validGhost({ ...g, h: [1] }), 'heights must match the samples');
});
