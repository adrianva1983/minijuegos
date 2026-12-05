// «Desliza»: puzle de fichas numeradas en una cuadrícula con un hueco. Se desliza una ficha
// (o una fila entera de ellas) hacia el hueco hasta ordenarlas. Sin dibujo: solo reglas.
import { makeRng } from '../../core/math.js';

/** Tamaño del tablero en cada nivel: 3×3 los dos primeros, 4×4 los dos siguientes y luego 5×5. */
export const sizeFor = (level) => (level <= 2 ? 3 : level <= 4 ? 4 : 5);

/** Jugadas «buenas» para cada tamaño (para las estrellas). */
export const parFor = (size) => ({ 3: 30, 4: 90, 5: 190 })[size] ?? size ** 3 * 1.5;

const solvedTiles = (size) => [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];

export const isSolved = (p) => p.tiles.every((v, i) => v === (i === p.tiles.length - 1 ? 0 : i + 1));

/**
 * Tablero barajado a base de movimientos legales desde la solución (así siempre tiene arreglo).
 * tiles[i] = número de la ficha en la casilla i (0 = hueco).
 */
export function createPuzzle(size, seed = 1) {
  const rng = makeRng(seed);
  const p = { size, tiles: solvedTiles(size), moves: 0 };
  let blank = size * size - 1, prev = -1;
  const shuffles = size * size * 14;
  for (let n = 0; n < shuffles || isSolved(p); n++) {
    const opts = neighbours(size, blank).filter((i) => i !== prev);
    const pick = opts[Math.floor(rng() * opts.length)];
    p.tiles[blank] = p.tiles[pick];
    p.tiles[pick] = 0;
    prev = blank;
    blank = pick;
  }
  return p;
}

function neighbours(size, i) {
  const r = Math.floor(i / size), c = i % size, out = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

/**
 * Toca la casilla i: si está en la misma fila o columna que el hueco, empuja hacia él todas las
 * fichas de en medio. Devuelve los números de las fichas que se han movido ([] si no se puede).
 * Cada toque que mueve algo cuenta una jugada.
 */
export function slide(p, i) {
  const { size, tiles } = p;
  const blank = tiles.indexOf(0);
  if (i === blank || i < 0 || i >= tiles.length) return [];
  const sameRow = Math.floor(i / size) === Math.floor(blank / size);
  const sameCol = i % size === blank % size;
  if (!sameRow && !sameCol) return [];
  const stepBy = sameRow ? (i > blank ? 1 : -1) : (i > blank ? size : -size);
  const moved = [];
  for (let at = blank; at !== i; at += stepBy) {
    tiles[at] = tiles[at + stepBy];
    moved.push(tiles[at]);
  }
  tiles[i] = 0;
  p.moves++;
  return moved;
}

/** Flechas: mueve la ficha que está al otro lado del hueco en esa dirección ('left' = la de la derecha va a la izquierda). */
export function slideDir(p, dir) {
  const { size } = p;
  const blank = p.tiles.indexOf(0);
  const r = Math.floor(blank / size), c = blank % size;
  const from = { left: c < size - 1 ? blank + 1 : -1, right: c > 0 ? blank - 1 : -1, up: r < size - 1 ? blank + size : -1, down: r > 0 ? blank - size : -1 }[dir];
  return from >= 0 ? slide(p, from) : [];
}

/** Puntos del nivel: más por tablero grande, menos por jugadas y segundos de más. */
export function scoreFor(size, moves, seconds) {
  const base = size * size * 40;
  return Math.max(size * size * 5, Math.round(base - Math.max(0, moves - parFor(size)) * 3 - seconds));
}

export const starsFor = (size, moves) => (moves <= parFor(size) ? 3 : moves <= parFor(size) * 2 ? 2 : 1);
