// Bots para medir la dificultad de los niveles de Cesta Loca (solo para los tests).
import { stepLevel } from '../src/games/catch/level-logic.js';
import { BASKET_Y } from '../src/games/catch/logic.js';

const DT = 1 / 30;
const STEP = 3; // ticks entre decisiones (0,1 s)
const DEPTH = 15; // decisiones por delante (1,5 s)
const BUDGET = Number(globalThis.process?.env?.BOT_BUDGET) || 20000; // nodos como mucho por decisión

/** Copia todo lo que cambia durante el nivel (el azar incluido). */
function clone(g) {
  return {
    ...g,
    basket: { ...g.basket },
    items: g.items.map((it) => ({ ...it })),
    queue: g.queue.map((q) => ({ at: q.at, item: { ...q.item } })),
    powers: { ...g.powers },
    stats: { ...g.stats, byEmoji: { ...g.stats.byEmoji } },
    lastFruit: { ...g.lastFruit },
    boss: g.boss && { ...g.boss },
    events: [],
  };
}

const health = (g) => g.lives * 2 + (g.powers.shield ? 1 : 0);

/** Fruta (o ayuda) más urgente: la que antes llega a la cesta. */
function urgent(g) {
  let best = null;
  for (const it of g.items) {
    if (it.kind === 'bomb' || it.y > BASKET_Y) continue;
    const t = (BASKET_Y - it.y) / it.vy;
    if (!best || t < best.t) best = { x: it.x, t };
  }
  return best;
}

/**
 * Jugador experto con las flechas (más lento que el dedo): busca una secuencia de movimientos
 * (izquierda, quieto, derecha) que no pierda vidas en el próximo segundo y medio.
 */
function decide(g) {
  const start = health(g);
  let nodes = 0;
  let best = { depth: -1, dir: 0 };
  const order = (st) => {
    const u = urgent(st);
    const toward = u ? Math.sign(u.x - st.basket.x) : 0;
    return toward === 0 ? [0, -1, 1] : [toward, 0, -toward];
  };
  const dfs = (st, depth, first) => {
    if (depth > best.depth) best = { depth, dir: first };
    if (depth === DEPTH || st.status === 'won') return true;
    if (++nodes > BUDGET) return false;
    for (const dir of order(st)) {
      const c = clone(st);
      let ok = true;
      for (let k = 0; k < STEP; k++) {
        stepLevel(c, DT, { dir });
        if (c.status === 'won') break;
        if (c.status !== 'run' || health(c) < start) { ok = false; break; }
      }
      if (ok && dfs(c, depth + 1, depth === 0 ? dir : first)) {
        if (depth === 0) best = { depth: DEPTH, dir };
        return true;
      }
    }
    return false;
  };
  dfs(g, 0, 0);
  return best.dir;
}

export function expertRun(g, maxSecs = 240) {
  for (let t = 0; t < maxSecs * 30 && g.status === 'run'; t += STEP) {
    const dir = decide(g);
    for (let k = 0; k < STEP && g.status === 'run'; k++) stepLevel(g, DT, { dir });
  }
  return g;
}

/** Jugador torpe con el dedo: va siempre a por la fruta que está más abajo y no mira las bombas. */
export function naiveRun(g, maxSecs = 240) {
  for (let t = 0; t < maxSecs * 30 && g.status === 'run'; t++) {
    let low = null;
    for (const it of g.items) if (it.kind !== 'bomb' && it.y < BASKET_Y && (!low || it.y > low.y)) low = it;
    stepLevel(g, DT, low ? { targetX: low.x } : {});
  }
  return g;
}
