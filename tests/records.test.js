import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordId, validRecord, toMs, shouldSubmitRecord, recordMap, recordText, RECORD_MS } from '../src/core/records-logic.js';
import { lapClock } from '../src/games/kart/logic.js';
import { readFileSync } from 'node:fs';

test('record ids name the game, the kind and the circuit', () => {
  assert.equal(recordId('kart3d', 'race', 4), 'kart3d-race-4');
  assert.equal(recordId('kart', 'lap', 0), 'kart-lap-0');
});

test('only real times on known circuits are valid records', () => {
  assert.ok(validRecord('kart', 'lap', 0, 14900));
  assert.ok(validRecord('kart3d', 'race', 11, 108333));
  assert.ok(!validRecord('snake', 'lap', 0, 14900), 'juego desconocido');
  assert.ok(!validRecord('kart', 'turbo', 0, 14900), 'tipo desconocido');
  assert.ok(!validRecord('kart', 'lap', 12, 14900), 'circuito fuera de rango');
  assert.ok(!validRecord('kart', 'lap', 1.5, 14900), 'circuito no entero');
  assert.ok(!validRecord('kart', 'lap', 0, 14900.5), 'ms no entero');
  assert.ok(!validRecord('kart', 'lap', 0, RECORD_MS.lap[0] - 1), 'vuelta imposible');
  assert.ok(!validRecord('kart', 'race', 0, RECORD_MS.race[0] - 1), 'carrera imposible');
  assert.ok(!validRecord('kart', 'race', 0, RECORD_MS.race[1] + 1), 'carrera eterna');
  assert.ok(!validRecord('kart', 'lap', 0, NaN));
});

test('seconds become whole milliseconds', () => {
  assert.equal(toMs(49.1803), 49180);
  assert.equal(toMs(14.9), 14900);
  assert.ok(Number.isInteger(toMs(71.266667)));
});

test('a time is submitted only when it beats the record of everyone', () => {
  const world = { ms: 45000, name: 'Ana' };
  assert.ok(shouldSubmitRecord('kart', 'race', 0, 44999, world));
  assert.ok(!shouldSubmitRecord('kart', 'race', 0, 45000, world), 'empate: no se sube');
  assert.ok(!shouldSubmitRecord('kart', 'race', 0, 46000, world));
  assert.ok(shouldSubmitRecord('kart', 'race', 0, 46000, undefined), 'sin récord, el primero vale');
  assert.ok(!shouldSubmitRecord('kart', 'race', 0, 1000, undefined), 'tiempo imposible');
});

test('recordMap keeps the best valid entry per kind and circuit and ignores junk', () => {
  const map = recordMap([
    { track: 0, kind: 'lap', name: 'Ana', ms: 15000, uid: 'a' },
    { track: 0, kind: 'lap', name: 'Luis', ms: 14000, uid: 'b' },
    { track: 0, kind: 'race', name: 'Ana', ms: 50000, uid: 'a' },
    { track: 'x', kind: 'lap', name: 'Mala', ms: 1, uid: 'c' },
    { track: 1, kind: 'nope', name: 'Mala', ms: 1, uid: 'c' },
    null,
  ]);
  assert.equal(map.size, 2);
  assert.equal(map.get('lap:0').name, 'Luis');
  assert.equal(map.get('race:0').ms, 50000);
  assert.equal(recordMap(undefined).size, 0);
});

test('recordText shows the time and who set it', () => {
  assert.equal(recordText({ ms: 45100, name: 'Ana' }, lapClock), `${lapClock(45.1)} · Ana`);
  assert.equal(recordText(undefined, lapClock), null);
});

test('firestore rules and the client agree on the record limits', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/trackRecords\/\{id\}/);
  assert.ok(rules.includes(`${RECORD_MS.lap[0]}`) && rules.includes(`${RECORD_MS.race[0]}`), 'mínimos');
  assert.ok(rules.includes(`${RECORD_MS.race[1]}`), 'máximo');
  assert.ok(rules.includes("['kart', 'kart3d']"));
});

test('race HUD record rows: yours and the track record, lap and race, skipping empty ones', async () => {
  const { recordRows } = await import('../src/core/records-logic.js');
  assert.deepEqual(recordRows({ lap: null, race: null }, {}, null), []);
  const world = { lap: { ms: 19800, name: 'Ana', uid: 'u1' }, race: null };
  assert.deepEqual(recordRows({ lap: 20.6, race: 65.2 }, world, 'u2'), [
    { label: 'Vuelta', mine: 20.6, world: 19.8, holder: 'Ana', yours: false },
    { label: 'Carrera', mine: 65.2, world: null, holder: null, yours: false },
  ]);
  assert.equal(recordRows({ lap: 19.8, race: null }, world, 'u1')[0].yours, true, 'the track record is yours');
  assert.equal(recordRows({ lap: null, race: null }, world, null)[0].yours, false, 'no session: never yours');
  assert.equal(recordRows({ lap: null, race: null }, world, null).length, 1, 'a world record alone still shows');
});
