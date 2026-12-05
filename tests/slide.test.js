import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPuzzle, slide, slideDir, isSolved, sizeFor, parFor, scoreFor, starsFor } from '../src/games/slide/logic.js';

/** Paridad de inversiones: comprueba que un tablero tiene solución. */
function solvable({ size, tiles }) {
  const nums = tiles.filter(Boolean);
  let inv = 0;
  for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] > nums[j]) inv++;
  if (size % 2) return inv % 2 === 0;
  const blankRowFromBottom = size - Math.floor(tiles.indexOf(0) / size);
  return (inv + blankRowFromBottom) % 2 === 1;
}

test('new boards are shuffled, complete and always solvable', () => {
  for (const size of [3, 4, 5]) {
    for (let seed = 1; seed <= 20; seed++) {
      const p = createPuzzle(size, seed);
      assert.equal(p.tiles.length, size * size);
      assert.deepEqual([...p.tiles].sort((a, b) => a - b), Array.from({ length: size * size }, (_, i) => i));
      assert.equal(isSolved(p), false);
      assert.ok(solvable(p), `${size}×${size} semilla ${seed}`);
      assert.equal(p.moves, 0);
    }
  }
});

test('a tile next to the gap slides into it; others do not move', () => {
  const p = { size: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0], moves: 0 };
  assert.deepEqual(slide(p, 0), [], 'no está en la fila ni la columna del hueco');
  assert.deepEqual(slide(p, 8), [], 'tocar el hueco no hace nada');
  assert.deepEqual(slide(p, 7), [8]);
  assert.deepEqual(p.tiles, [1, 2, 3, 4, 5, 6, 7, 0, 8]);
  assert.equal(p.moves, 1);
});

test('touching further along the row or column pushes several tiles at once', () => {
  const p = { size: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0], moves: 0 };
  assert.deepEqual(slide(p, 6), [8, 7]);
  assert.deepEqual(p.tiles, [1, 2, 3, 4, 5, 6, 0, 7, 8]);
  assert.deepEqual(slide(p, 0), [4, 1]);
  assert.deepEqual(p.tiles, [0, 2, 3, 1, 5, 6, 4, 7, 8]);
  assert.equal(p.moves, 2);
});

test('arrow keys move the tile on the other side of the gap', () => {
  const p = { size: 3, tiles: [1, 2, 3, 4, 0, 5, 6, 7, 8], moves: 0 };
  assert.deepEqual(slideDir(p, 'left'), [5]);
  assert.deepEqual(p.tiles, [1, 2, 3, 4, 5, 0, 6, 7, 8]);
  assert.deepEqual(slideDir(p, 'left'), [], 'no hay ficha a la derecha del hueco');
  assert.deepEqual(slideDir(p, 'up'), [8]);
  assert.deepEqual(slideDir(p, 'down'), [8]);
  assert.deepEqual(slideDir(p, 'right'), [5]);
});

test('solving the board is detected', () => {
  const p = { size: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 0, 8], moves: 0 };
  assert.equal(isSolved(p), false);
  slide(p, 8);
  assert.equal(isSolved(p), true);
});

test('levels grow, and score and stars reward few moves', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(sizeFor), [3, 3, 4, 4, 5, 5]);
  assert.ok(scoreFor(4, 50, 60) > scoreFor(3, 20, 30));
  assert.ok(scoreFor(3, 20, 30) > scoreFor(3, 200, 30));
  assert.ok(scoreFor(3, 5000, 5000) > 0);
  assert.equal(starsFor(3, parFor(3)), 3);
  assert.equal(starsFor(3, parFor(3) + 1), 2);
  assert.equal(starsFor(3, parFor(3) * 3), 1);
});
