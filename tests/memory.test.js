import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, flip, hideMisses, isComplete, levelPairs, scoreFor } from '../src/games/memory/logic.js';

const pairIndices = (board) => {
  const by = new Map();
  board.cards.forEach((c, i) => by.set(c.symbol, [...(by.get(c.symbol) ?? []), i]));
  return [...by.values()];
};

test('createBoard makes shuffled pairs deterministically', () => {
  const b = createBoard(3, 1);
  assert.equal(b.cards.length, 6);
  for (const idx of pairIndices(b)) assert.equal(idx.length, 2);
  assert.deepEqual(createBoard(3, 1).cards.map((c) => c.symbol), b.cards.map((c) => c.symbol));
  assert.equal(b.moves, 0);
});

test('flipping the same card twice is ignored', () => {
  const b = createBoard(3, 1);
  assert.equal(flip(b, 0), 'first');
  assert.equal(flip(b, 0), 'ignored');
});

test('matching a pair', () => {
  const b = createBoard(3, 1);
  const [a, c] = pairIndices(b)[0];
  assert.equal(flip(b, a), 'first');
  assert.equal(flip(b, c), 'match');
  assert.ok(b.cards[a].matched && b.cards[c].matched);
  assert.equal(b.moves, 1);
  assert.equal(flip(b, a), 'ignored');
});

test('a miss blocks flips until hidden', () => {
  const b = createBoard(3, 1);
  const [p, q] = pairIndices(b);
  assert.equal(flip(b, p[0]), 'first');
  assert.equal(flip(b, q[0]), 'miss');
  assert.equal(b.resolving, true);
  assert.equal(flip(b, q[1]), 'ignored');
  hideMisses(b);
  assert.equal(b.resolving, false);
  assert.equal(b.cards[p[0]].faceUp, false);
  assert.equal(b.cards[q[0]].faceUp, false);
  assert.equal(b.moves, 1);
});

test('out-of-range flip is ignored', () => {
  const b = createBoard(3, 1);
  assert.equal(flip(b, 99), 'ignored');
  assert.equal(flip(b, -1), 'ignored');
});

test('completing the board', () => {
  const b = createBoard(3, 7);
  for (const [x, y] of pairIndices(b)) {
    flip(b, x);
    flip(b, y);
  }
  assert.equal(isComplete(b), true);
});

test('levelPairs and scoreFor', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(levelPairs), [3, 6, 8, 10, 12, 12]);
  assert.equal(scoreFor(3, 3, 0), 300);
  assert.equal(scoreFor(3, 100, 999), 10);
  assert.equal(scoreFor(6, 8, 30.7), 600 - 20 - 30);
});

import { starsFor } from '../src/games/memory/logic.js';

test('consecutive matches build a combo bonus, a miss resets it', () => {
  const b = createBoard(6, 3);
  const pairs = pairIndices(b);
  flip(b, pairs[0][0]); flip(b, pairs[0][1]);
  assert.equal(b.streak, 1);
  assert.equal(b.bonus, 0);
  flip(b, pairs[1][0]); flip(b, pairs[1][1]);
  assert.equal(b.streak, 2);
  assert.equal(b.bonus, 20);
  flip(b, pairs[2][0]); flip(b, pairs[2][1]);
  assert.equal(b.streak, 3);
  assert.equal(b.bonus, 60);
  flip(b, pairs[3][0]); flip(b, pairs[4][0]);
  assert.equal(b.streak, 0);
  assert.equal(b.bonus, 60);
});

test('stars: 3 for near-perfect, 2 for decent, 1 otherwise', () => {
  assert.equal(starsFor(6, 6), 3);
  assert.equal(starsFor(6, 9), 3);
  assert.equal(starsFor(6, 10), 2);
  assert.equal(starsFor(6, 12), 2);
  assert.equal(starsFor(6, 13), 1);
});
