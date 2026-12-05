// Bots de Parejas para comprobar la dificultad de los niveles del modo Mundos.
// Juegan con la misma estrategia que el rival (rivalPick), pero con su propia memoria:
// perfect (recuerda todo), good (las 8 últimas cartas vistas) y forgetful (las 2 últimas).
import { createLevel, flip, settle, tick, rivalPick, levelStars, SEC_PER_MOVE } from '../src/games/memory/level-logic.js';

const CAPACITY = { perfect: Infinity, good: 8, forgetful: 2 };

/** Memoria LRU de índice → símbolo que sigue los eventos del tablero. */
function makeMemory(capacity) {
  const mem = new Map();
  const see = (i, sym) => {
    mem.delete(i);
    mem.set(i, sym);
    while (mem.size > capacity) mem.delete(mem.keys().next().value);
  };
  const read = (g) => {
    for (const e of g.events) {
      if (e.type === 'flip') see(e.i, g.cards[e.i].symbol);
      else if (e.type === 'peek') for (const i of e.idx) see(i, g.cards[i].symbol);
      else if (e.type === 'swap') {
        for (const [x, y] of e.pairs) {
          const mx = mem.get(x), my = mem.get(y);
          mem.delete(x);
          mem.delete(y);
          if (my !== undefined) mem.set(x, my);
          if (mx !== undefined) mem.set(y, mx);
        }
      } else if (e.type === 'match') for (const i of e.idx) mem.delete(i);
    }
    // Las cartas ya usadas (lupa, bomba) dejan de existir
    for (const i of [...mem.keys()]) if (g.cards[i].matched) mem.delete(i);
    g.events.length = 0;
  };
  return { mem, read };
}

/** Pasa el tiempo de una jugada en pasos de 0,25 s (tick recorta dt). */
function spendMove(g) {
  let left = SEC_PER_MOVE;
  while (left > 1e-9 && g.status === 'run') {
    const d = Math.min(0.25, left);
    tick(g, d);
    left -= d;
  }
}

/** Juega un nivel entero. brain: 'perfect' | 'good' | 'forgetful'. */
export function playLevel(def, seed, brain) {
  const g = createLevel(def, seed);
  const me = makeMemory(CAPACITY[brain]);
  let guard = 0;
  while (g.status === 'run' && guard++ < 5000) {
    if (g.busy) {
      settle(g);
      me.read(g);
      continue;
    }
    if (g.turn === 'rival') {
      flip(g, rivalPick(g), 'rival');
      me.read(g);
      continue;
    }
    const r = flip(g, rivalPick(g, me.mem), 'you');
    me.read(g);
    if (r === 'match' || r === 'miss' || r === 'used') {
      if (g.busy) {
        settle(g);
        me.read(g);
      }
      spendMove(g);
    }
  }
  return { status: g.status, moves: g.moves, stars: levelStars(g), g };
}
