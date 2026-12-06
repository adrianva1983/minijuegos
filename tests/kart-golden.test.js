// Test de oro: los resultados de una carrera con semilla fija no cambian.
// Protege los récords, los fantasmas y la calibración de los bots en los circuitos que ya existían
// (Fácil conserva los valores del antiguo Normal con los que se sacaron estos números). (el 3D y las pistas a varios niveles no deben tocar su física).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace } from '../src/games/kart/logic.js';
import { botInput } from '../src/games/kart/bots.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6;

function goldenRun(trackIndex) {
  const race = createRace({ trackIndex, seed: 4242, difficulty: 'easy' });
  let s = 0;
  while (!race.karts.every((k) => k.finished) && s < 400) {
    const inputs = {};
    for (const k of race.karts) inputs[k.id] = botInput(race, k);
    stepRace(race, inputs, 1 / 30);
    s += 1 / 30;
  }
  return race.karts.map((k) => ({ id: k.id, place: k.place, finishTime: r6(k.finishTime), lapTimes: k.lapTimes.map(r6) }));
}

const GOLDEN = {
  0: [
    { id: 0, place: 1, finishTime: 71.266667, lapTimes: [25.433333, 23, 22.833333] },
    { id: 1, place: 2, finishTime: 71.7, lapTimes: [24.2, 22.766667, 24.733333] },
    { id: 2, place: 5, finishTime: 74.366667, lapTimes: [24.966667, 24.066667, 25.333333] },
    { id: 3, place: 4, finishTime: 74.266667, lapTimes: [25.133333, 24.7, 24.433333] },
    { id: 4, place: 6, finishTime: 75, lapTimes: [24.833333, 25.066667, 25.1] },
    { id: 5, place: 3, finishTime: 73.7, lapTimes: [25.366667, 23.733333, 24.6] },
  ],
  4: [
    { id: 0, place: 2, finishTime: 109.466667, lapTimes: [37.566667, 34.066667, 37.833333] },
    { id: 1, place: 1, finishTime: 108.333333, lapTimes: [37.4, 34.766667, 36.166667] },
    { id: 2, place: 3, finishTime: 111.266667, lapTimes: [37.666667, 36.7, 36.9] },
    { id: 3, place: 6, finishTime: 112.933333, lapTimes: [40.866667, 35.766667, 36.3] },
    { id: 4, place: 5, finishTime: 112.2, lapTimes: [40.6, 35.4, 36.2] },
    { id: 5, place: 4, finishTime: 111.333333, lapTimes: [39.333333, 36.166667, 35.833333] },
  ],
  8: [
    { id: 0, place: 2, finishTime: 112.2, lapTimes: [40.1, 36.7, 35.4] },
    { id: 1, place: 1, finishTime: 111.566667, lapTimes: [36.266667, 38.766667, 36.533333] },
    { id: 2, place: 4, finishTime: 116.333333, lapTimes: [39.566667, 37.766667, 39] },
    { id: 3, place: 6, finishTime: 116.833333, lapTimes: [40.533333, 39.466667, 36.833333] },
    { id: 4, place: 5, finishTime: 116.366667, lapTimes: [39.966667, 38.033333, 38.366667] },
    { id: 5, place: 3, finishTime: 114, lapTimes: [40.2, 36.666667, 37.133333] },
  ],
};

for (const i of Object.keys(GOLDEN)) {
  test(`golden race on circuit ${i} keeps the same results`, () => {
    assert.deepEqual(goldenRun(Number(i)), GOLDEN[i]);
  });
}
