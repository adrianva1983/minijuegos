import { makeRng } from '../../core/math.js';

export const SYMBOLS = [
  '🍎', '🍌', '🍇', '🍓', '🍒', '🍍', '🥝', '🍉',
  '🐶', '🐱', '🦊', '🐼', '🐸', '🐙', '🦉', '🐢',
  '⭐', '🌈', '🚀', '⚽', '🎈', '🎸', '🍩', '🌵',
];

export function createBoard(pairs, seed) {
  const rng = makeRng(seed);
  // Pick `pairs` distinct symbols, then duplicate and shuffle (Fisher–Yates).
  const pool = SYMBOLS.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = pool.slice(0, pairs);
  const cards = [...chosen, ...chosen].map((symbol) => ({ symbol, faceUp: false, matched: false }));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return { cards, first: null, second: null, resolving: false, moves: 0, streak: 0, bonus: 0 };
}

/** Flips card i. Returns 'first' | 'match' | 'miss' | 'ignored'. */
export function flip(board, i) {
  const card = board.cards[i];
  if (!card || board.resolving || card.faceUp || card.matched) return 'ignored';
  card.faceUp = true;
  if (board.first === null) {
    board.first = i;
    return 'first';
  }
  const other = board.cards[board.first];
  board.moves++;
  if (other.symbol === card.symbol) {
    other.matched = card.matched = true;
    board.first = null;
    board.streak++;
    if (board.streak >= 2) board.bonus += 20 * (board.streak - 1); // combo: +20, +40, +60…
    return 'match';
  }
  board.second = i;
  board.resolving = true;
  board.streak = 0;
  return 'miss';
}

export function hideMisses(board) {
  if (!board.resolving) return;
  board.cards[board.first].faceUp = false;
  board.cards[board.second].faceUp = false;
  board.first = board.second = null;
  board.resolving = false;
}

export const isComplete = (board) => board.cards.every((c) => c.matched);

export const levelPairs = (level) => [3, 6, 8, 10, 12][Math.min(level - 1, 4)];

export const scoreFor = (pairs, moves, seconds) =>
  Math.max(10, pairs * 100 - (moves - pairs) * 10 - Math.floor(seconds));

/** 3 estrellas con casi ningún fallo, 2 si no se pasa del doble de jugadas, 1 en otro caso. */
export const starsFor = (pairs, moves) => (moves <= pairs * 1.5 ? 3 : moves <= pairs * 2 ? 2 : 1);
