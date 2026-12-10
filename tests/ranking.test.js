import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_IDS, MAX_SCORE, validateName, defaultName, shouldSubmit, scoresToUpload } from '../src/core/ranking-logic.js';

test('game ids and score caps', () => {
  assert.deepEqual(GAME_IDS, ['snake', 'bricks', 'runner', 'memory', 'kart', 'kart3d', 'catch', 'slide', 'tower', 'thread']);
  assert.deepEqual(MAX_SCORE, { snake: 100000, bricks: 1000000, runner: 1000000, memory: 1000000, kart: 100000, kart3d: 100000, catch: 1000000, slide: 1000000, tower: 100000, thread: 1000000 });
});

test('validateName trims and limits to 20 real characters', () => {
  assert.deepEqual(validateName('  Ana  '), { ok: true, name: 'Ana' });
  assert.equal(validateName('   ').ok, false);
  assert.equal(validateName('').ok, false);
  assert.equal(validateName('a'.repeat(21)).ok, false);
  assert.equal(validateName('😀'.repeat(20)).ok, true);
  assert.equal(validateName('😀'.repeat(21)).ok, false);
  assert.equal(typeof validateName('').error, 'string');
  assert.equal(validateName(undefined).ok, false);
});

test('defaultName takes the first name, capped at 20', () => {
  assert.equal(defaultName('Carmen López Ruiz'), 'Carmen');
  assert.equal(defaultName(null), 'Jugador');
  assert.equal(defaultName('   '), 'Jugador');
  assert.equal(defaultName('A'.repeat(30)).length, 20);
});

test('shouldSubmit only for valid games and real improvements', () => {
  assert.equal(shouldSubmit('snake', 50, 40), true);
  assert.equal(shouldSubmit('snake', 40, 40), false);
  assert.equal(shouldSubmit('snake', 0, 0), false);
  assert.equal(shouldSubmit('nope', 50, 0), false);
  assert.equal(shouldSubmit('snake', 100001, 0), false);
  assert.equal(shouldSubmit('snake', 12.7, 0), true);
  assert.equal(shouldSubmit('snake', 40.9, 40), false);
  assert.equal(shouldSubmit('snake', NaN, 0), false);
});

test('scoresToUpload picks local bests that beat the server', () => {
  assert.deepEqual(scoresToUpload({ snake: 80, bricks: 10, runner: 0 }, { snake: 100, bricks: 5 }), [{ gameId: 'bricks', score: 10 }]);
  assert.deepEqual(scoresToUpload({ memory: 300 }, {}), [{ gameId: 'memory', score: 300 }]);
  assert.deepEqual(scoresToUpload({}, {}), []);
});
